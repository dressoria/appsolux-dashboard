"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FileKey2,
  Loader2,
  MapPinned,
  PartyPopper,
  ReceiptText,
  Search,
  TriangleAlert,
} from "lucide-react";

import { SriCompanyForm, type SriCompanyFormProfile, type SriCompanyPrefill } from "@/components/appsolux/sri/sri-company-form";
import { SriEmissionSetupForm } from "@/components/appsolux/sri/sri-emission-setup-form";
import { SriSignatureUploadForm } from "@/components/appsolux/sri/sri-signature-upload-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import { cn } from "@/lib/utils";
import type { SriWizardStatus } from "@/lib/core/sri-wizard-status";

type SigConfigSummary = {
  status: string;
  fileName: string | null;
  uploadedAt: string | null;
  expiresAt: string | null;
  isExpired: boolean;
  issuerName: string | null;
  subjectName: string | null;
  serialNumber: string | null;
  hasEncryptedCertificate: boolean;
  hasEncryptedPassword: boolean;
};

type EmissionDefaults = {
  establishmentCode: string;
  establishmentName: string;
  address: string;
  issuePointCode: string;
  nextNumber: number;
  hasLocalHistory: boolean;
};

type Props = {
  wizardStatus: SriWizardStatus;
  profileReady: boolean;
  signatureReady: boolean;
  signatureExpired: boolean;
  signatureExpiresSoon: boolean;
  emissionReady: boolean;
  initialProfile: SriCompanyFormProfile | null;
  companyPrefill: SriCompanyPrefill;
  sigConfig: SigConfigSummary | null;
  emissionDefaults: EmissionDefaults;
  ruc: string | null;
  legalName: string | null;
};

type WizardStep = 1 | 2 | 3;

const stepMeta = [
  { number: 1 as const, title: "Datos fiscales", description: "Confirma la información con la que emitirás tus comprobantes.", icon: ReceiptText },
  { number: 2 as const, title: "Firma electrónica", description: "Sube tu certificado y la contraseña para firmar tus facturas.", icon: FileKey2 },
  { number: 3 as const, title: "Establecimientos", description: "Define desde dónde facturas y el número de inicio.", icon: MapPinned },
] as const;

export function SriWizardShell({
  wizardStatus,
  profileReady,
  signatureReady,
  signatureExpired,
  signatureExpiresSoon,
  emissionReady,
  initialProfile,
  companyPrefill,
  sigConfig,
  emissionDefaults,
  ruc,
  legalName,
}: Props) {
  const router = useRouter();
  const firstIncomplete = wizardStatus.step1 !== "complete" ? 1 : wizardStatus.step2 !== "complete" ? 2 : wizardStatus.step3 !== "complete" ? 3 : 1;
  const [activeStep, setActiveStep] = useState<WizardStep>(wizardStatus.allComplete ? 1 : firstIncomplete);
  const allComplete = profileReady && signatureReady && !signatureExpired && emissionReady;

  const stepStatuses = [
    { ready: profileReady, error: false },
    { ready: signatureReady && !signatureExpired, error: signatureExpired },
    { ready: emissionReady, error: false },
  ];

  const goNext = useCallback(() => {
    if (activeStep < 3) setActiveStep((activeStep + 1) as WizardStep);
  }, [activeStep]);

  if (allComplete) {
    return <CompletionScreen ruc={ruc} legalName={legalName} />;
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col bg-facturom-bg">
      {/* Header */}
      <div className="border-b border-facturom-primary/10 bg-white px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center gap-3">
            <Link href={routes.facturacion} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-xl font-black tracking-tight text-facturom-primary">Configurar facturación electrónica</h1>
              <p className="mt-0.5 text-sm text-slate-500">Completa estos 3 pasos para emitir comprobantes.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Step indicators */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-4xl gap-2">
          {stepMeta.map((step, i) => {
            const { ready, error } = stepStatuses[i];
            const isCurrent = activeStep === step.number;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => setActiveStep(step.number)}
                className={cn(
                  "flex flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors",
                  isCurrent
                    ? "bg-facturom-primary text-white shadow-sm"
                    : ready
                      ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : error
                        ? "bg-red-50 text-red-700 hover:bg-red-100"
                        : "bg-slate-50 text-slate-500 hover:bg-slate-100",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black",
                    isCurrent
                      ? "bg-white/20 text-white"
                      : ready
                        ? "bg-emerald-600 text-white"
                        : error
                          ? "bg-red-600 text-white"
                          : "bg-slate-200 text-slate-600",
                  )}
                >
                  {ready ? <Check className="h-3.5 w-3.5" /> : step.number}
                </span>
                <span className="hidden sm:inline">{step.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step content */}
      <div className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto max-w-2xl animate-in fade-in slide-in-from-right-2 duration-300" key={activeStep}>
          <div className="mb-6">
            <h2 className="text-lg font-black text-slate-900">
              Paso {activeStep}: {stepMeta[activeStep - 1].title}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{stepMeta[activeStep - 1].description}</p>
          </div>

          {activeStep === 1 && (
            <div className="space-y-6">
              <RucLookupSection
                initialRuc={initialProfile?.ruc ?? companyPrefill.ruc}
              />
              <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <SriCompanyForm initialProfile={initialProfile} prefill={companyPrefill} />
              </div>
              {profileReady && (
                <div className="flex justify-end">
                  <Button onClick={goNext} className="rounded-xl bg-facturom-primary text-white hover:bg-facturom-primary/90">
                    Siguiente: Firma electrónica <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeStep === 2 && (
            <div className="space-y-6">
              {signatureExpired && (
                <div className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  El certificado está vencido. Carga uno vigente para poder emitir.
                </div>
              )}

              {sigConfig && (
                <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Estado actual</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">Archivo</p>
                      <p className="text-sm font-mono text-slate-900">{sigConfig.fileName ?? "—"}</p>
                    </div>
                    {sigConfig.subjectName && (
                      <div>
                        <p className="text-xs text-slate-500">Titular</p>
                        <p className="text-sm text-slate-900">{sigConfig.subjectName}</p>
                      </div>
                    )}
                    {sigConfig.expiresAt && (
                      <div>
                        <p className="text-xs text-slate-500">Vence</p>
                        <p className={cn("text-sm font-semibold", signatureExpired ? "text-red-700" : signatureExpiresSoon ? "text-amber-700" : "text-emerald-700")}>
                          {new Date(sigConfig.expiresAt).toLocaleDateString("es-EC")}
                          {signatureExpired && " — VENCIDO"}
                          {signatureExpiresSoon && !signatureExpired && " — Vence pronto"}
                        </p>
                      </div>
                    )}
                    {sigConfig.issuerName && (
                      <div>
                        <p className="text-xs text-slate-500">Emisor</p>
                        <p className="text-sm text-slate-900">{sigConfig.issuerName}</p>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
                    {[
                      { label: "Certificado cifrado", ok: sigConfig.hasEncryptedCertificate },
                      { label: "Contraseña cifrada", ok: sigConfig.hasEncryptedPassword },
                      { label: "Firma lista", ok: signatureReady && !signatureExpired },
                    ].map(({ label, ok }) => (
                      <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                        <p className="font-medium text-slate-700">{label}</p>
                        <p className={ok ? "text-emerald-700" : "text-amber-700"}>{ok ? "Disponible" : "Pendiente"}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h3 className="mb-4 text-sm font-bold text-slate-900">
                  {sigConfig ? "Reemplazar certificado" : "Cargar certificado"}
                </h3>
                <SriSignatureUploadForm />
              </div>

              <p className="text-xs text-slate-500 px-1">
                La firma se procesa de forma segura mediante worker. El certificado no se expone al navegador.
              </p>

              {signatureReady && !signatureExpired && (
                <div className="flex justify-between">
                  <Button variant="outline" onClick={() => setActiveStep(1)} className="rounded-xl">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Anterior
                  </Button>
                  <Button onClick={goNext} className="rounded-xl bg-facturom-primary text-white hover:bg-facturom-primary/90">
                    Siguiente: Establecimientos <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeStep === 3 && (
            <div className="space-y-6">
              {!profileReady && (
                <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                  Completa primero tus datos fiscales (Paso 1) para configurar la emisión.
                </div>
              )}
              {profileReady && (
                <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <SriEmissionSetupForm defaults={emissionDefaults} />
                </div>
              )}

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setActiveStep(2)} className="rounded-xl">
                  <ArrowLeft className="mr-2 h-4 w-4" /> Anterior
                </Button>
                {emissionReady && (
                  <Button onClick={() => router.refresh()} className="rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
                    <Check className="mr-2 h-4 w-4" /> Verificar configuración
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Advanced config link */}
          <AdvancedSection />
        </div>
      </div>
    </div>
  );
}

function RucLookupSection({ initialRuc }: { initialRuc: string }) {
  const [ruc, setRuc] = useState(initialRuc);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, string | boolean | null> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleLookup() {
    if (!ruc || ruc.length < 10) {
      setError("Ingresa un RUC o cédula válida.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`/api/sri/taxpayer-lookup?identification=${encodeURIComponent(ruc)}`);
      const data = await response.json();
      if (!response.ok || !data.found) {
        setError(data.message ?? "No se encontró el contribuyente.");
        return;
      }
      setResult(data);
    } catch {
      setError("Error de red al consultar el RUC.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h3 className="text-sm font-bold text-slate-900">Consultar RUC en el SRI</h3>
      <p className="mt-1 text-xs text-slate-500">Busca tu RUC para precargar datos fiscales automáticamente.</p>
      <div className="mt-3 flex gap-2">
        <Input
          value={ruc}
          onChange={(e) => setRuc(e.target.value.replace(/\D/g, "").slice(0, 13))}
          placeholder="1700000000001"
          inputMode="numeric"
          maxLength={13}
          className="h-11 rounded-xl"
        />
        <Button
          type="button"
          onClick={handleLookup}
          disabled={loading}
          variant="outline"
          className="shrink-0 rounded-xl"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
          {loading ? "Buscando…" : "Buscar"}
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {result && (
        <div className="mt-3 rounded-xl bg-facturom-bg p-3">
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            {result.legalName && <div><span className="text-slate-500">Razón social:</span> <span className="font-medium text-slate-900">{String(result.legalName)}</span></div>}
            {result.tradeName && <div><span className="text-slate-500">Nombre comercial:</span> <span className="font-medium text-slate-900">{String(result.tradeName)}</span></div>}
            {result.address && <div className="sm:col-span-2"><span className="text-slate-500">Dirección:</span> <span className="font-medium text-slate-900">{String(result.address)}</span></div>}
            {result.taxRegime && <div><span className="text-slate-500">Régimen:</span> <span className="font-medium text-slate-900">{String(result.taxRegime)}</span></div>}
            {result.taxpayerStatus && <div><span className="text-slate-500">Estado:</span> <span className="font-medium text-slate-900">{String(result.taxpayerStatus)}</span></div>}
            {typeof result.accountingRequired === "boolean" && <div><span className="text-slate-500">Contabilidad:</span> <span className="font-medium text-slate-900">{result.accountingRequired ? "Obligado" : "No obligado"}</span></div>}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">Estos datos son informativos. Confirma o edita en el formulario de abajo.</p>
        </div>
      )}
    </div>
  );
}

function CompletionScreen({ ruc, legalName }: { ruc: string | null; legalName: string | null }) {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center bg-facturom-bg px-4 py-12">
      <div className="mx-auto max-w-lg text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-600">
          <PartyPopper className="h-10 w-10" />
        </span>
        <h1 className="mt-6 text-2xl font-black text-slate-900">
          ¡Felicidades! Has completado la configuración de tu SRI
        </h1>
        <p className="mt-2 text-slate-600">
          {legalName && ruc
            ? `${legalName} (${ruc}) está lista para emitir comprobantes electrónicos.`
            : "Tu empresa está lista para emitir comprobantes electrónicos."}
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button asChild className="rounded-xl bg-facturom-primary text-white hover:bg-facturom-primary/90">
            <Link href={routes.facturacionPos}>
              <ArrowRight className="mr-2 h-4 w-4" /> Emitir mi primera factura
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={routes.facturacion}>Ir al inicio</Link>
          </Button>
        </div>
        <div className="mt-6 flex justify-center gap-6 text-xs text-slate-500">
          <Link href={routes.facturacionSriCompany} className="hover:text-facturom-primary">Editar datos fiscales</Link>
          <Link href={routes.facturacionSriSignature} className="hover:text-facturom-primary">Revisar firma</Link>
          <Link href={routes.facturacionSriEstablishments} className="hover:text-facturom-primary">Establecimientos</Link>
        </div>
      </div>
    </div>
  );
}

function AdvancedSection() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-8 rounded-2xl border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-slate-700">
        Configuración avanzada <ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-3 border-t border-slate-100 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Empresa fiscal", routes.facturacionSriCompany],
            ["Firma y detalles técnicos", routes.facturacionSriSignature],
            ["Establecimientos", routes.facturacionSriEstablishments],
            ["Puntos de emisión", routes.facturacionSriIssuePoints],
            ["Secuenciales", routes.facturacionSriSequences],
          ].map(([label, href]) => (
            <Link key={href} href={href} className="rounded-xl bg-slate-50 px-4 py-3 font-medium text-slate-600 hover:bg-facturom-primary-soft hover:text-facturom-primary">
              {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
