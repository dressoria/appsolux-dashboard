import "@/lib/security/server-only";

import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { createSriSigningJobForDocument } from "@/lib/core/sri-signing-jobs";
import { createSriSubmissionJobForDocument } from "@/lib/core/sri-submission-jobs";
import {
  getSriDocumentById,
  reserveSriDocumentNumberingForTesting,
} from "@/lib/core/sri";
import { getSriDocumentTechnicalChecklist } from "@/lib/core/sri-technical-checklist";
import { requireResolvedSriTaxRegime } from "@/lib/core/sri-tax-regime-service";

export type SettlementSriFlowResult = {
  sriDocumentId: string;
  documentStatus: string;
  message: string;
  signingJobStatus: string | null;
  submissionJobStatus: string | null;
};

export type SettlementLineInput = {
  description: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  productCode?: string | null;
};

export async function createDraftSriDocumentFromSettlement(params: {
  tenantId: string;
  supplierName: string;
  supplierIdentification: string;
  supplierIdentificationType?: "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null;
  supplierEmail?: string | null;
  supplierAddress?: string | null;
  issuedAt: Date;
  lines: SettlementLineInput[];
  sriPaymentCode: string;
  establishmentId?: string;
  issuePointId?: string;
  sourceId?: string;
}): Promise<{ documentId: string; alreadyExists: boolean }> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  if (params.lines.length === 0) {
    throw new Error("La liquidación de compra debe tener al menos una línea.");
  }

  if (params.sourceId) {
    const existing = await prisma.sriDocument.findFirst({
      where: { tenantId: params.tenantId, sourceType: "PURCHASE_SETTLEMENT", sourceId: params.sourceId },
      select: { id: true },
    });
    if (existing) return { documentId: existing.id, alreadyExists: true };
  }

  const profile = await requireResolvedSriTaxRegime(params.tenantId);

  const establishment = params.establishmentId
    ? await prisma.sriEstablishment.findFirst({
        where: { id: params.establishmentId, tenantId: params.tenantId, isActive: true },
      })
    : await prisma.sriEstablishment.findFirst({
        where: { tenantId: params.tenantId, isActive: true },
        orderBy: [{ isMain: "desc" }, { code: "asc" }],
      });

  if (!establishment) throw new Error("No hay establecimientos SRI activos.");

  const issuePoint = params.issuePointId
    ? await prisma.sriIssuePoint.findFirst({
        where: { id: params.issuePointId, tenantId: params.tenantId, establishmentId: establishment.id, isActive: true },
      })
    : await prisma.sriIssuePoint.findFirst({
        where: { tenantId: params.tenantId, establishmentId: establishment.id, isActive: true },
        orderBy: { code: "asc" },
      });

  if (!issuePoint) throw new Error("No hay puntos de emisión activos para el establecimiento.");

  const sequence = await prisma.sriDocumentSequence.findFirst({
    where: {
      tenantId: params.tenantId,
      establishmentId: establishment.id,
      issuePointId: issuePoint.id,
      documentType: "PURCHASE_SETTLEMENT",
      isActive: true,
    },
  });
  if (!sequence) {
    throw new Error("No hay secuencia de liquidación de compra para este establecimiento y punto de emisión. Crea una en SRI → Secuenciales.");
  }

  const sriSubtotal = params.lines.reduce(
    (acc, l) => acc.add(new Prisma.Decimal(l.subtotal)),
    new Prisma.Decimal(0),
  );
  const sriTaxTotal = params.lines.reduce(
    (acc, l) => acc.add(new Prisma.Decimal(l.taxAmount)),
    new Prisma.Decimal(0),
  );
  const sriDiscountTotal = params.lines.reduce(
    (acc, l) => acc.add(new Prisma.Decimal(l.discountAmount)),
    new Prisma.Decimal(0),
  );

  return prisma.$transaction(async (tx) => {
    if (params.sourceId) {
      const concurrent = await tx.sriDocument.findFirst({
        where: { tenantId: params.tenantId, sourceType: "PURCHASE_SETTLEMENT", sourceId: params.sourceId },
        select: { id: true },
      });
      if (concurrent) return { documentId: concurrent.id, alreadyExists: true };
    }

    const document = await tx.sriDocument.create({
      data: {
        tenantId: params.tenantId,
        sourceType: "PURCHASE_SETTLEMENT",
        sourceId: params.sourceId ?? null,
        documentType: "PURCHASE_SETTLEMENT",
        status: "DRAFT",
        environment: profile.environment,
        establishmentId: establishment.id,
        issuePointId: issuePoint.id,
        customerName: params.supplierName,
        customerIdentification: params.supplierIdentification,
        customerEmail: params.supplierEmail ?? null,
        subtotal: sriSubtotal,
        taxTotal: sriTaxTotal,
        discountTotal: sriDiscountTotal,
        grandTotal: sriSubtotal.add(sriTaxTotal),
        sriPaymentCode: params.sriPaymentCode,
        issuedAt: params.issuedAt,
        lines: {
          create: params.lines.map((l) => ({
            itemName: l.description,
            itemCode: l.productCode ?? "NA",
            quantity: new Prisma.Decimal(l.quantity),
            unitPrice: new Prisma.Decimal(l.unitPrice),
            discountAmount: new Prisma.Decimal(l.discountAmount),
            subtotal: new Prisma.Decimal(l.subtotal),
            taxRate: new Prisma.Decimal(l.taxRate),
            taxAmount: new Prisma.Decimal(l.taxAmount),
            total: new Prisma.Decimal(l.subtotal).add(new Prisma.Decimal(l.taxAmount)),
          })),
        },
      },
      select: { id: true },
    });

    return { documentId: document.id, alreadyExists: false };
  });
}

export async function startSriFlowFromSettlement(params: {
  tenantId: string;
  sriDocumentId: string;
  requestedByUserId?: string;
}): Promise<SettlementSriFlowResult> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const current = await getSriDocumentById(params.tenantId, params.sriDocumentId);
  if (!current) throw new Error("No se encontró el documento SRI de la liquidación de compra.");
  if (current.documentType !== "PURCHASE_SETTLEMENT") throw new Error("El documento no es una liquidación de compra.");

  if (current.status === "DRAFT") {
    const checklist = await getSriDocumentTechnicalChecklist(params.tenantId, current.id);
    if (!checklist) throw new Error("No se pudo validar el checklist técnico.");
    if (checklist.blockingIssues.length > 0) {
      throw new Error(`La liquidación de compra no puede prepararse: ${checklist.blockingIssues.join("; ")}`);
    }

    await reserveSriDocumentNumberingForTesting({
      tenantId: params.tenantId,
      documentId: current.id,
    });

    await prisma.sriDocument.update({
      where: { id: current.id },
      data: { status: "READY_FOR_TESTING" },
    });
  }

  const afterReady = await prisma.sriDocument.findFirst({
    where: { id: params.sriDocumentId, tenantId: params.tenantId },
    include: {
      signingJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      submissionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!afterReady) throw new Error("No se pudo recargar el comprobante SRI.");

  if (afterReady.status === "READY_FOR_TESTING") {
    const signing = await createSriSigningJobForDocument({
      tenantId: params.tenantId,
      documentId: afterReady.id,
      requestedByUserId: params.requestedByUserId,
    });
    if (!signing.ok) throw new Error(signing.reason);
  }

  const afterSigning = await prisma.sriDocument.findFirst({
    where: { id: params.sriDocumentId, tenantId: params.tenantId },
    include: {
      signingJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      submissionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!afterSigning) throw new Error("No se pudo consultar el estado actualizado.");

  if (afterSigning.status === "SIGNED") {
    const submission = await createSriSubmissionJobForDocument({
      tenantId: params.tenantId,
      documentId: afterSigning.id,
    });
    if (!submission.ok && submission.code !== "WRONG_STATUS") throw new Error(submission.reason);
  }

  const finalDoc = await prisma.sriDocument.findFirst({
    where: { id: params.sriDocumentId, tenantId: params.tenantId },
    include: {
      signingJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      submissionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!finalDoc) throw new Error("No se pudo obtener el estado final.");

  const signingJob = finalDoc.signingJobs[0] ?? null;
  const submissionJob = finalDoc.submissionJobs[0] ?? null;

  const message = finalDoc.status === "AUTHORIZED"
    ? "La liquidación de compra fue autorizada por el SRI."
    : finalDoc.status === "REJECTED"
      ? "La liquidación de compra fue rechazada por el SRI."
      : finalDoc.status === "SENT"
        ? "La liquidación fue recibida por SRI y continúa su seguimiento."
        : "La liquidación de compra está en proceso de firma y envío.";

  return {
    sriDocumentId: finalDoc.id,
    documentStatus: finalDoc.status,
    message,
    signingJobStatus: signingJob?.status ?? null,
    submissionJobStatus: submissionJob?.status ?? null,
  };
}
