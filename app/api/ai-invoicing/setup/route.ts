import { NextRequest, NextResponse } from "next/server";

import { getPrismaClient } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { resolveEffectiveTenantAccessForTenant } from "@/lib/core/tenant-features";

type ChecklistItem = {
  key: string;
  label: string;
  ready: boolean;
  detail?: string;
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const tenant = await getCurrentTenant(user);
  const prisma = getPrismaClient();

  const access = await resolveEffectiveTenantAccessForTenant({ tenantId: tenant.id });
  if (!access.features.ai_invoicing) {
    return NextResponse.json({ error: "Facturación con IA no disponible." }, { status: 403 });
  }

  const profile = await prisma.sriTaxpayerProfile.findUnique({
    where: { tenantId: tenant.id },
    select: {
      ruc: true,
      legalName: true,
      status: true,
      taxRegimeCode: true,
      contribuyenteRimpe: true,
      signatureConfig: {
        select: {
          status: true,
          encryptedCertificateStorageKey: true,
          expiresAt: true,
        },
      },
    },
  });

  const establishments = await prisma.sriEstablishment.findMany({
    where: { tenantId: tenant.id, isActive: true },
    select: { id: true, code: true },
  });

  const issuePoints = await prisma.sriIssuePoint.findMany({
    where: { tenantId: tenant.id, isActive: true },
    select: { id: true, code: true, establishmentId: true },
  });

  const sequences = await prisma.sriDocumentSequence.findMany({
    where: { tenantId: tenant.id, documentType: "INVOICE", isActive: true },
    select: { id: true, establishmentId: true, issuePointId: true },
  });

  const treasuryAccounts = await prisma.treasuryAccount.findMany({
    where: { tenantId: tenant.id, active: true },
    select: { id: true, name: true, type: true },
  });

  const hasProfile = !!profile && profile.status === "CONFIGURED";
  const hasTaxRegime = !!profile?.taxRegimeCode;
  const hasEstablishment = establishments.length > 0;
  const hasIssuePoint = issuePoints.length > 0;
  const hasSequence = sequences.length > 0;
  const hasSignature = !!profile?.signatureConfig?.encryptedCertificateStorageKey;
  const signatureExpired = profile?.signatureConfig?.expiresAt
    ? profile.signatureConfig.expiresAt < new Date()
    : false;
  const hasTreasury = treasuryAccounts.length > 0;

  const checklist: ChecklistItem[] = [
    {
      key: "sri_profile",
      label: "Perfil tributario SRI",
      ready: hasProfile,
      detail: hasProfile ? `${profile.ruc} — ${profile.legalName}` : "Configura tu RUC y razón social",
    },
    {
      key: "tax_regime",
      label: "Régimen tributario",
      ready: hasTaxRegime,
      detail: hasTaxRegime ? (profile.contribuyenteRimpe ?? profile.taxRegimeCode ?? undefined) : "Selecciona tu régimen tributario",
    },
    {
      key: "establishment",
      label: "Establecimiento",
      ready: hasEstablishment,
      detail: hasEstablishment ? `${establishments.length} activo(s)` : "Se creará automáticamente (001)",
    },
    {
      key: "issue_point",
      label: "Punto de emisión",
      ready: hasIssuePoint,
      detail: hasIssuePoint ? `${issuePoints.length} activo(s)` : "Se creará automáticamente (001)",
    },
    {
      key: "sequence",
      label: "Secuencia de factura",
      ready: hasSequence,
      detail: hasSequence ? `${sequences.length} activa(s)` : "Se creará automáticamente",
    },
    {
      key: "signature",
      label: "Firma electrónica (.p12)",
      ready: hasSignature && !signatureExpired,
      detail: signatureExpired
        ? "Certificado vencido"
        : hasSignature
          ? "Configurada"
          : "Sube tu certificado .p12",
    },
    {
      key: "treasury",
      label: "Cuenta de cobro",
      ready: hasTreasury,
      detail: hasTreasury ? `${treasuryAccounts.length} cuenta(s)` : "Opcional — se puede facturar sin cuenta",
    },
  ];

  const allReady = checklist.filter((c) => c.key !== "treasury").every((c) => c.ready);

  return NextResponse.json({
    ok: true,
    allReady,
    checklist,
    taxRegimeCode: profile?.taxRegimeCode ?? null,
    contribuyenteRimpe: profile?.contribuyenteRimpe ?? null,
    hasProfile: !!profile,
  });
}

const VALID_TAX_REGIMES: Record<string, { code: string; label: string }> = {
  REGIMEN_GENERAL: { code: "REGIMEN_GENERAL", label: "CONTRIBUYENTE RÉGIMEN GENERAL" },
  RIMPE_EMPRENDEDOR: { code: "RIMPE_EMPRENDEDOR", label: "CONTRIBUYENTE RÉGIMEN RIMPE" },
  RIMPE_NEGOCIO_POPULAR: { code: "RIMPE_NEGOCIO_POPULAR", label: "CONTRIBUYENTE NEGOCIO POPULAR - RÉGIMEN RIMPE" },
};

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });

  const tenant = await getCurrentTenant(user);
  const prisma = getPrismaClient();

  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "set_tax_regime") {
    const regimeCode = typeof body.taxRegimeCode === "string" ? body.taxRegimeCode : "";
    const regime = VALID_TAX_REGIMES[regimeCode];
    if (!regime) {
      return NextResponse.json({ ok: false, error: "Régimen tributario no válido." }, { status: 400 });
    }

    const profile = await prisma.sriTaxpayerProfile.findUnique({ where: { tenantId: tenant.id } });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Configura primero el perfil tributario SRI." }, { status: 422 });
    }

    await prisma.sriTaxpayerProfile.update({
      where: { tenantId: tenant.id },
      data: {
        taxRegimeCode: regime.code,
        contribuyenteRimpe: regime.label,
        taxRegimeSource: "MANUAL_CONFIRMED",
        taxRegimeSourceUpdatedAt: new Date(),
        taxRegimeQueriedAt: new Date(),
      },
    });

    return NextResponse.json({ ok: true, taxRegimeCode: regime.code, contribuyenteRimpe: regime.label });
  }

  if (action === "auto_setup_sri") {
    const profile = await prisma.sriTaxpayerProfile.findUnique({ where: { tenantId: tenant.id } });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Configura primero el perfil tributario SRI." }, { status: 422 });
    }

    const created: string[] = [];

    let establishment = await prisma.sriEstablishment.findFirst({
      where: { tenantId: tenant.id, isActive: true },
    });
    if (!establishment) {
      establishment = await prisma.sriEstablishment.create({
        data: {
          tenantId: tenant.id,
          profileId: profile.id,
          code: "001",
          name: "Establecimiento principal",
          address: "Dirección principal",
          isActive: true,
        },
      });
      created.push("Establecimiento 001");
    }

    let issuePoint = await prisma.sriIssuePoint.findFirst({
      where: { tenantId: tenant.id, establishmentId: establishment.id, isActive: true },
    });
    if (!issuePoint) {
      issuePoint = await prisma.sriIssuePoint.create({
        data: {
          tenantId: tenant.id,
          establishmentId: establishment.id,
          code: "001",
          name: "Punto de emisión principal",
          isActive: true,
        },
      });
      created.push("Punto de emisión 001");
    }

    const existingSequence = await prisma.sriDocumentSequence.findFirst({
      where: {
        tenantId: tenant.id,
        establishmentId: establishment.id,
        issuePointId: issuePoint.id,
        documentType: "INVOICE",
        isActive: true,
      },
    });
    if (!existingSequence) {
      await prisma.sriDocumentSequence.create({
        data: {
          tenantId: tenant.id,
          establishmentId: establishment.id,
          issuePointId: issuePoint.id,
          documentType: "INVOICE",
          startNumber: 1,
          currentNumber: 1,
          isActive: true,
        },
      });
      created.push("Secuencia de factura");
    }

    return NextResponse.json({
      ok: true,
      created,
      message: created.length > 0
        ? `Configuración creada: ${created.join(", ")}.`
        : "La configuración SRI ya estaba completa.",
    });
  }

  return NextResponse.json({ ok: false, error: "Acción no reconocida." }, { status: 400 });
}
