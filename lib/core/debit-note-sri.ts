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

export type DebitNoteSriFlowResult = {
  debitNoteId: string;
  sriDocumentId: string;
  documentStatus: string;
  debitNoteStatus: string;
  message: string;
  signingJobStatus: string | null;
  submissionJobStatus: string | null;
};

export async function createDraftSriDocumentFromDebitNote(params: {
  tenantId: string;
  debitNoteId: string;
  establishmentId?: string;
  issuePointId?: string;
}): Promise<{ documentId: string; alreadyExists: boolean }> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const note = await prisma.salesDebitNote.findFirst({
    where: { id: params.debitNoteId, tenantId: params.tenantId },
    include: {
      reasons: true,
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

  if (!note) throw new Error("Nota de débito no encontrada.");
  if (note.status === "CANCELLED") throw new Error("La nota de débito está cancelada.");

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
      documentType: "DEBIT_NOTE",
      isActive: true,
    },
  });
  if (!sequence) {
    throw new Error("No hay secuencia de nota de débito configurada para este establecimiento y punto de emisión. Crea una en SRI → Secuenciales.");
  }

  const sriSubtotal = note.reasons.reduce(
    (acc, r) => acc.add(r.amount),
    new Prisma.Decimal(0),
  );
  const sriTaxTotal = note.reasons.reduce(
    (acc, r) => acc.add(r.taxAmount),
    new Prisma.Decimal(0),
  );

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesDebitNote" WHERE "id"=${params.debitNoteId} AND "tenantId"=${params.tenantId} FOR UPDATE`;

    const concurrent = await tx.sriDocument.findFirst({
      where: { tenantId: params.tenantId, sourceType: "SALES_DEBIT_NOTE", sourceId: params.debitNoteId },
      select: { id: true },
    });
    if (concurrent) {
      await tx.salesDebitNote.update({
        where: { id: params.debitNoteId },
        data: { sriDocumentId: concurrent.id },
      });
      return { documentId: concurrent.id, alreadyExists: true };
    }

    const document = await tx.sriDocument.create({
      data: {
        tenantId: params.tenantId,
        sourceType: "SALES_DEBIT_NOTE",
        sourceId: params.debitNoteId,
        documentType: "DEBIT_NOTE",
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
        discountTotal: new Prisma.Decimal(0),
        grandTotal: sriSubtotal.add(sriTaxTotal),
        issuedAt: note.issueDate,
      },
      select: { id: true },
    });

    await tx.salesDebitNote.update({
      where: { id: params.debitNoteId },
      data: { sriDocumentId: document.id, status: "PENDING_SRI" },
    });

    return { documentId: document.id, alreadyExists: false };
  });
}

export async function startSriFlowFromDebitNote(params: {
  tenantId: string;
  debitNoteId: string;
  requestedByUserId?: string;
  establishmentId?: string;
  issuePointId?: string;
}): Promise<DebitNoteSriFlowResult> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const draft = await createDraftSriDocumentFromDebitNote({
    tenantId: params.tenantId,
    debitNoteId: params.debitNoteId,
    establishmentId: params.establishmentId,
    issuePointId: params.issuePointId,
  });

  const current = await getSriDocumentById(params.tenantId, draft.documentId);
  if (!current) throw new Error("No se encontró el documento SRI asociado a la nota de débito.");

  if (current.status === "DRAFT") {
    const checklist = await getSriDocumentTechnicalChecklist(params.tenantId, current.id);
    if (!checklist) throw new Error("No se pudo validar el checklist técnico del comprobante.");
    if (checklist.blockingIssues.length > 0) {
      throw new Error(`La nota de débito SRI no puede prepararse: ${checklist.blockingIssues.join("; ")}`);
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

  const dbNote = await prisma.salesDebitNote.findFirst({
    where: { id: params.debitNoteId, tenantId: params.tenantId },
    select: { status: true },
  });

  const signingJob = finalDoc.signingJobs[0] ?? null;
  const submissionJob = finalDoc.submissionJobs[0] ?? null;

  const message = finalDoc.status === "AUTHORIZED"
    ? "La nota de débito fue autorizada por el SRI."
    : finalDoc.status === "REJECTED"
      ? "La nota de débito fue rechazada por el SRI. Revise los errores."
      : finalDoc.status === "SENT"
        ? "La nota de débito fue recibida por SRI y continúa su seguimiento."
        : "La nota de débito SRI está en proceso de firma y envío.";

  return {
    debitNoteId: params.debitNoteId,
    sriDocumentId: finalDoc.id,
    documentStatus: finalDoc.status,
    debitNoteStatus: dbNote?.status ?? "PENDING_SRI",
    message,
    signingJobStatus: signingJob?.status ?? null,
    submissionJobStatus: submissionJob?.status ?? null,
  };
}
