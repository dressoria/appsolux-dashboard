import "@/lib/security/server-only";

import { getPrismaClient } from "@/lib/db/prisma";
import { readAuthorizedXml } from "./sri-authorized-xml-storage";
import { parseAuthorizedSriInvoiceXml } from "./sri-authorized-xml-parser";
import { parseAuthorizedSriDocumentGeneric } from "./sri-authorized-xml-parser-generic";
import { generateRidePdfFromAuthorizedXml } from "./sri-ride-generator";
import { generateGenericRidePdf } from "./sri-ride-generator-generic";
import { saveRidePdf } from "./sri-ride-storage";
import { readLogo } from "./logo-storage";
import type { RideLogoInput } from "./sri-ride-generator";

const MAX_EMAIL_ATTEMPTS = 3;

export type DeliverRideResult =
  | { delivered: true; method: "email"; to: string }
  | { delivered: false; reason: string };

async function loadLogo(tenantId: string): Promise<RideLogoInput | null> {
  try {
    const prisma = getPrismaClient();
    const settings = await prisma.businessSettings.findUnique({
      where: { tenantId },
      select: { logoStorageKey: true, logoMimeType: true },
    });
    if (!settings?.logoStorageKey) return null;
    const logoBuffer = await readLogo(settings.logoStorageKey, tenantId);
    return {
      bytes: new Uint8Array(logoBuffer),
      mimeType: settings.logoMimeType || "image/png",
    };
  } catch {
    return null;
  }
}

export async function generateAndStoreRide(
  tenantId: string,
  documentId: string,
  authorizedXml: string,
  documentType?: string,
): Promise<Buffer> {
  const logo = await loadLogo(tenantId);
  let pdfBuffer: Buffer;
  if (!documentType || documentType === "INVOICE") {
    const parsed = parseAuthorizedSriInvoiceXml(authorizedXml);
    pdfBuffer = await generateRidePdfFromAuthorizedXml(parsed, logo);
  } else {
    const parsed = parseAuthorizedSriDocumentGeneric(authorizedXml);
    pdfBuffer = await generateGenericRidePdf(parsed, logo);
  }

  try {
    const storageKey = await saveRidePdf(tenantId, documentId, pdfBuffer);
    const prisma = getPrismaClient();
    await prisma.sriDocument.update({
      where: { id: documentId },
      data: { ridePdfStorageKey: storageKey },
    });
  } catch {
    // PDF generated but save failed — still usable
  }

  return pdfBuffer;
}

export async function deliverAuthorizedDocumentByEmail(params: {
  tenantId: string;
  documentId: string;
}): Promise<DeliverRideResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.SRI_EMAIL_FROM?.trim() || process.env.EMAIL_FROM?.trim();

  if (!resendKey || !emailFrom) {
    return {
      delivered: false,
      reason: "Email delivery not configured (RESEND_API_KEY or SRI_EMAIL_FROM missing).",
    };
  }

  const prisma = getPrismaClient();

  const doc = await prisma.sriDocument.findFirst({
    where: { id: params.documentId, tenantId: params.tenantId, status: "AUTHORIZED" },
    select: {
      id: true,
      documentType: true,
      accessKey: true,
      customerEmail: true,
      customerName: true,
      sequentialNumber: true,
      emailStatus: true,
      emailAttempts: true,
      establishment: { select: { code: true } },
      issuePoint: { select: { code: true } },
      submissionJobs: {
        where: { status: "AUTHORIZED", authorizedXmlStorageKey: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { authorizedXmlStorageKey: true },
      },
    },
  });

  if (!doc) {
    return { delivered: false, reason: "Document not found or not authorized." };
  }

  if (doc.emailStatus === "SENT") {
    return { delivered: false, reason: "Email already sent." };
  }

  if (doc.emailAttempts >= MAX_EMAIL_ATTEMPTS && doc.emailStatus !== "RESEND_REQUESTED") {
    return { delivered: false, reason: `Max attempts (${MAX_EMAIL_ATTEMPTS}) reached.` };
  }

  if (!doc.customerEmail) {
    await prisma.sriDocument.update({
      where: { id: doc.id },
      data: { emailStatus: "SKIPPED", emailError: "Customer has no email address." },
    });
    return { delivered: false, reason: "Customer has no email address." };
  }

  const storageKey = doc.submissionJobs[0]?.authorizedXmlStorageKey;
  if (!storageKey) {
    return { delivered: false, reason: "Authorized XML not available." };
  }

  let authorizedXml: string;
  try {
    authorizedXml = await readAuthorizedXml(storageKey);
  } catch {
    return { delivered: false, reason: "Could not read authorized XML from storage." };
  }

  let pdfBuffer: Buffer;
  try {
    pdfBuffer = await generateAndStoreRide(params.tenantId, doc.id, authorizedXml, doc.documentType);
  } catch {
    return { delivered: false, reason: "Could not generate RIDE PDF." };
  }

  const displayNumber = doc.sequentialNumber != null
    ? `${doc.establishment.code}-${doc.issuePoint.code}-${String(doc.sequentialNumber).padStart(9, "0")}`
    : doc.accessKey ?? doc.id;

  const DOC_TYPE_LABELS: Record<string, string> = {
    INVOICE: "Factura electrónica",
    CREDIT_NOTE: "Nota de crédito electrónica",
    DEBIT_NOTE: "Nota de débito electrónica",
    PURCHASE_SETTLEMENT: "Liquidación de compra electrónica",
    WITHHOLDING: "Comprobante de retención electrónico",
    REFERRAL_GUIDE: "Guía de remisión electrónica",
  };
  const DOC_FILE_PREFIX: Record<string, string> = {
    INVOICE: "factura",
    CREDIT_NOTE: "nota-credito",
    DEBIT_NOTE: "nota-debito",
    PURCHASE_SETTLEMENT: "liquidacion",
    WITHHOLDING: "retencion",
    REFERRAL_GUIDE: "guia-remision",
  };
  const typeLabel = DOC_TYPE_LABELS[doc.documentType] ?? "Comprobante electrónico";
  const filePrefix = DOC_FILE_PREFIX[doc.documentType] ?? "comprobante";

  const profile = await prisma.sriTaxpayerProfile.findUnique({
    where: { tenantId: params.tenantId },
    select: { legalName: true, tradeName: true },
  });
  const emitterName = profile?.tradeName || profile?.legalName || "Facturom";

  await prisma.sriDocument.update({
    where: { id: doc.id },
    data: { emailAttempts: { increment: 1 } },
  });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [doc.customerEmail],
        subject: `${typeLabel} ${displayNumber} — ${emitterName}`,
        html: [
          `<p>Estimado/a ${doc.customerName},</p>`,
          `<p>${emitterName} le envía su comprobante electrónico autorizado por el SRI.</p>`,
          `<p><strong>${typeLabel}:</strong> ${displayNumber}</p>`,
          `<p>Adjunto encontrará el RIDE (PDF) y el XML autorizado.</p>`,
          `<p>Atentamente,<br>${emitterName}</p>`,
        ].join("\n"),
        attachments: [
          {
            filename: `ride-${filePrefix}-${displayNumber}.pdf`,
            content: pdfBuffer.toString("base64"),
          },
          {
            filename: `${filePrefix}-${displayNumber}.xml`,
            content: Buffer.from(authorizedXml, "utf8").toString("base64"),
          },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const errorMsg = `Resend API error ${res.status}: ${errBody.slice(0, 200)}`;
      await prisma.sriDocument.update({
        where: { id: doc.id },
        data: { emailStatus: "FAILED", emailError: errorMsg },
      });
      return { delivered: false, reason: errorMsg };
    }

    await prisma.sriDocument.update({
      where: { id: doc.id },
      data: { emailStatus: "SENT", emailSentAt: new Date(), emailError: null },
    });

    return { delivered: true, method: "email", to: doc.customerEmail };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    await prisma.sriDocument.update({
      where: { id: doc.id },
      data: { emailStatus: "FAILED", emailError: `Email send failed: ${msg}` },
    });
    return { delivered: false, reason: `Email send failed: ${msg}` };
  }
}

export async function requestResendEmail(params: {
  tenantId: string;
  documentId: string;
}): Promise<DeliverRideResult> {
  const prisma = getPrismaClient();

  await prisma.sriDocument.update({
    where: { id: params.documentId },
    data: { emailStatus: "RESEND_REQUESTED", emailAttempts: 0, emailError: null },
  });

  return deliverAuthorizedDocumentByEmail(params);
}
