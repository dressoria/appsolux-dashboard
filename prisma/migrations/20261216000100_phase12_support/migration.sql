-- CreateEnum
CREATE TYPE "AdminSupportSessionStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');

-- CreateTable
CREATE TABLE "AdminSupportSession" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "adminEmail" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "authorizationRef" TEXT,
    "scope" TEXT[],
    "status" "AdminSupportSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminSupportSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminSupportAuditEntry" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "adminEmail" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "details" JSONB,
    "result" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminSupportAuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminSupportSession_adminUserId_idx" ON "AdminSupportSession"("adminUserId");

-- CreateIndex
CREATE INDEX "AdminSupportSession_tenantId_idx" ON "AdminSupportSession"("tenantId");

-- CreateIndex
CREATE INDEX "AdminSupportSession_status_expiresAt_idx" ON "AdminSupportSession"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AdminSupportSession_id_tenantId_key" ON "AdminSupportSession"("id", "tenantId");

-- CreateIndex
CREATE INDEX "AdminSupportAuditEntry_sessionId_idx" ON "AdminSupportAuditEntry"("sessionId");

-- CreateIndex
CREATE INDEX "AdminSupportAuditEntry_tenantId_idx" ON "AdminSupportAuditEntry"("tenantId");

-- CreateIndex
CREATE INDEX "AdminSupportAuditEntry_adminEmail_idx" ON "AdminSupportAuditEntry"("adminEmail");

-- AddForeignKey
ALTER TABLE "AdminSupportSession" ADD CONSTRAINT "AdminSupportSession_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminSupportSession" ADD CONSTRAINT "AdminSupportSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminSupportAuditEntry" ADD CONSTRAINT "AdminSupportAuditEntry_sessionId_tenantId_fkey" FOREIGN KEY ("sessionId", "tenantId") REFERENCES "AdminSupportSession"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminSupportAuditEntry" ADD CONSTRAINT "AdminSupportAuditEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE UNIQUE INDEX "AdminSupportSession_one_active_admin" ON "AdminSupportSession"("adminUserId") WHERE status = 'ACTIVE';
ALTER TABLE "AdminSupportSession" ADD CONSTRAINT "AdminSupportSession_documented_authorization" CHECK ("authorizationRef" IS NOT NULL AND length(trim("authorizationRef")) >= 5 AND length(trim(reason)) >= 10);
