import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { claimNextSriSubmissionJob } from "@/lib/core/sri-submission-jobs";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  const received = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body ok */ }

  const workerId = typeof body.workerId === "string" ? body.workerId : "default-worker";

  const result = await claimNextSriSubmissionJob(workerId);
  if (!result) {
    return NextResponse.json({ claimed: false });
  }

  return NextResponse.json({
    claimed: true,
    job: {
      id: result.id,
      tenantId: result.tenantId,
      documentId: result.documentId,
      environment: result.environment,
      sriAccessKey: result.sriAccessKey,
      status: result.status,
      attempts: result.attempts,
    },
  });
}
