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

export type RemissionGuideSriFlowResult = {
  sriDocumentId: string;
  documentStatus: string;
  message: string;
  signingJobStatus: string | null;
  submissionJobStatus: string | null;
};

export type RemissionGuideRecipientInput = {
  identification: string;
  name: string;
  address: string;
  transferReason: string;
  items: Array<{
    code: string;
    description: string;
    quantity: number;
  }>;
};

export async function createDraftSriDocumentFromRemissionGuide(params: {
  tenantId: string;
  transporterName: string;
  transporterIdentification: string;
  transporterIdentificationType?: "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null;
  licensePlate: string;
  departureAddress: string;
  transportStartDate: Date;
  transportEndDate: Date;
  issuedAt: Date;
  recipients: RemissionGuideRecipientInput[];
  establishmentId?: string;
  issuePointId?: string;
  sourceId?: string;
}): Promise<{ documentId: string; alreadyExists: boolean }> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  if (params.recipients.length === 0) {
    throw new Error("La guía de remisión debe tener al menos un destinatario.");
  }

  if (params.sourceId) {
    const existing = await prisma.sriDocument.findFirst({
      where: { tenantId: params.tenantId, sourceType: "REFERRAL_GUIDE", sourceId: params.sourceId },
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
      documentType: "REFERRAL_GUIDE",
      isActive: true,
    },
  });
  if (!sequence) {
    throw new Error("No hay secuencia de guía de remisión para este establecimiento y punto de emisión. Crea una en SRI → Secuenciales.");
  }

  return prisma.$transaction(async (tx) => {
    if (params.sourceId) {
      const concurrent = await tx.sriDocument.findFirst({
        where: { tenantId: params.tenantId, sourceType: "REFERRAL_GUIDE", sourceId: params.sourceId },
        select: { id: true },
      });
      if (concurrent) return { documentId: concurrent.id, alreadyExists: true };
    }

    const document = await tx.sriDocument.create({
      data: {
        tenantId: params.tenantId,
        sourceType: "REFERRAL_GUIDE",
        sourceId: params.sourceId ?? null,
        documentType: "REFERRAL_GUIDE",
        status: "DRAFT",
        environment: profile.environment,
        establishmentId: establishment.id,
        issuePointId: issuePoint.id,
        customerName: params.transporterName,
        customerIdentification: params.transporterIdentification,
        subtotal: new Prisma.Decimal(0),
        taxTotal: new Prisma.Decimal(0),
        discountTotal: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(0),
        issuedAt: params.issuedAt,
      },
      select: { id: true },
    });

    return { documentId: document.id, alreadyExists: false };
  });
}

export async function startSriFlowFromRemissionGuide(params: {
  tenantId: string;
  sriDocumentId: string;
  requestedByUserId?: string;
}): Promise<RemissionGuideSriFlowResult> {
  await requireTenantOperationalAccess(params.tenantId);
  const prisma = getPrismaClient();

  const current = await getSriDocumentById(params.tenantId, params.sriDocumentId);
  if (!current) throw new Error("No se encontró el documento SRI de la guía de remisión.");
  if (current.documentType !== "REFERRAL_GUIDE") throw new Error("El documento no es una guía de remisión.");

  if (current.status === "DRAFT") {
    const checklist = await getSriDocumentTechnicalChecklist(params.tenantId, current.id);
    if (!checklist) throw new Error("No se pudo validar el checklist técnico.");
    if (checklist.blockingIssues.length > 0) {
      throw new Error(`La guía de remisión no puede prepararse: ${checklist.blockingIssues.join("; ")}`);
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
    ? "La guía de remisión fue autorizada por el SRI."
    : finalDoc.status === "REJECTED"
      ? "La guía de remisión fue rechazada por el SRI."
      : finalDoc.status === "SENT"
        ? "La guía fue recibida por SRI y continúa su seguimiento."
        : "La guía de remisión está en proceso de firma y envío.";

  return {
    sriDocumentId: finalDoc.id,
    documentStatus: finalDoc.status,
    message,
    signingJobStatus: signingJob?.status ?? null,
    submissionJobStatus: submissionJob?.status ?? null,
  };
}
