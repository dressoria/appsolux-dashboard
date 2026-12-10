import "@/lib/security/server-only";

import { getPrismaClient } from "@/lib/db/prisma";
import { readAuthorizedXml } from "./sri-authorized-xml-storage";
import { generateAndStoreRide, deliverAuthorizedDocumentByEmail } from "./sri-email-delivery";
import { applyDebitNoteEffects } from "./debit-note-effects";
import { postWithholdingEmittedJournal, postWithholdingReceivedJournal } from "./treasury/accounting";

export type RecoveryResult = {
  documentId: string;
  actions: string[];
  errors: string[];
};

export async function recoverAuthorizedDocument(
  tenantId: string,
  documentId: string,
): Promise<RecoveryResult> {
  const result: RecoveryResult = { documentId, actions: [], errors: [] };
  const prisma = getPrismaClient();

  const doc = await prisma.sriDocument.findFirst({
    where: { id: documentId, tenantId, status: "AUTHORIZED" },
    select: {
      id: true,
      documentType: true,
      sourceType: true,
      sourceId: true,
      ridePdfStorageKey: true,
      emailStatus: true,
      submissionJobs: {
        where: { status: "AUTHORIZED", authorizedXmlStorageKey: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { authorizedXmlStorageKey: true },
      },
    },
  });

  if (!doc) {
    result.errors.push("Document not found or not AUTHORIZED.");
    return result;
  }

  const storageKey = doc.submissionJobs[0]?.authorizedXmlStorageKey;
  let authorizedXml: string | null = null;
  if (storageKey) {
    try {
      authorizedXml = await readAuthorizedXml(storageKey);
    } catch {
      result.errors.push("Could not read authorized XML from storage.");
    }
  }

  if (!doc.ridePdfStorageKey && authorizedXml) {
    try {
      await generateAndStoreRide(tenantId, documentId, authorizedXml, doc.documentType);
      result.actions.push("RIDE generated");
    } catch (err) {
      result.errors.push(`RIDE generation failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  }

  if (doc.documentType === "DEBIT_NOTE" && doc.sourceType === "SALES_DEBIT_NOTE" && doc.sourceId) {
    try {
      const effectsResult = await applyDebitNoteEffects(tenantId, doc.sourceId, "system-recovery");
      if (effectsResult.alreadyApplied) {
        result.actions.push("Debit note effects: already applied");
      } else {
        result.actions.push("Debit note effects: applied");
      }
    } catch (err) {
      result.errors.push(`Debit note effects failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  }

  if (doc.documentType === "WITHHOLDING" && doc.sourceId) {
    try {
      const actor = { tenantId, userId: "system-recovery" };
      const isEmitted = doc.sourceType === "PURCHASE_WITHHOLDING";
      await prisma.$transaction(async (tx) => {
        if (isEmitted) {
          await postWithholdingEmittedJournal(tx as never, actor, documentId);
        } else {
          await postWithholdingReceivedJournal(tx as never, actor, documentId);
        }
      });
      result.actions.push(`Withholding journal: ${isEmitted ? "emitted" : "received"}`);
    } catch (err) {
      result.errors.push(`Withholding journal failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  }

  if (doc.emailStatus === "PENDING" || doc.emailStatus === "FAILED") {
    try {
      const emailResult = await deliverAuthorizedDocumentByEmail({ tenantId, documentId });
      if (emailResult.delivered) {
        result.actions.push(`Email sent to ${emailResult.to}`);
      } else {
        result.errors.push(`Email: ${emailResult.reason}`);
      }
    } catch (err) {
      result.errors.push(`Email failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  }

  return result;
}

export async function recoverPendingDocuments(maxDocuments: number = 10): Promise<RecoveryResult[]> {
  const prisma = getPrismaClient();

  const docs = await prisma.sriDocument.findMany({
    where: {
      status: "AUTHORIZED",
      OR: [
        { ridePdfStorageKey: null },
        { emailStatus: { in: ["PENDING", "FAILED"] } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    take: maxDocuments,
    select: { id: true, tenantId: true },
  });

  const results: RecoveryResult[] = [];
  for (const doc of docs) {
    const r = await recoverAuthorizedDocument(doc.tenantId, doc.id);
    results.push(r);
  }
  return results;
}
