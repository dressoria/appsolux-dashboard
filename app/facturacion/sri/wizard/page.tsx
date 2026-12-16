import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { SriWizardShell } from "@/components/appsolux/sri/sri-wizard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getSriProfile, getSriSignatureConfig, listSriEstablishments, listSriIssuePoints, listSriSequences } from "@/lib/core/sri";
import { getSriSignatureReadiness } from "@/lib/core/sri-signature-readiness";
import { getSriWizardStatus } from "@/lib/core/sri-wizard-status";
import { getPrismaClient } from "@/lib/db/prisma";
import type { SriActionCenterProps } from "@/components/appsolux/sri/sri-action-center";

export default async function SriWizardPage() {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();

  const [wizardStatus, profile, sigConfigRaw, establishments, issuePoints, sequences, tenantProfile] = await Promise.all([
    getSriWizardStatus(tenant.id),
    getSriProfile(tenant.id),
    getSriSignatureConfig(tenant.id),
    listSriEstablishments(tenant.id),
    listSriIssuePoints(tenant.id),
    listSriSequences(tenant.id),
    prisma.tenant.findUnique({
      where: { id: tenant.id },
      select: { name: true, legalName: true, taxIdentificationType: true, taxIdentificationValue: true, address: true },
    }),
  ]);

  const establishment = establishments.find((item) => item.isMain && item.isActive) ?? establishments.find((item) => item.isActive) ?? null;
  const issuePoint = establishment
    ? issuePoints.find((item) => item.establishmentId === establishment.id && item.isActive) ?? null
    : null;
  const invoiceSequence = establishment && issuePoint
    ? sequences.find((item) => item.establishmentId === establishment.id && item.issuePointId === issuePoint.id && item.documentType === "INVOICE" && item.isActive) ?? null
    : null;
  const localHistory = establishment && issuePoint
    ? await prisma.sriDocument.aggregate({
        where: { tenantId: tenant.id, establishmentId: establishment.id, issuePointId: issuePoint.id, documentType: "INVOICE", sequentialNumber: { not: null } },
        _max: { sequentialNumber: true },
      })
    : { _max: { sequentialNumber: null } };
  const localNextNumber = (localHistory._max.sequentialNumber ?? 0) + 1;
  const nextNumber = Math.max(invoiceSequence?.currentNumber ?? 1, localNextNumber);
  const now = new Date();
  const signatureReadiness = getSriSignatureReadiness(sigConfigRaw, now);

  const sigConfig: SriActionCenterProps["sigConfig"] = sigConfigRaw ? {
    status: sigConfigRaw.status,
    fileName: sigConfigRaw.certificateFileName ?? null,
    uploadedAt: sigConfigRaw.certificateUploadedAt?.toISOString() ?? null,
    expiresAt: sigConfigRaw.expiresAt?.toISOString() ?? null,
    isExpired: signatureReadiness.isExpired,
    issuerName: sigConfigRaw.issuerName ?? null,
    subjectName: sigConfigRaw.subjectName ?? null,
    serialNumber: sigConfigRaw.serialNumber ?? null,
    hasEncryptedCertificate: Boolean(sigConfigRaw.encryptedCertificateStorageKey),
    hasEncryptedPassword: Boolean(sigConfigRaw.encryptedCertificatePassword),
  } : null;

  const initialProfile = profile ? {
    legalName: profile.legalName,
    tradeName: profile.tradeName,
    ruc: profile.ruc,
    dirMatriz: profile.dirMatriz,
    accountingRequired: profile.accountingRequired,
    specialTaxpayerNumber: profile.specialTaxpayerNumber,
    withholdingAgentResolution: profile.withholdingAgentResolution,
  } : null;

  const tenantTaxType = tenantProfile?.taxIdentificationType === "cedula" ? "cedula" as const : "ruc" as const;
  const companyPrefill = {
    identificationType: tenantTaxType,
    legalName: tenantProfile?.legalName ?? "",
    tradeName: tenantProfile?.name ?? "",
    ruc: tenantTaxType === "ruc" ? tenantProfile?.taxIdentificationValue ?? "" : "",
    address: tenantProfile?.address ?? "",
  };

  return (
    <DashboardShell mainClassName="" contentClassName="">
      <SriWizardShell
        wizardStatus={wizardStatus}
        profileReady={wizardStatus.step1 === "complete"}
        signatureReady={signatureReadiness.isReady}
        signatureExpired={signatureReadiness.isExpired}
        signatureExpiresSoon={signatureReadiness.expiresSoon}
        emissionReady={wizardStatus.step3 === "complete"}
        initialProfile={initialProfile}
        companyPrefill={companyPrefill}
        sigConfig={sigConfig}
        emissionDefaults={{
          establishmentCode: establishment?.code ?? "001",
          establishmentName: establishment?.name ?? "Matriz",
          address: establishment?.address ?? profile?.dirMatriz ?? tenantProfile?.address ?? "",
          issuePointCode: issuePoint?.code ?? "001",
          nextNumber,
          hasLocalHistory: (localHistory._max.sequentialNumber ?? 0) > 0,
        }}
        ruc={profile?.ruc ?? null}
        legalName={profile?.legalName ?? null}
      />
    </DashboardShell>
  );
}
