import "@/lib/security/server-only";

const DPO_LABELS: Record<string, string> = {
  "required": "obligatoria; delegado designado",
  "not-required-reviewed": "no obligatoria conforme a evaluación documentada; se revisará periódicamente",
};

export function getLegalOperator(env: NodeJS.ProcessEnv = process.env) {
  const rawDpo = env.LEGAL_DPO_APPLICABILITY?.trim() ?? "";
  return {
    legalName: env.LEGAL_OPERATOR_NAME?.trim() ?? "",
    ruc: env.LEGAL_OPERATOR_RUC?.trim() ?? "",
    tradingName: "Facturom",
    domicile: env.LEGAL_OPERATOR_DOMICILE?.trim() ?? "",
    country: env.LEGAL_OPERATOR_COUNTRY?.trim() ?? "",
    supportEmail: env.LEGAL_SUPPORT_EMAIL?.trim() ?? "",
    privacyEmail: env.LEGAL_PRIVACY_EMAIL?.trim() ?? "",
    legalEmail: env.LEGAL_NOTICES_EMAIL?.trim() ?? "",
    effectiveDate: env.LEGAL_EFFECTIVE_DATE?.trim() ?? "",
    dpoApplicability: DPO_LABELS[rawDpo] ?? rawDpo,
    dpoContact: env.LEGAL_DPO_CONTACT?.trim() || "no designado",
  };
}

export function missingLegalOperatorFields(operator = getLegalOperator()) {
  const missing = Object.entries(operator).filter(([key, value]) => key !== "dpoContact" && key !== "dpoApplicability" && !value).map(([key]) => key);
  if (!/^\d{13}$/.test(operator.ruc)) missing.push("ruc (13 dígitos; verificar titularidad)");
  for (const key of ["supportEmail", "privacyEmail", "legalEmail"] as const) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(operator[key])) missing.push(`${key} (correo válido)`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(operator.effectiveDate) || !Number.isFinite(Date.parse(operator.effectiveDate))) missing.push("effectiveDate (ISO)");
  if (!Object.values(DPO_LABELS).includes(operator.dpoApplicability)) missing.push("dpoApplicability (required o not-required-reviewed)");
  if (operator.dpoApplicability === DPO_LABELS["required"] && operator.dpoContact === "no designado") missing.push("dpoContact (correo del delegado)");
  return [...new Set(missing)];
}
