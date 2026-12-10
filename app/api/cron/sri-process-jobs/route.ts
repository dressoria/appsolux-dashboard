import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/db/prisma";
import { claimNextSriSubmissionJob } from "@/lib/core/sri-submission-jobs";
import { processSubmissionJob, retryAuthorizationCheck } from "@/lib/core/sri-submission-processor";
import { recoverPendingDocuments } from "@/lib/core/sri-post-authorization-recovery";

export const runtime = "nodejs";
const MAX_JOBS_PER_INVOCATION = 10;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const results: Array<{ jobId: string; type: string; result: string }> = [];

  const prisma = getPrismaClient();
  const receivedJobs = await prisma.sriSubmissionJob.findMany({
    where: { status: "RECEIVED" },
    orderBy: { receivedAt: "asc" },
    take: MAX_JOBS_PER_INVOCATION,
    select: { id: true },
  });

  for (const { id } of receivedJobs) {
    try {
      const r = await retryAuthorizationCheck(id);
      results.push({ jobId: id, type: "authorization_retry", result: r.status });
    } catch (err) {
      results.push({ jobId: id, type: "authorization_retry", result: err instanceof Error ? err.message : "error" });
    }
  }

  let submissionsProcessed = 0;
  while (submissionsProcessed < MAX_JOBS_PER_INVOCATION) {
    const job = await claimNextSriSubmissionJob("cron-sri-processor");
    if (!job) break;
    submissionsProcessed++;

    try {
      const r = await processSubmissionJob(job.id);
      results.push({ jobId: job.id, type: "submission", result: r.status });
    } catch (err) {
      results.push({ jobId: job.id, type: "submission", result: err instanceof Error ? err.message : "error" });
    }
  }

  const recoveryResults = await recoverPendingDocuments(5);
  for (const r of recoveryResults) {
    const summary = [...r.actions, ...r.errors.map((e) => `ERR: ${e}`)].join("; ") || "no-op";
    results.push({ jobId: r.documentId, type: "recovery", result: summary });
  }

  return NextResponse.json({
    ok: true,
    processed: results.length,
    results,
  });
}
