import "@/lib/security/server-only";

import { getPrismaClient } from "@/lib/db/prisma";
import { readSignedXml } from "./sri-signed-xml-storage";
import {
  saveAuthorizedXml,
} from "./sri-authorized-xml-storage";
import {
  sendSignedXmlToSri,
  fetchAuthorizedXml,
  getSriAuthorizationUrl,
} from "./sri-soap-client";
import {
  markSriSubmissionJobReceived,
  markSriSubmissionJobAuthorized,
  markSriSubmissionJobRejected,
  markSriSubmissionJobFailed,
} from "./sri-submission-jobs";
import { deliverAuthorizedDocumentByEmail, generateAndStoreRide } from "./sri-email-delivery";

export type ProcessSubmissionResult =
  | { ok: true; status: "AUTHORIZED"; authorizationNumber: string }
  | { ok: true; status: "RECEIVED"; message: string }
  | { ok: false; status: "REJECTED"; errors: string[] }
  | { ok: false; status: "FAILED"; error: string };

export async function processSubmissionJob(jobId: string): Promise<ProcessSubmissionResult> {
  const prisma = getPrismaClient();

  const job = await prisma.sriSubmissionJob.findUniqueOrThrow({
    where: { id: jobId },
    include: {
      document: {
        select: { id: true, tenantId: true, accessKey: true, status: true },
      },
    },
  });

  if (job.status !== "RUNNING") {
    return { ok: false, status: "FAILED", error: `Job status is ${job.status}, expected RUNNING.` };
  }

  const signingJob = await prisma.sriSigningJob.findFirst({
    where: {
      documentId: job.documentId,
      status: "SUCCEEDED",
      signedXmlStorageKey: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: { signedXmlStorageKey: true },
  });

  if (!signingJob?.signedXmlStorageKey) {
    await markSriSubmissionJobFailed({
      jobId,
      errorCode: "NO_SIGNED_XML",
      errorMessage: "No signed XML found for this document.",
    });
    return { ok: false, status: "FAILED", error: "No signed XML found." };
  }

  let signedXml: string;
  try {
    signedXml = await readSignedXml(signingJob.signedXmlStorageKey);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error reading signed XML.";
    await markSriSubmissionJobFailed({
      jobId,
      errorCode: "STORAGE_READ_ERROR",
      errorMessage: msg,
    });
    return { ok: false, status: "FAILED", error: msg };
  }

  const reception = await sendSignedXmlToSri(signedXml, job.environment as "TEST" | "PRODUCTION");

  if (!reception.accepted) {
    if (reception.status === "SERVICE_ERROR" || reception.status === "NETWORK_ERROR") {
      await markSriSubmissionJobFailed({
        jobId,
        errorCode: reception.status,
        errorMessage: reception.errors.join("; "),
        responseRaw: { status: reception.status, errors: reception.errors },
      });
      return { ok: false, status: "FAILED", error: reception.errors.join("; ") };
    }

    await markSriSubmissionJobRejected({
      jobId,
      receiptStatus: reception.status,
      errorMessage: reception.errors.join("; "),
      responseRaw: { status: reception.status, errors: reception.errors },
    });
    return { ok: false, status: "REJECTED", errors: reception.errors };
  }

  await markSriSubmissionJobReceived({
    jobId,
    receiptStatus: "RECIBIDA",
    accessKey: job.sriAccessKey,
    responseRaw: { status: "RECIBIDA" },
  });

  if (!job.sriAccessKey || !/^\d{49}$/.test(job.sriAccessKey)) {
    return { ok: true, status: "RECEIVED", message: "Received by SRI. Awaiting authorization query." };
  }

  const authUrl = getSriAuthorizationUrl(job.environment as "TEST" | "PRODUCTION");
  const authResult = await fetchAuthorizedXml(job.sriAccessKey, authUrl);

  if (authResult.authorized && authResult.authorizationNumber) {
    if (authResult.xml) {
      try {
        const storageKey = await saveAuthorizedXml(
          job.document.tenantId,
          job.documentId,
          authResult.xml,
        );
        await prisma.sriSubmissionJob.update({
          where: { id: jobId },
          data: { authorizedXmlStorageKey: storageKey },
        });
      } catch {
        // Storage failure doesn't block authorization
      }
    }

    await markSriSubmissionJobAuthorized({
      jobId,
      authorizationNumber: authResult.authorizationNumber,
      accessKey: job.sriAccessKey,
      authorizationStatus: authResult.status,
      authorizedAt: authResult.authorizationDate
        ? new Date(authResult.authorizationDate)
        : undefined,
      responseRaw: {
        status: authResult.status,
        authorizationNumber: authResult.authorizationNumber,
        errors: authResult.errors,
      },
    });

    await runPostAuthorizationTasks(job.document.tenantId, job.documentId, authResult.xml);

    return {
      ok: true,
      status: "AUTHORIZED",
      authorizationNumber: authResult.authorizationNumber,
    };
  }

  if (authResult.status === "NO AUTORIZADO" || authResult.errors.length > 0) {
    await markSriSubmissionJobRejected({
      jobId,
      authorizationStatus: authResult.status,
      accessKey: job.sriAccessKey,
      errorMessage: authResult.errors.join("; ") || "Not authorized by SRI.",
      responseRaw: {
        status: authResult.status,
        errors: authResult.errors,
      },
    });
    return { ok: false, status: "REJECTED", errors: authResult.errors };
  }

  return {
    ok: true,
    status: "RECEIVED",
    message: "Received by SRI. Authorization pending — will be verified on next check.",
  };
}

export async function retryAuthorizationCheck(
  jobId: string,
): Promise<ProcessSubmissionResult> {
  const prisma = getPrismaClient();

  const job = await prisma.sriSubmissionJob.findUniqueOrThrow({
    where: { id: jobId },
    include: {
      document: { select: { id: true, tenantId: true } },
    },
  });

  if (job.status !== "RECEIVED") {
    return { ok: false, status: "FAILED", error: `Job status is ${job.status}, expected RECEIVED.` };
  }

  if (!job.sriAccessKey || !/^\d{49}$/.test(job.sriAccessKey)) {
    return { ok: false, status: "FAILED", error: "Missing valid access key for authorization check." };
  }

  const authUrl = getSriAuthorizationUrl(job.environment as "TEST" | "PRODUCTION");
  const authResult = await fetchAuthorizedXml(job.sriAccessKey, authUrl);

  if (authResult.authorized && authResult.authorizationNumber) {
    if (authResult.xml) {
      try {
        const storageKey = await saveAuthorizedXml(
          job.document.tenantId,
          job.documentId,
          authResult.xml,
        );
        await prisma.sriSubmissionJob.update({
          where: { id: jobId },
          data: { authorizedXmlStorageKey: storageKey },
        });
      } catch {
        // Storage failure doesn't block authorization
      }
    }

    await markSriSubmissionJobAuthorized({
      jobId,
      authorizationNumber: authResult.authorizationNumber,
      accessKey: job.sriAccessKey,
      authorizationStatus: authResult.status,
      authorizedAt: authResult.authorizationDate
        ? new Date(authResult.authorizationDate)
        : undefined,
      responseRaw: {
        status: authResult.status,
        authorizationNumber: authResult.authorizationNumber,
      },
    });

    await runPostAuthorizationTasks(job.document.tenantId, job.documentId, authResult.xml);

    return {
      ok: true,
      status: "AUTHORIZED",
      authorizationNumber: authResult.authorizationNumber,
    };
  }

  if (authResult.status === "NO AUTORIZADO") {
    await markSriSubmissionJobRejected({
      jobId,
      authorizationStatus: authResult.status,
      accessKey: job.sriAccessKey,
      errorMessage: authResult.errors.join("; ") || "Not authorized by SRI.",
      responseRaw: { status: authResult.status, errors: authResult.errors },
    });
    return { ok: false, status: "REJECTED", errors: authResult.errors };
  }

  return {
    ok: true,
    status: "RECEIVED",
    message: "Authorization still pending.",
  };
}

async function runPostAuthorizationTasks(
  tenantId: string,
  documentId: string,
  authorizedXml?: string | null,
): Promise<void> {
  const prisma = getPrismaClient();
  const doc = await prisma.sriDocument.findFirst({
    where: { id: documentId, tenantId },
    select: { documentType: true, ridePdfStorageKey: true, emailStatus: true },
  });
  if (!doc) return;

  if (!doc.ridePdfStorageKey && authorizedXml) {
    try {
      await generateAndStoreRide(tenantId, documentId, authorizedXml, doc.documentType);
    } catch {
      // RIDE generation failure must not block authorization
    }
  }

  if (doc.emailStatus === "PENDING") {
    try {
      await deliverAuthorizedDocumentByEmail({ tenantId, documentId });
    } catch {
      // Email failure must not invalidate authorization
    }
  }
}
