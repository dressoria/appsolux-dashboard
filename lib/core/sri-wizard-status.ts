import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { getSriSignatureReadiness } from "./sri-signature-readiness";

export type SriWizardStepStatus = "pending" | "complete" | "error";

export type SriWizardStatus = {
  step1: SriWizardStepStatus;
  step2: SriWizardStepStatus;
  step3: SriWizardStepStatus;
  allComplete: boolean;
  completedCount: number;
  step1Detail: {
    hasProfile: boolean;
    ruc: string | null;
    legalName: string | null;
  };
  step2Detail: {
    hasSignature: boolean;
    isExpired: boolean;
    expiresSoon: boolean;
    expiresAt: string | null;
    fileName: string | null;
  };
  step3Detail: {
    hasEstablishment: boolean;
    hasIssuePoint: boolean;
    hasSequence: boolean;
    establishmentCode: string | null;
    issuePointCode: string | null;
  };
};

export async function getSriWizardStatus(tenantId: string): Promise<SriWizardStatus> {
  const prisma = getPrismaClient();

  const profile = await prisma.sriTaxpayerProfile.findUnique({
    where: { tenantId },
    select: {
      status: true,
      ruc: true,
      legalName: true,
      dirMatriz: true,
      signatureConfig: {
        select: {
          status: true,
          encryptedCertificateStorageKey: true,
          encryptedCertificatePassword: true,
          encryptionKeyVersion: true,
          expiresAt: true,
          certificateFileName: true,
        },
      },
      establishments: {
        where: { isActive: true },
        take: 1,
        orderBy: { isMain: "desc" },
        select: {
          id: true,
          code: true,
          issuePoints: {
            where: { isActive: true },
            take: 1,
            select: {
              id: true,
              code: true,
            },
          },
        },
      },
    },
  });

  const step1Detail = {
    hasProfile: Boolean(profile && profile.status === "CONFIGURED" && profile.ruc && profile.dirMatriz),
    ruc: profile?.ruc ?? null,
    legalName: profile?.legalName ?? null,
  };

  const sigReadiness = getSriSignatureReadiness(profile?.signatureConfig ?? null);
  const step2Detail = {
    hasSignature: sigReadiness.isReady,
    isExpired: sigReadiness.isExpired,
    expiresSoon: sigReadiness.expiresSoon,
    expiresAt: profile?.signatureConfig?.expiresAt?.toISOString() ?? null,
    fileName: profile?.signatureConfig?.certificateFileName ?? null,
  };

  const establishment = profile?.establishments[0] ?? null;
  const issuePoint = establishment?.issuePoints[0] ?? null;
  const hasSequence = establishment && issuePoint
    ? (await prisma.sriDocumentSequence.count({
        where: {
          tenantId,
          establishmentId: establishment.id,
          issuePointId: issuePoint.id,
          isActive: true,
        },
      })) > 0
    : false;

  const step3Detail = {
    hasEstablishment: Boolean(establishment),
    hasIssuePoint: Boolean(issuePoint),
    hasSequence,
    establishmentCode: establishment?.code ?? null,
    issuePointCode: issuePoint?.code ?? null,
  };

  const step1: SriWizardStepStatus = step1Detail.hasProfile ? "complete" : "pending";
  const step2: SriWizardStepStatus = step2Detail.isExpired ? "error" : step2Detail.hasSignature ? "complete" : "pending";
  const step3: SriWizardStepStatus = step3Detail.hasEstablishment && step3Detail.hasIssuePoint && step3Detail.hasSequence ? "complete" : "pending";

  const completedCount = [step1, step2, step3].filter((s) => s === "complete").length;

  return {
    step1,
    step2,
    step3,
    allComplete: completedCount === 3,
    completedCount,
    step1Detail,
    step2Detail,
    step3Detail,
  };
}
