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

export type CreditNoteSriFlowResult = {
  creditNoteId: string;
  sriDocumentId: string;
  documentStatus: string;
  creditNoteStatus: string;
  message: string;
  signingJobStatus: string | null;
  submissionJobStatus: string | null;
};

export async function createDraftSriDocumentFromCreditNote(params: {
  tenantId: string;
  creditNoteId: string;
  establishmentId?: string;
  issuePointId?: string;
}): Promise<{ documentId: string; alreadyExists: boolean }> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const note = await prisma.salesCreditNote.findFirst({
    where: { id: params.creditNoteId, tenantId: params.tenantId },
    include: {
      items: true,
      sourceSriDocument: {
        select: {
          id: true,
          status: true,
          customerName: true,
          customerIdentification: true,
          customerIdentificationType: true,
          customerEmail: true,
          customerPhone: true,
          sequentialNumber: true,
          issuedAt: true,
          establishment: { select: { id: true, code: true, name: true, address: true, isActive: true } },
          issuePoint: { select: { id: true, code: true, isActive: true } },
        },
      },
    },
  });

  if (!note) throw new Error("Nota de crédito no encontrada.");
  if (note.status === "CANCELLED") throw new Error("La nota de crédito está cancelada.");

  if (note.sriDocumentId) {
    return { documentId: note.sriDocumentId, alreadyExists: true };
  }

  const srcDoc = note.sourceSriDocument;
  if (srcDoc.status !== "AUTHORIZED") {
    throw new Error("La factura de origen debe estar AUTORIZADA por el SRI.");
  }

  const profile = await requireResolvedSriTaxRegime(params.tenantId);

  const establishment = params.establishmentId
    ? await prisma.sriEstablishment.findFirst({
        where: { id: params.establishmentId, tenantId: params.tenantId, isActive: true },
      })
    : srcDoc.establishment.isActive
      ? srcDoc.establishment
      : await prisma.sriEstablishment.findFirst({
          where: { tenantId: params.tenantId, isActive: true },
          orderBy: [{ isMain: "desc" }, { code: "asc" }],
        });

  if (!establishment) throw new Error("No hay establecimientos SRI activos.");

  const estId = "id" in establishment ? establishment.id : (establishment as { id: string }).id;

  const issuePoint = params.issuePointId
    ? await prisma.sriIssuePoint.findFirst({
        where: { id: params.issuePointId, tenantId: params.tenantId, establishmentId: estId, isActive: true },
      })
    : srcDoc.issuePoint.isActive && srcDoc.establishment.id === estId
      ? srcDoc.issuePoint
      : await prisma.sriIssuePoint.findFirst({
          where: { tenantId: params.tenantId, establishmentId: estId, isActive: true },
          orderBy: { code: "asc" },
        });

  if (!issuePoint) throw new Error("No hay puntos de emisión activos para el establecimiento.");

  const ipId = "id" in issuePoint ? issuePoint.id : (issuePoint as { id: string }).id;

  const sequence = await prisma.sriDocumentSequence.findFirst({
    where: {
      tenantId: params.tenantId,
      establishmentId: estId,
      issuePointId: ipId,
      documentType: "CREDIT_NOTE",
      isActive: true,
    },
  });
  if (!sequence) {
    throw new Error("No hay secuencia de nota de crédito configurada para este establecimiento y punto de emisión. Crea una en SRI → Secuenciales.");
  }

  const srcDisplayNumber = srcDoc.sequentialNumber != null
    ? `${srcDoc.establishment.code}-${srcDoc.issuePoint.code}-${String(srcDoc.sequentialNumber).padStart(9, "0")}`
    : null;

  if (!srcDisplayNumber) throw new Error("La factura de origen no tiene número secuencial asignado.");

  const lines = note.items.map((item) => ({
    itemName: item.productName,
    itemCode: item.code?.trim() || null,
    itemAuxiliaryCode: null as string | null,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discountAmount: item.discount,
    subtotal: item.subtotal,
    taxRate: item.taxRate,
    taxAmount: item.taxAmount,
    total: item.total,
    taxCategory: item.taxCategory,
  }));

  const sriSubtotal = lines.reduce((acc, l) => acc.add(l.subtotal), new Prisma.Decimal(0));
  const sriTaxTotal = lines.reduce((acc, l) => acc.add(l.taxAmount), new Prisma.Decimal(0));
  const sriDiscountTotal = lines.reduce((acc, l) => acc.add(l.discountAmount), new Prisma.Decimal(0));

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesCreditNote" WHERE "id"=${params.creditNoteId} AND "tenantId"=${params.tenantId} FOR UPDATE`;

    const concurrent = await tx.sriDocument.findFirst({
      where: { tenantId: params.tenantId, sourceType: "SALES_CREDIT_NOTE", sourceId: params.creditNoteId },
      select: { id: true },
    });
    if (concurrent) {
      await tx.salesCreditNote.update({
        where: { id: params.creditNoteId },
        data: { sriDocumentId: concurrent.id },
      });
      return { documentId: concurrent.id, alreadyExists: true };
    }

    const document = await tx.sriDocument.create({
      data: {
        tenantId: params.tenantId,
        sourceType: "SALES_CREDIT_NOTE",
        sourceId: params.creditNoteId,
        documentType: "CREDIT_NOTE",
        status: "DRAFT",
        environment: profile.environment,
        establishmentId: estId,
        issuePointId: ipId,
        customerName: srcDoc.customerName ?? "Consumidor Final",
        customerIdentification: srcDoc.customerIdentification,
        customerIdentificationType: srcDoc.customerIdentificationType,
        customerEmail: srcDoc.customerEmail,
        customerPhone: srcDoc.customerPhone,
        subtotal: sriSubtotal,
        taxTotal: sriTaxTotal,
        discountTotal: sriDiscountTotal,
        grandTotal: sriSubtotal.add(sriTaxTotal),
        issuedAt: note.issueDate,
        lines: { create: lines },
      },
      select: { id: true },
    });

    await tx.salesCreditNote.update({
      where: { id: params.creditNoteId },
      data: { sriDocumentId: document.id, status: "PENDING_SRI" },
    });

    return { documentId: document.id, alreadyExists: false };
  });
}

export async function startSriFlowFromCreditNote(params: {
  tenantId: string;
  creditNoteId: string;
  requestedByUserId?: string;
  establishmentId?: string;
  issuePointId?: string;
}): Promise<CreditNoteSriFlowResult> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const draft = await createDraftSriDocumentFromCreditNote({
    tenantId: params.tenantId,
    creditNoteId: params.creditNoteId,
    establishmentId: params.establishmentId,
    issuePointId: params.issuePointId,
  });

  const current = await getSriDocumentById(params.tenantId, draft.documentId);
  if (!current) throw new Error("No se encontró el documento SRI asociado a la nota de crédito.");

  if (current.status === "DRAFT") {
    const checklist = await getSriDocumentTechnicalChecklist(params.tenantId, current.id);
    if (!checklist) throw new Error("No se pudo validar el checklist técnico del comprobante.");
    if (checklist.blockingIssues.length > 0) {
      throw new Error(`La nota de crédito SRI no puede prepararse: ${checklist.blockingIssues.join("; ")}`);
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
    where: { id: draft.documentId, tenantId: params.tenantId },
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
    where: { id: draft.documentId, tenantId: params.tenantId },
    include: {
      signingJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      submissionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!afterSigning) throw new Error("No se pudo consultar el estado actualizado del comprobante SRI.");

  if (afterSigning.status === "SIGNED") {
    const submission = await createSriSubmissionJobForDocument({
      tenantId: params.tenantId,
      documentId: afterSigning.id,
    });
    if (!submission.ok && submission.code !== "WRONG_STATUS") throw new Error(submission.reason);
  }

  const finalDoc = await prisma.sriDocument.findFirst({
    where: { id: draft.documentId, tenantId: params.tenantId },
    include: {
      signingJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      submissionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!finalDoc) throw new Error("No se pudo obtener el estado final del flujo SRI.");

  const note = await prisma.salesCreditNote.findFirst({
    where: { id: params.creditNoteId, tenantId: params.tenantId },
    select: { status: true },
  });

  const signingJob = finalDoc.signingJobs[0] ?? null;
  const submissionJob = finalDoc.submissionJobs[0] ?? null;

  const message = finalDoc.status === "AUTHORIZED"
    ? "La nota de crédito fue autorizada por el SRI."
    : finalDoc.status === "REJECTED"
      ? "La nota de crédito fue rechazada por el SRI. Revise los errores."
      : finalDoc.status === "SENT"
        ? "La nota de crédito fue recibida por SRI y continúa su seguimiento."
        : "La nota de crédito SRI está en proceso de firma y envío.";

  return {
    creditNoteId: params.creditNoteId,
    sriDocumentId: finalDoc.id,
    documentStatus: finalDoc.status,
    creditNoteStatus: note?.status ?? "PENDING_SRI",
    message,
    signingJobStatus: signingJob?.status ?? null,
    submissionJobStatus: submissionJob?.status ?? null,
  };
}
