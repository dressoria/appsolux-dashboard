import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { processSubmissionJob, retryAuthorizationCheck } from "@/lib/core/sri-submission-processor";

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

  const action = typeof body.action === "string" ? body.action : "process";

  try {
    const result = action === "retry_authorization"
      ? await retryAuthorizationCheck(jobId)
      : await processSubmissionJob(jobId);

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Internal error.";
    return NextResponse.json({ ok: false, status: "FAILED", error: msg }, { status: 500 });
  }
}
