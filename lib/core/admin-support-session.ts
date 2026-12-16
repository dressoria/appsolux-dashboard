import "@/lib/security/server-only";

import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { isInternalAdmin } from "@/lib/auth/internal-admin";
import type { AppsoluxUser } from "@/types/user";

// ─── Blocked operations during support sessions ───────────────────

const BLOCKED_OPERATIONS = new Set([
  "sri.emit_document",
  "sri.sign_document",
  "sri.annul_document",
  "sri.modify_credentials",
  "sri.download_certificate",
  "treasury.money_movement",
  "tenant.change_ownership",
  "tenant.mass_delete",
  "tenant.contractual_acceptance",
  "subscription.change_plan",
  "subscription.change_billing",
]);

const ALLOWED_SCOPES = [
  "products",
  "inventory",
  "customers",
  "suppliers",
  "warehouses",
  "configuration",
  "troubleshooting",
] as const;

export type SupportScope = (typeof ALLOWED_SCOPES)[number];

const DEFAULT_DURATION_MINUTES = 60;
const MAX_DURATION_MINUTES = 480;

// ─── Types ────────────────────────────────────────────────────────

export type StartSupportSessionInput = {
  tenantId: string;
  reason: string;
  authorizationRef?: string;
  scope: SupportScope[];
  durationMinutes?: number;
};

export type SupportSessionInfo = {
  id: string;
  adminEmail: string;
  tenantId: string;
  tenantName: string;
  reason: string;
  scope: string[];
  expiresAt: Date;
  startedAt: Date;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
};

// ─── Core functions ───────────────────────────────────────────────

export async function startSupportSession(
  adminUser: AppsoluxUser,
  input: StartSupportSessionInput,
) {
  assertSupportAdmin(adminUser);

  const prisma = getPrismaClient();

  const tenant = await prisma.tenant.findUnique({
    where: { id: input.tenantId },
    select: { id: true, name: true },
  });
  if (!tenant) {
    throw new SupportSessionError("Empresa no encontrada.", 404);
  }

  if (!input.reason || input.reason.trim().length < 10) {
    throw new SupportSessionError(
      "El motivo debe tener al menos 10 caracteres.",
      400,
    );
  }

  if (!Array.isArray(input.scope) || !input.scope.length) {
    throw new SupportSessionError(
      "Debe seleccionar al menos un alcance.",
      400,
    );
  }

  for (const s of input.scope) {
    if (!ALLOWED_SCOPES.includes(s)) {
      throw new SupportSessionError(`Alcance no válido: ${s}`, 400);
    }
  }

  if (!input.authorizationRef?.trim() || input.authorizationRef.trim().length < 5 || input.authorizationRef.length > 1000) throw new SupportSessionError("Registra la autorización documentada del cliente.", 400);
  if (input.reason.length > 2000 || !Array.isArray(input.scope) || input.scope.length > ALLOWED_SCOPES.length) throw new SupportSessionError("Datos de soporte inválidos.", 400);
  if (input.durationMinutes !== undefined && (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > MAX_DURATION_MINUTES)) throw new SupportSessionError("Duración inválida (5 a 480 minutos).", 400);
  return prisma.$transaction(async tx => {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${adminUser.id}), hashtext('admin-support-session'))::text`;
  await tx.adminSupportSession.updateMany({ where: { adminUserId: adminUser.id, status: "ACTIVE", expiresAt: { lte: new Date() } }, data: { status: "EXPIRED", endedAt: new Date() } });
  const durationMinutes = Math.min(
    Math.max(input.durationMinutes ?? DEFAULT_DURATION_MINUTES, 5),
    MAX_DURATION_MINUTES,
  );

  const existing = await tx.adminSupportSession.findFirst({
    where: {
      adminUserId: adminUser.id,
      status: "ACTIVE",
      expiresAt: { gt: new Date() },
    },
  });
  if (existing) {
    throw new SupportSessionError(
      "Ya tiene una sesión de soporte activa. Ciérrela primero.",
      409,
    );
  }

  const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);

  const session = await tx.adminSupportSession.create({
    data: {
      adminUserId: adminUser.id,
      adminEmail: adminUser.email,
      tenantId: input.tenantId,
      reason: input.reason.trim(),
      authorizationRef: input.authorizationRef?.trim() || null,
      scope: input.scope,
      expiresAt,
    },
  });

  await tx.adminSupportAuditEntry.create({
    data: {
      sessionId: session.id,
      adminEmail: adminUser.email,
      tenantId: input.tenantId,
      operation: "session.start",
      result: "success",
      details: {
        reason: input.reason.trim(),
        authorizationRef: input.authorizationRef?.trim() || null,
        scope: input.scope,
        durationMinutes,
      },
    },
  });

  return {
    id: session.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    expiresAt: session.expiresAt,
  };
  });
}

export async function getActiveSupportSession(
  adminUser: AppsoluxUser,
): Promise<SupportSessionInfo | null> {
  assertSupportAdmin(adminUser);

  const prisma = getPrismaClient();

  const session = await prisma.adminSupportSession.findFirst({
    where: {
      adminUserId: adminUser.id,
      status: "ACTIVE",
      expiresAt: { gt: new Date() },
    },
    include: {
      tenant: { select: { name: true } },
    },
    orderBy: { startedAt: "desc" },
  });

  if (!session) return null;

  return {
    id: session.id,
    adminEmail: session.adminEmail,
    tenantId: session.tenantId,
    tenantName: session.tenant.name,
    reason: session.reason,
    scope: session.scope,
    expiresAt: session.expiresAt,
    startedAt: session.startedAt,
    status: session.status,
  };
}

export async function validateSupportSession(
  sessionId: string,
): Promise<SupportSessionInfo | null> {
  const prisma = getPrismaClient();

  const session = await prisma.adminSupportSession.findUnique({
    where: { id: sessionId },
    include: {
      tenant: { select: { name: true } },
    },
  });

  if (!session) return null;

  if (session.status !== "ACTIVE" || session.expiresAt <= new Date()) {
    if (session.status === "ACTIVE") {
      await prisma.adminSupportSession.update({
        where: { id: sessionId },
        data: { status: "EXPIRED", endedAt: new Date() },
      });
    }
    return null;
  }

  return {
    id: session.id,
    adminEmail: session.adminEmail,
    tenantId: session.tenantId,
    tenantName: session.tenant.name,
    reason: session.reason,
    scope: session.scope,
    expiresAt: session.expiresAt,
    startedAt: session.startedAt,
    status: session.status,
  };
}

export async function endSupportSession(
  sessionId: string,
  adminUser: AppsoluxUser,
) {
  assertSupportAdmin(adminUser);

  const prisma = getPrismaClient();

  const session = await prisma.adminSupportSession.findUnique({
    where: { id: sessionId },
  });

  if (!session) {
    throw new SupportSessionError("Sesión no encontrada.", 404);
  }

  if (session.adminUserId !== adminUser.id) {
    throw new SupportSessionError(
      "Solo el administrador que inició la sesión puede cerrarla.",
      403,
    );
  }

  if (session.status !== "ACTIVE") {
    throw new SupportSessionError("La sesión ya fue cerrada.", 409);
  }

  await prisma.$transaction([
    prisma.adminSupportSession.update({
      where: { id: sessionId },
      data: {
        status: "REVOKED",
        endedAt: new Date(),
        revokedBy: adminUser.id,
      },
    }),
    prisma.adminSupportAuditEntry.create({
      data: {
        sessionId,
        adminEmail: adminUser.email,
        tenantId: session.tenantId,
        operation: "session.end",
        result: "success",
      },
    }),
  ]);
}

export async function auditSupportOperation(
  sessionId: string,
  operation: string,
  opts?: {
    entityType?: string;
    entityId?: string;
    details?: Prisma.InputJsonValue;
    result?: string;
  },
) {
  const prisma = getPrismaClient();

  const session = await prisma.adminSupportSession.findUnique({
    where: { id: sessionId },
    select: { adminEmail: true, tenantId: true },
  });

  if (!session) return;

  await prisma.adminSupportAuditEntry.create({
    data: {
      sessionId,
      adminEmail: session.adminEmail,
      tenantId: session.tenantId,
      operation,
      entityType: opts?.entityType ?? null,
      entityId: opts?.entityId ?? null,
      details: opts?.details ?? Prisma.JsonNull,
      result: opts?.result ?? "success",
    },
  });
}

export function isOperationBlocked(operation: string): boolean {
  return BLOCKED_OPERATIONS.has(operation);
}

export function getBlockedOperations(): string[] {
  return Array.from(BLOCKED_OPERATIONS);
}

export function getAllowedScopes(): readonly string[] {
  return ALLOWED_SCOPES;
}

export async function getSupportSessionAuditLog(sessionId: string) {
  const prisma = getPrismaClient();
  return prisma.adminSupportAuditEntry.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
  });
}

// ─── Helpers ──────────────────────────────────────────────────────

function assertSupportAdmin(user: AppsoluxUser) {
  if (!isInternalAdmin(user)) {
    throw new SupportSessionError("Acceso de administrador requerido.", 403);
  }
}

export class SupportSessionError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SupportSessionError";
    this.status = status;
  }
}
