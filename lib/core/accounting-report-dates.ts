export function parseAccountingReportDate(
  value: string | null,
  endOfDay = false,
): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Fecha contable inválida.");
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error("Fecha contable inválida.");
  }

  if (endOfDay) date.setUTCHours(23, 59, 59, 999);

  return date;
}
