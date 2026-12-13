"use client";

import { useActionState, useCallback, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, ChevronDown, Loader2, Search, Store, IdCard, Building2 } from "lucide-react";

import { createTenantAction, type OnboardingActionState } from "@/app/onboarding/actions";
import { ContractAcceptance } from "@/components/appsolux/legal/contract-acceptance";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  isValidEcuadorCedula,
  isValidEcuadorRuc,
  normalizeEcuadorIdentification,
  type TaxIdentificationType,
} from "@/lib/onboarding/ecuador-identification";
import { cn } from "@/lib/utils";

const initialState: OnboardingActionState = {};

type Tab = { value: TaxIdentificationType; label: string; icon: typeof Store };
const tabs: Tab[] = [
  { value: "none", label: "Sin identificación", icon: Store },
  { value: "cedula", label: "Cédula", icon: IdCard },
  { value: "ruc", label: "RUC", icon: Building2 },
];

const ecuadorProvinces = [
  "Azuay", "Bolívar", "Cañar", "Carchi", "Chimborazo", "Cotopaxi", "El Oro", "Esmeraldas",
  "Galápagos", "Guayas", "Imbabura", "Loja", "Los Ríos", "Manabí", "Morona Santiago", "Napo",
  "Orellana", "Pastaza", "Pichincha", "Santa Elena", "Santo Domingo de los Tsáchilas", "Sucumbíos",
  "Tungurahua", "Zamora Chinchipe",
];

type LookupResult = {
  found: boolean;
  legalName?: string;
  tradeName?: string;
  address?: string;
  province?: string;
  city?: string;
};

function SubmitButton({ accepted }: { accepted: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || !accepted}
      className={cn(
        "flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white transition-all",
        accepted && !pending
          ? "bg-[var(--facturom-action)] shadow-md shadow-[var(--facturom-action)]/20 hover:bg-[var(--facturom-action-strong)]"
          : "cursor-not-allowed bg-gray-300",
      )}
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Creando tu negocio…
        </>
      ) : (
        <>
          Crear mi negocio
          <ArrowRight className="h-4 w-4" />
        </>
      )}
    </button>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs font-medium text-red-600">{message}</p> : null;
}

export function OnboardingBusinessForm({ defaultEmail }: { defaultEmail: string }) {
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [state, formAction] = useActionState(createTenantAction, initialState);
  const [mode, setMode] = useState<TaxIdentificationType>("none");
  const [identification, setIdentification] = useState("");
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupPending, startLookup] = useTransition();
  const [autofilledLegalName, setAutofilledLegalName] = useState("");
  const [autofilledTradeName, setAutofilledTradeName] = useState("");
  const [autofilledAddress, setAutofilledAddress] = useState("");
  const [autofilledProvince, setAutofilledProvince] = useState("");
  const [autofilledCity, setAutofilledCity] = useState("");

  const localIdentificationError = (() => {
    if (!identification) return undefined;
    if (mode === "ruc" && !isValidEcuadorRuc(identification)) return "El RUC debe tener 13 dígitos válidos.";
    if (mode === "cedula" && identification.length === 10 && !isValidEcuadorCedula(identification)) return "La cédula ingresada no es válida.";
    if (mode === "cedula" && identification.length !== 10) return "La cédula debe tener 10 dígitos.";
    return undefined;
  })();
  const identificationError = localIdentificationError ?? state.fieldErrors?.tax_identification_value;

  const doLookup = useCallback((value: string) => {
    const digits = value.replace(/\D/g, "");
    const isValidForLookup = (mode === "ruc" && isValidEcuadorRuc(digits)) ||
      (mode === "cedula" && isValidEcuadorCedula(digits));
    if (!isValidForLookup) return;

    startLookup(async () => {
      try {
        const res = await fetch(`/api/onboarding/lookup?id=${encodeURIComponent(digits)}`);
        const data = await res.json();
        setLookupResult(data);
        if (data.found) {
          if (data.legalName) setAutofilledLegalName(data.legalName);
          if (data.tradeName) setAutofilledTradeName(data.tradeName);
          if (data.address) setAutofilledAddress(data.address);
          if (data.province) setAutofilledProvince(data.province);
          if (data.city) setAutofilledCity(data.city);
        }
      } catch {
        setLookupResult(null);
      }
    });
  }, [mode]);

  const handleIdentificationChange = (value: string) => {
    const maxLen = mode === "ruc" ? 13 : 10;
    const normalized = normalizeEcuadorIdentification(value).slice(0, maxLen);
    setIdentification(normalized);
    setLookupResult(null);
    setAutofilledLegalName("");
    setAutofilledTradeName("");
    setAutofilledAddress("");
    setAutofilledProvince("");
    setAutofilledCity("");
    if ((mode === "ruc" && normalized.length === 13) || (mode === "cedula" && normalized.length === 10)) {
      doLookup(normalized);
    }
  };

  const handleTabChange = (tab: TaxIdentificationType) => {
    setMode(tab);
    setIdentification("");
    setLookupResult(null);
    setAutofilledLegalName("");
    setAutofilledTradeName("");
    setAutofilledAddress("");
    setAutofilledProvince("");
    setAutofilledCity("");
  };

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="tax_identification_type" value={mode} />

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl bg-gray-100 p-1" role="tablist">
        {tabs.map((tab) => {
          const active = mode === tab.value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.value)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition-all sm:text-sm",
                active
                  ? "bg-white text-[var(--facturom-action)] shadow-sm"
                  : "text-gray-500 hover:text-gray-700",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.value === "none" ? "Rápido" : tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mode: none — quick registration */}
      {mode === "none" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trade_name">Nombre comercial *</Label>
            <Input
              id="trade_name"
              name="trade_name"
              placeholder="Ej. Mi Tienda"
              required
              autoFocus
              aria-invalid={Boolean(state.fieldErrors?.trade_name)}
              className="h-11 rounded-xl bg-white"
            />
            <FieldError message={state.fieldErrors?.trade_name} />
          </div>
          <p className="text-xs text-gray-500">
            Solo necesitas el nombre de tu negocio. Podrás completar los demás datos después.
          </p>
        </div>
      )}

      {/* Mode: cedula */}
      {mode === "cedula" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="tax_identification_value">Cédula *</Label>
            <div className="relative">
              <Input
                id="tax_identification_value"
                name="tax_identification_value"
                inputMode="numeric"
                autoComplete="off"
                value={identification}
                onChange={(e) => handleIdentificationChange(e.target.value)}
                placeholder="1712345678"
                required
                autoFocus
                aria-invalid={Boolean(identificationError)}
                className="h-11 rounded-xl bg-white pr-10"
              />
              {lookupPending && <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-gray-400" />}
              {!lookupPending && identification.length === 10 && !localIdentificationError && (
                <Search className="absolute right-3 top-3 h-4 w-4 text-gray-300" />
              )}
            </div>
            <FieldError message={identificationError} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="legal_name">Nombre completo *</Label>
            <Input
              id="legal_name"
              name="legal_name"
              placeholder="Tu nombre completo"
              required
              defaultValue={autofilledLegalName}
              key={`legal-${autofilledLegalName}`}
              aria-invalid={Boolean(state.fieldErrors?.legal_name)}
              className="h-11 rounded-xl bg-white"
            />
            <FieldError message={state.fieldErrors?.legal_name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trade_name">Nombre comercial</Label>
            <Input
              id="trade_name"
              name="trade_name"
              placeholder="Ej. Mi Tienda (opcional)"
              defaultValue={autofilledTradeName}
              key={`trade-${autofilledTradeName}`}
              className="h-11 rounded-xl bg-white"
            />
          </div>
          {lookupResult?.found === false && identification.length === 10 && !localIdentificationError && (
            <p className="text-xs text-amber-600">No se encontró información. Puedes completar los datos manualmente.</p>
          )}
        </div>
      )}

      {/* Mode: ruc */}
      {mode === "ruc" && (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="tax_identification_value">RUC *</Label>
            <div className="relative">
              <Input
                id="tax_identification_value"
                name="tax_identification_value"
                inputMode="numeric"
                autoComplete="off"
                value={identification}
                onChange={(e) => handleIdentificationChange(e.target.value)}
                placeholder="1790012345001"
                required
                autoFocus
                aria-invalid={Boolean(identificationError)}
                className="h-11 rounded-xl bg-white pr-10"
              />
              {lookupPending && <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-gray-400" />}
              {!lookupPending && identification.length === 13 && !localIdentificationError && (
                <Search className="absolute right-3 top-3 h-4 w-4 text-gray-300" />
              )}
            </div>
            <FieldError message={identificationError} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="legal_name">Razón social *</Label>
            <Input
              id="legal_name"
              name="legal_name"
              placeholder="Nombre legal de la empresa"
              required
              defaultValue={autofilledLegalName}
              key={`legal-${autofilledLegalName}`}
              aria-invalid={Boolean(state.fieldErrors?.legal_name)}
              className="h-11 rounded-xl bg-white"
            />
            <FieldError message={state.fieldErrors?.legal_name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trade_name">Nombre comercial</Label>
            <Input
              id="trade_name"
              name="trade_name"
              placeholder="Ej. Mi Tienda (opcional)"
              defaultValue={autofilledTradeName}
              key={`trade-${autofilledTradeName}`}
              className="h-11 rounded-xl bg-white"
            />
          </div>
          {lookupResult?.found === false && identification.length === 13 && !localIdentificationError && (
            <p className="text-xs text-amber-600">No se encontró información en el SRI. Puedes completar los datos manualmente.</p>
          )}
        </div>
      )}

      {/* Collapsible optional info */}
      <div className="rounded-xl border border-gray-100 bg-gray-50/50">
        <button
          type="button"
          onClick={() => setOptionalOpen(!optionalOpen)}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-gray-600 transition-colors hover:text-gray-800"
        >
          Añadir información opcional
          <ChevronDown className={cn("h-4 w-4 transition-transform", optionalOpen && "rotate-180")} />
        </button>

        {optionalOpen && (
          <div className="space-y-4 border-t border-gray-100 px-4 pb-4 pt-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <div className="flex rounded-xl border border-input bg-white focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
                  <span className="flex shrink-0 items-center border-r border-gray-200 px-3 text-xs font-semibold text-gray-500">+593</span>
                  <input
                    id="phone"
                    name="phone"
                    inputMode="tel"
                    placeholder="99 123 4567"
                    aria-invalid={Boolean(state.fieldErrors?.phone)}
                    className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
                  />
                </div>
                <FieldError message={state.fieldErrors?.phone} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact_email">Correo comercial</Label>
                <Input
                  id="contact_email"
                  name="contact_email"
                  type="email"
                  defaultValue={defaultEmail}
                  aria-invalid={Boolean(state.fieldErrors?.contact_email)}
                  className="h-10 rounded-xl bg-white"
                />
                <FieldError message={state.fieldErrors?.contact_email} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="province">Provincia</Label>
                <select
                  id="province"
                  name="province"
                  defaultValue={autofilledProvince}
                  key={`prov-${autofilledProvince}`}
                  className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/20"
                >
                  <option value="">Selecciona una provincia</option>
                  {ecuadorProvinces.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">Ciudad</Label>
                <Input
                  id="city"
                  name="city"
                  placeholder="Ej. Quito"
                  defaultValue={autofilledCity}
                  key={`city-${autofilledCity}`}
                  className="h-10 rounded-xl bg-white"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Dirección</Label>
              <Input
                id="address"
                name="address"
                placeholder="Av., calle y referencia"
                defaultValue={autofilledAddress}
                key={`addr-${autofilledAddress}`}
                aria-invalid={Boolean(state.fieldErrors?.address)}
                className="h-10 rounded-xl bg-white"
              />
              <FieldError message={state.fieldErrors?.address} />
            </div>
          </div>
        )}
      </div>

      {/* Legal acceptance */}
      <ContractAcceptance onChange={(proof) => setLegalAccepted(!!proof)} />

      {/* Submit */}
      <div className="space-y-3 border-t border-gray-100 pt-4">
        <SubmitButton accepted={legalAccepted} />
        <p className="text-center text-xs text-gray-400">
          Comenzarás con Plan Básico · Podrás configurar SRI después
        </p>
      </div>

      {state.message && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
