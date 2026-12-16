export type TreasuryAccessLevel =
  | "basic"
  | "business"
  | "enterprise";

export function treasuryViewAccess(
  view: string,
): TreasuryAccessLevel {
  if (
    view === "cash/accounts" ||
    view === "cash/movements"
  ) {
    return "basic";
  }

  if (
    view.startsWith("portfolio/") ||
    view.startsWith("advances/") ||
    ["receivables", "payables", "collections", "payments"].includes(view)
  ) {
    return "business";
  }

  return "enterprise";
}

export function treasuryApiAccess(
  path: string,
): TreasuryAccessLevel {
  if (
    [
      "cash/accounts",
      "cash/movements",
      "cash/sessions",
      "options",
      "summary",
      "sources",
      "sources/allocate",
      "movements/reverse",
    ].includes(path)
  ) {
    return "basic";
  }

  if (
    path === "receivables" ||
    path.startsWith("receivables/") ||
    path === "payables" ||
    path.startsWith("payables/") ||
    path.startsWith("obligations/") ||
    path.startsWith("advances/") ||
    path.startsWith("statements/") ||
    path === "sources/create-payable"
  ) {
    return "business";
  }

  return "enterprise";
}
