import Link from "next/link";
import { Bot, CheckCircle2, CircleAlert, Clock, Download, FileSearch, Upload, XCircle } from "lucide-react";

import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { SriCredentialsSection } from "@/components/appsolux/sri-tax/sri-credentials-section";
import { routes } from "@/config/routes";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";

function formatRelative(date: Date | null): string {
  if (!date) return "Nunca";
  const now = Date.now();
  const diff = now - date.getTime();
  if (diff < 60_000) return "Hace menos de un minuto";
  if (diff < 3_600_000) return `Hace ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `Hace ${Math.floor(diff / 3_600_000)} h`;
  return date.toLocaleDateString("es-EC", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

type SyncState = { status: "not_configured" | "active" | "error" | "disabled"; lastSync: string; error: string | null };

export default async function AutomationsPage() {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();

  const [credential, salesSync, purchaseSync] = await Promise.all([
    prisma.purchaseSriCredential.findUnique({ where: { tenantId: tenant.id }, select: { status: true, verifiedAt: true, lastVerificationError: true } }),
    prisma.salesAutoSyncSettings.findUnique({ where: { tenantId: tenant.id }, select: { enabled: true, sriEnabled: true, lastSyncAt: true, lastSuccessAt: true, lastError: true } }),
    prisma.purchaseSriSyncConfig.findUnique({ where: { tenantId: tenant.id }, select: { status: true, lastSyncAt: true, lastSuccessfulSyncAt: true, lastError: true } }),
  ]);

  const credentialStatus: "connected" | "error" | "not_configured" =
    credential?.status === "VERIFIED" ? "connected"
    : credential ? "error"
    : "not_configured";

  const salesState: SyncState = !salesSync
    ? { status: "not_configured", lastSync: "Nunca", error: null }
    : salesSync.enabled && salesSync.sriEnabled
      ? { status: salesSync.lastError ? "error" : "active", lastSync: formatRelative(salesSync.lastSuccessAt ?? salesSync.lastSyncAt), error: salesSync.lastError }
      : { status: "disabled", lastSync: formatRelative(salesSync.lastSuccessAt ?? salesSync.lastSyncAt), error: null };

  const purchaseState: SyncState = !purchaseSync
    ? { status: "not_configured", lastSync: "Nunca", error: null }
    : purchaseSync.status === "ACTIVE"
      ? { status: purchaseSync.lastError ? "error" : "active", lastSync: formatRelative(purchaseSync.lastSuccessfulSyncAt ?? purchaseSync.lastSyncAt), error: purchaseSync.lastError }
      : purchaseSync.status === "DISABLED"
        ? { status: "disabled", lastSync: formatRelative(purchaseSync.lastSuccessfulSyncAt ?? purchaseSync.lastSyncAt), error: null }
        : { status: "not_configured", lastSync: "Nunca", error: null };

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Empresa</p>
          <h1 className="text-2xl font-black tracking-tight text-facturom-primary">
            Automatizaciones
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configura credenciales del portal SRI para habilitar la sincronización automática de ventas y compras.
          </p>
        </div>

        {/* Connection status */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Estado de conexión</h2>
          <div className="mt-3 flex items-center gap-3">
            {credentialStatus === "connected" ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-sm font-medium text-emerald-700">Conectado al portal SRI</p>
                  <p className="text-xs text-slate-500">Credenciales verificadas{credential?.verifiedAt ? ` el ${new Date(credential.verifiedAt).toLocaleDateString("es-EC")}` : ""}</p>
                </div>
              </>
            ) : credentialStatus === "error" ? (
              <>
                <XCircle className="h-5 w-5 text-red-600" />
                <div>
                  <p className="text-sm font-medium text-red-700">Error de conexión</p>
                  <p className="text-xs text-slate-500">{credential?.lastVerificationError ?? "Las credenciales no pudieron ser verificadas."}</p>
                </div>
              </>
            ) : (
              <>
                <CircleAlert className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-sm font-medium text-amber-700">Sin configurar</p>
                  <p className="text-xs text-slate-500">Ingresa tus credenciales del portal SRI para habilitar las automatizaciones.</p>
                </div>
              </>
            )}
          </div>
        </div>

        <SriCredentialsSection />

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">Automatizaciones disponibles</h2>
          <p className="mt-1 text-sm text-slate-500">
            Con credenciales válidas del SRI, Facturom puede sincronizar documentos de forma automática.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <AutomationCard
              icon={Upload}
              title="Sincronización de ventas"
              description="Importa automáticamente las ventas reportadas al SRI."
              href={routes.facturacionSalesSyncHistory}
              syncState={salesState}
            />
            <AutomationCard
              icon={Download}
              title="Descarga de compras"
              description="Descarga automáticamente los comprobantes de compra recibidos."
              href={routes.facturacionPurchasesAutoDownload}
              syncState={purchaseState}
            />
            <AutomationCard
              icon={FileSearch}
              title="Validaciones tributarias"
              description="Cruza la información de ventas y compras para detectar diferencias."
              href={routes.facturacionSriValidations}
            />
            <AutomationCard
              icon={Bot}
              title="Facturación inteligente"
              description="Genera comprobantes con asistencia de inteligencia artificial."
              href={routes.facturacionAi}
            />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

function AutomationCard({
  icon: Icon,
  title,
  description,
  href,
  syncState,
}: {
  icon: typeof Bot;
  title: string;
  description: string;
  href: string;
  syncState?: SyncState;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 transition-colors hover:border-facturom-primary/30 hover:bg-facturom-primary-soft/30"
    >
      <div className="flex gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-facturom-primary-soft text-facturom-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-bold text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      {syncState && (
        <div className="flex items-center gap-4 border-t border-slate-100 pt-3 text-[11px]">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${
            syncState.status === "active" ? "bg-emerald-50 text-emerald-700"
            : syncState.status === "error" ? "bg-red-50 text-red-700"
            : syncState.status === "disabled" ? "bg-slate-100 text-slate-500"
            : "bg-amber-50 text-amber-700"
          }`}>
            {syncState.status === "active" ? "Activa" : syncState.status === "error" ? "Error" : syncState.status === "disabled" ? "Desactivada" : "Sin configurar"}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Clock className="h-3 w-3" /> {syncState.lastSync}
          </span>
        </div>
      )}
      {syncState?.error && (
        <p className="text-[11px] text-red-600 line-clamp-1">{syncState.error}</p>
      )}
    </Link>
  );
}
