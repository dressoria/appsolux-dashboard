"use client";

import { useSyncExternalStore, useCallback } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Check, FileKey2, MapPinned, ReceiptText, X } from "lucide-react";
import { routes } from "@/config/routes";
import type { SriWizardStatus } from "@/lib/core/sri-wizard-status";

type Props = {
  wizardStatus: SriWizardStatus;
};

const DISMISS_KEY = "sri-setup-notification-dismissed";

const stepIcons = [ReceiptText, FileKey2, MapPinned] as const;
const stepLabels = ["Datos fiscales", "Firma electrónica", "Establecimientos"] as const;

function getSnapshot() {
  return sessionStorage.getItem(DISMISS_KEY) === "1";
}

function getServerSnapshot() {
  return true;
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

export function SriSetupNotification({ wizardStatus }: Props) {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const handleDismiss = useCallback(() => {
    sessionStorage.setItem(DISMISS_KEY, "1");
    window.dispatchEvent(new StorageEvent("storage"));
  }, []);

  if (wizardStatus.allComplete || dismissed) return null;

  const steps = [wizardStatus.step1, wizardStatus.step2, wizardStatus.step3];
  const hasError = wizardStatus.step2 === "error";

  return (
    <div className="fixed bottom-5 right-5 z-50 w-[380px] max-w-[calc(100vw-2.5rem)] animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div className="rounded-2xl border border-facturom-primary/15 bg-white p-4 shadow-lg ring-1 ring-black/5">
        {/* Header with dismiss */}
        <div className="flex items-start gap-3">
          {hasError ? (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </span>
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-facturom-primary-soft text-facturom-primary">
              <ReceiptText className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">
              {hasError
                ? "Tu firma electrónica necesita atención"
                : wizardStatus.completedCount === 0
                  ? "Configura la facturación electrónica"
                  : `Configuración SRI: ${wizardStatus.completedCount} de 3 pasos completados`}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {hasError
                ? "El certificado está vencido. Renuévalo para seguir emitiendo."
                : "Completa el asistente para emitir facturas y más."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            aria-label="Cerrar notificación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step indicators */}
        <div className="mt-3 flex gap-1.5">
          {steps.map((status, i) => {
            const Icon = stepIcons[i];
            const isComplete = status === "complete";
            const isError = status === "error";
            return (
              <div
                key={stepLabels[i]}
                className={`flex flex-1 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium ${
                  isComplete
                    ? "bg-emerald-50 text-emerald-700"
                    : isError
                      ? "bg-red-50 text-red-700"
                      : "bg-slate-50 text-slate-500"
                }`}
              >
                {isComplete ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Icon className="h-3 w-3" />
                )}
                <span className="truncate">{stepLabels[i]}</span>
              </div>
            );
          })}
        </div>

        {/* CTA */}
        <Link
          href={routes.facturacionSriWizard}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-facturom-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-facturom-primary/90"
        >
          {wizardStatus.completedCount > 0 ? "Continuar configuración" : "Configurar ahora"}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
