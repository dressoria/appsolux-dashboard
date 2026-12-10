import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  completeSriSigningAndTransitionDocument,
  markSriSigningJobFailed,
} from "@/lib/core/sri-signing-jobs";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const received = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const jobId = typeof body.jobId === "string" ? body.jobId : null;
  if (!jobId) {
    return NextResponse.json({ error: "jobId required." }, { status: 400 });
  }

  const success = body.success === true;

  if (success) {
    const signedXmlStorageKey = typeof body.signedXmlStorageKey === "string" ? body.signedXmlStorageKey : null;
    const signedXmlHash = typeof body.signedXmlHash === "string" ? body.signedXmlHash : null;
    if (!signedXmlStorageKey || !signedXmlHash) {
      return NextResponse.json({ error: "signedXmlStorageKey and signedXmlHash required for success." }, { status: 400 });
    }

    const job = await completeSriSigningAndTransitionDocument(jobId, {
      signedXmlStorageKey,
      signedXmlHash,
    });

    return NextResponse.json({
      ok: true,
      jobId: job.id,
      status: job.status,
      documentTransitioned: true,
    });
  }

  const errorCode = typeof body.errorCode === "string" ? body.errorCode : "WORKER_ERROR";
  const errorMessage = typeof body.errorMessage === "string" ? body.errorMessage : "Unknown worker error.";

  const job = await markSriSigningJobFailed(jobId, { errorCode, errorMessage });

  return NextResponse.json({
    ok: true,
    jobId: job.id,
    status: job.status,
    retryable: job.status === "QUEUED",
  });
}
