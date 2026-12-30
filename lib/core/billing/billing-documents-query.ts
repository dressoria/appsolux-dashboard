import "@/lib/security/server-only";
import type { LightweightPaymentStatus, LightweightSaleStatus, Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { SRI_PAYMENT_LABELS, COMMERCIAL_LABELS } from "@/lib/core/payment-method-labels";
import { SRI_CANCELLATION_LABELS } from "@/lib/sri-cancellation-status";

// ── Types ────────────────────────────────────────────────────────────────────

export type TaxBreakdownEntry = {
  rate: string;
  taxableBase: string;
  taxAmount: string;
  category: string;
};

export type DocumentExportItem = {
  id: string;
  saleId: string | null;
  sriDocumentId: string | null;
  documentType: string;
  displayNumber: string | null;
  sequentialNumber: number | null;
  establishmentCode: string | null;
  issuePointCode: string | null;
  relatedDocument: string | null;
  customerName: string | null;
  customerIdentification: string | null;
  paymentMethodLabel: string | null;
  sriPaymentCode: string | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  taxBreakdown: TaxBreakdownEntry[];
  isSigned: boolean;
  isSentToSri: boolean;
  isAuthorized: boolean;
  isSentToClient: boolean;
  paymentStatus: string | null;
  paymentStatusLabel: string | null;
  documentStatus: string | null;
  documentStatusLabel: string | null;
  sriStatus: string | null;
  sriStatusLabel: string | null;
  authorizationNumber: string | null;
  accessKey: string | null;
  authorizationDate: string | null;
  issuedAt: string | null;
  registeredAt: string | null;
  environment: string | null;
  hasAuthorizedXml: boolean;
  authorizedXmlStorageKey: string | null;
  saleDetailHref: string | null;
  sriDetailHref: string | null;
  cancellationStatus: string | null;
  cancellationStatusLabel: string | null;
  itemsSummary: string | null;
  rejectionMessage: string | null;
};

export type DocumentSummary = {
  totalDocuments: number;
  subtotalVentas: string;
  ivaGenerado: string;
  totalVentas: string;
  facturaCount: number;
  reciboCount: number;
  creditNoteCount: number;
  debitNoteCount: number;
  authorizedCount: number;
  pendingCount: number;
  rejectedCount: number;
  canceledCount: number;
  ivaBreakdown: Array<{
    rate: string;
    taxableBase: string;
    taxAmount: string;
    creditNoteTax: string;
    debitNoteTax: string;
    netTax: string;
  }>;
  subtotalNeto: string;
  descuentosNeto: string;
  ivaNeto: string;
  otrosImpuestos: string;
  totalVentasNetas: string;
};

export type DocumentQueryFilters = {
  type?: string;
  search?: string;
  from?: Date;
  to?: Date;
  sriStatus?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  establishmentId?: string;
  issuePointId?: string;
  sort?: "date" | "total";
};

// ── Label maps ───────────────────────────────────────────────────────────────

const INTERNAL_STATUS_LABELS: Record<string, string> = {
  paid: "Pagado",
  partial: "Parcial",
  pending: "Pendiente",
  canceled: "Cancelado",
};

const SRI_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Borrador",
  READY_FOR_TESTING: "Listo para firma",
  VALIDATION_ERROR: "Error de validación",
  SIGNED: "Firmado",
  SENT: "Recibido por SRI",
  AUTHORIZED: "Autorizado",
  REJECTED: "Rechazado",
  CANCELLED: "Anulado",
};

const DOC_TYPE_LABELS: Record<string, string> = {
  INVOICE: "Factura",
  CREDIT_NOTE: "Nota de crédito",
  DEBIT_NOTE: "Nota de débito",
  WITHHOLDING: "Retención",
  REFERRAL_GUIDE: "Guía de remisión",
  PURCHASE_SETTLEMENT: "Liquidación de compra",
};

const CATEGORY_LABELS: Record<string, string> = {
  TAXABLE: "IVA",
  ZERO: "IVA 0%",
  NON_OBJECT: "No objeto de IVA",
  EXEMPT: "Exento de IVA",
};

function formatDisplayNumber(estCode: string, ipCode: string, seq: number | null): string {
  if (seq == null) return `${estCode}-${ipCode} · pendiente`;
  return `${estCode}-${ipCode}-${String(seq).padStart(9, "0")}`;
}

function paymentLabel(sriCode: string | null, commercialMethod: string | null): string | null {
  if (sriCode && SRI_PAYMENT_LABELS[sriCode]) return SRI_PAYMENT_LABELS[sriCode];
  if (commercialMethod && COMMERCIAL_LABELS[commercialMethod]) return COMMERCIAL_LABELS[commercialMethod];
  return null;
}

// ── Where clause builder ─────────────────────────────────────────────────────

async function buildSaleWhere(
  tenantId: string,
  filters: DocumentQueryFilters,
): Promise<{ where: Prisma.LightweightSaleWhereInput; sriBySourceId: Map<string, string> }> {
  const prisma = getPrismaClient();
  const search = filters.search?.trim();
  const sequentialCandidate = search?.split("-").at(-1)?.replace(/^0+/, "");
  const sequentialNumber = sequentialCandidate && /^\d{1,9}$/.test(sequentialCandidate) ? Number(sequentialCandidate) : undefined;
  const sriFilter = filters.type ?? "all";
  const sriStatuses = sriFilter === "authorized" ? ["AUTHORIZED"]
    : sriFilter === "rejected" ? ["REJECTED"]
    : sriFilter === "pending" ? ["DRAFT", "READY_FOR_TESTING", "SIGNED", "SENT"]
    : filters.sriStatus ? [filters.sriStatus]
    : undefined;

  const needsSriLookup = Boolean(
    search || sriFilter === "receipt" || sriFilter === "sri" ||
    sriFilter === "credit_note" || sriFilter === "debit_note" ||
    sriFilter === "canceled" || sriStatuses ||
    filters.establishmentId || filters.issuePointId,
  );

  const sriWhere: Prisma.SriDocumentWhereInput = {
    tenantId,
    sourceType: "BASIC_SALE",
    ...(sriStatuses ? { status: { in: sriStatuses as never[] } } : {}),
    ...(sriFilter === "credit_note" ? { documentType: "CREDIT_NOTE" } : {}),
    ...(sriFilter === "debit_note" ? { documentType: "DEBIT_NOTE" } : {}),
    ...(sriFilter === "canceled" ? { AND: [{ OR: [{ status: "CANCELLED" as const }, { cancellationRequests: { some: { tenantId, status: "CONFIRMED" as const } } }] }] } : {}),
    ...(filters.establishmentId ? { establishmentId: filters.establishmentId } : {}),
    ...(filters.issuePointId ? { issuePointId: filters.issuePointId } : {}),
    ...(search ? {
      OR: [
        { customerName: { contains: search, mode: "insensitive" } },
        { customerIdentification: { contains: search, mode: "insensitive" } },
        { accessKey: { contains: search, mode: "insensitive" } },
        { id: { contains: search, mode: "insensitive" } },
        ...(sequentialNumber !== undefined ? [{ sequentialNumber }] : []),
        { submissionJobs: { some: { sriAuthorizationNumber: { contains: search, mode: "insensitive" } } } },
      ],
    } : {}),
  };

  const matchingSri = needsSriLookup
    ? await prisma.sriDocument.findMany({ where: sriWhere, select: { sourceId: true, id: true } })
    : [];
  const sriSaleIds = matchingSri.flatMap((d) => d.sourceId ? [d.sourceId] : []);
  const sriMap = new Map(matchingSri.filter((d) => d.sourceId).map((d) => [d.sourceId!, d.id]));

  const base: Prisma.LightweightSaleWhereInput = {
    tenantId,
    ...(filters.from || filters.to ? { createdAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus as LightweightPaymentStatus } : {}),
    ...(filters.paymentMethod ? { sriPaymentCode: filters.paymentMethod } : {}),
    ...(search ? {
      OR: [
        { id: { contains: search, mode: "insensitive" } },
        { customer: { is: { OR: [
          { name: { contains: search, mode: "insensitive" } },
          { identification: { contains: search, mode: "insensitive" } },
          { phone: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ] } } },
        ...(sriSaleIds.length ? [{ id: { in: sriSaleIds } }] : []),
      ],
    } : {}),
    ...(sriFilter === "receipt" ? { id: { notIn: sriSaleIds } } : {}),
    ...(sriFilter === "sri" ? { id: { in: sriSaleIds } } : {}),
    ...(sriFilter === "credit_note" || sriFilter === "debit_note" ? { id: { in: sriSaleIds } } : {}),
    ...(sriFilter === "pending" ? { AND: [{ OR: [
      { id: { in: sriSaleIds } },
      { status: { not: "canceled" as LightweightSaleStatus }, paymentStatus: { in: ["pending", "partial"] as LightweightPaymentStatus[] } },
    ] }] } : {}),
    ...(sriFilter === "canceled" ? { AND: [{ OR: [{ status: "canceled" as LightweightSaleStatus }, { id: { in: sriSaleIds } }] }] } : {}),
    ...(sriFilter === "authorized" || sriFilter === "rejected" ? { id: { in: sriSaleIds } } : {}),
  };

  return { where: base, sriBySourceId: sriMap };
}

// ── Mapping helpers ──────────────────────────────────────────────────────────

type SaleWithRelations = Prisma.LightweightSaleGetPayload<{
  include: {
    customer: { select: { name: true; identification: true } };
    items: { include: { product: { select: { name: true } } } };
    payments: { select: { method: true; amount: true } };
  };
}>;

type SriDocWithRelations = {
  id: string;
  sourceId: string | null;
  documentType: string;
  status: string;
  environment: string;
  accessKey: string | null;
  subtotal: { toString(): string; toNumber(): number };
  taxTotal: { toString(): string; toNumber(): number };
  discountTotal: { toString(): string; toNumber(): number };
  grandTotal: { toString(): string; toNumber(): number };
  sriPaymentCode: string | null;
  commercialPaymentMethod: string | null;
  emailStatus: string;
  customerName: string;
  customerIdentification: string | null;
  establishment: { code: string } | null;
  issuePoint: { code: string } | null;
  sequentialNumber: number | null;
  lines: Array<{
    taxRate: { toString(): string; toNumber(): number };
    taxAmount: { toString(): string; toNumber(): number };
    subtotal: { toString(): string; toNumber(): number };
    taxCategory: string | null;
  }>;
  submissionJobs: Array<{
    sriAuthorizationNumber: string | null;
    authorizedAt: Date | null;
    authorizedXmlStorageKey: string | null;
    errorMessage: string | null;
    sriReceiptStatus: string | null;
    sriAuthorizationStatus: string | null;
  }>;
};

function buildTaxBreakdown(
  sriLines: SriDocWithRelations["lines"] | null,
  saleItems: SaleWithRelations["items"] | null,
): TaxBreakdownEntry[] {
  const map = new Map<string, { base: number; tax: number; category: string }>();

  const lines = sriLines && sriLines.length > 0 ? sriLines : null;
  if (lines) {
    for (const line of lines) {
      const rate = line.taxRate.toNumber().toFixed(0);
      const cat = line.taxCategory ?? "TAXABLE";
      const key = `${rate}:${cat}`;
      const entry = map.get(key) ?? { base: 0, tax: 0, category: cat };
      entry.base += line.subtotal.toNumber();
      entry.tax += line.taxAmount.toNumber();
      map.set(key, entry);
    }
  } else if (saleItems) {
    for (const item of saleItems) {
      const rate = item.taxRate.toNumber().toFixed(0);
      const cat = item.taxCategory ?? "TAXABLE";
      const key = `${rate}:${cat}`;
      const entry = map.get(key) ?? { base: 0, tax: 0, category: cat };
      entry.base += item.total.toNumber() - item.taxAmount.toNumber();
      entry.tax += item.taxAmount.toNumber();
      map.set(key, entry);
    }
  }

  return Array.from(map.entries()).map(([, v]) => ({
    rate: v.category === "NON_OBJECT" ? "NO_OBJETO" : v.category === "EXEMPT" ? "EXENTO" : `${Math.round(v.tax > 0 && v.base > 0 ? (v.tax / v.base) * 100 : 0)}`,
    taxableBase: v.base.toFixed(2),
    taxAmount: v.tax.toFixed(2),
    category: CATEGORY_LABELS[v.category] ?? v.category,
  }));
}

function mapSaleToExportItem(
  sale: SaleWithRelations,
  sri: SriDocWithRelations | null,
  cancelStatus: string | null,
): DocumentExportItem {
  const job = sri?.submissionJobs[0] ?? null;
  const isSigned = Boolean(sri && ["SIGNED", "SENT", "AUTHORIZED", "REJECTED", "CANCELLED"].includes(sri.status));
  const isSentToSri = Boolean(sri && ["SENT", "AUTHORIZED", "REJECTED", "CANCELLED"].includes(sri.status));
  const isAuthorized = sri?.status === "AUTHORIZED";
  const isSentToClient = sri?.emailStatus === "SENT";
  const rejectionMessage = sri?.status === "REJECTED"
    ? job?.errorMessage ?? job?.sriAuthorizationStatus ?? job?.sriReceiptStatus ?? null
    : null;

  const displayNumber = sri
    ? formatDisplayNumber(sri.establishment?.code ?? "???", sri.issuePoint?.code ?? "???", sri.sequentialNumber)
    : null;

  const docType = sri
    ? DOC_TYPE_LABELS[sri.documentType] ?? sri.documentType
    : "Recibo";

  const subtotal = sri ? sri.subtotal.toString() : sale.subtotal.toString();
  const discountTotal = sri ? sri.discountTotal.toString() : sale.discountTotal.toString();
  const taxTotal = sri ? sri.taxTotal.toString() : sale.taxTotal.toString();
  const total = sri ? sri.grandTotal.toString() : sale.total.toString();

  const pmtLabel = paymentLabel(
    sri?.sriPaymentCode ?? sale.sriPaymentCode,
    sri?.commercialPaymentMethod ?? sale.payments[0]?.method ?? null,
  );

  return {
    id: sri?.id ?? sale.id,
    saleId: sale.id,
    sriDocumentId: sri?.id ?? null,
    documentType: docType,
    displayNumber,
    sequentialNumber: sri?.sequentialNumber ?? null,
    establishmentCode: sri?.establishment?.code ?? null,
    issuePointCode: sri?.issuePoint?.code ?? null,
    relatedDocument: null,
    customerName: sri?.customerName ?? sale.customer?.name ?? null,
    customerIdentification: sri?.customerIdentification ?? sale.customer?.identification ?? null,
    paymentMethodLabel: pmtLabel,
    sriPaymentCode: sri?.sriPaymentCode ?? sale.sriPaymentCode,
    subtotal,
    discountTotal,
    taxTotal,
    total,
    taxBreakdown: buildTaxBreakdown(sri?.lines ?? null, sale.items),
    isSigned,
    isSentToSri,
    isAuthorized,
    isSentToClient,
    paymentStatus: sale.status === "canceled" ? "canceled" : sale.paymentStatus,
    paymentStatusLabel: INTERNAL_STATUS_LABELS[sale.status === "canceled" ? "canceled" : sale.paymentStatus] ?? sale.paymentStatus,
    documentStatus: sale.status,
    documentStatusLabel: INTERNAL_STATUS_LABELS[sale.status === "canceled" ? "canceled" : sale.paymentStatus] ?? sale.paymentStatus,
    sriStatus: sri?.status ?? null,
    sriStatusLabel: sri ? (SRI_STATUS_LABELS[sri.status] ?? sri.status) : null,
    authorizationNumber: job?.sriAuthorizationNumber ?? null,
    accessKey: sri?.accessKey ?? null,
    authorizationDate: job?.authorizedAt ? job.authorizedAt.toISOString() : null,
    issuedAt: sale.createdAt.toISOString(),
    registeredAt: sale.createdAt.toISOString(),
    environment: sri?.environment ?? null,
    hasAuthorizedXml: Boolean(job?.authorizedXmlStorageKey),
    authorizedXmlStorageKey: job?.authorizedXmlStorageKey ?? null,
    saleDetailHref: `/basic/sales/${sale.id}`,
    sriDetailHref: sri ? `/sri/documents/${sri.id}` : null,
    cancellationStatus: cancelStatus,
    cancellationStatusLabel: cancelStatus ? (SRI_CANCELLATION_LABELS[cancelStatus] ?? cancelStatus) : null,
    itemsSummary: sale.items.map((i) => `${i.product.name} ×${i.quantity}`).join(", ") || null,
    rejectionMessage,
  };
}

// ── Core query: paginated (for the page) ─────────────────────────────────────

export async function queryDocumentsPage(
  tenantId: string,
  filters: DocumentQueryFilters,
  page: number,
  perPage: number,
): Promise<{ items: DocumentExportItem[]; total: number }> {
  const prisma = getPrismaClient();
  const safePP = Math.min(Math.max(perPage, 1), 100);
  const safePage = Math.max(page, 1);
  const { where } = await buildSaleWhere(tenantId, filters);

  const [sales, total] = await Promise.all([
    prisma.lightweightSale.findMany({
      where,
      include: {
        customer: { select: { name: true, identification: true } },
        items: { include: { product: { select: { name: true } } } },
        payments: { select: { method: true, amount: true } },
      },
      orderBy: filters.sort === "total" ? { total: "desc" } : { createdAt: "desc" },
      skip: (safePage - 1) * safePP,
      take: safePP,
    }),
    prisma.lightweightSale.count({ where }),
  ]);

  if (sales.length === 0) return { items: [], total: 0 };

  const saleIds = sales.map((s) => s.id);
  const { sriMap, cancelMap } = await loadSriDataForSales(tenantId, saleIds);

  return {
    items: sales.map((sale) => {
      const sri = sriMap.get(sale.id) ?? null;
      const cancelStatus = sri ? (cancelMap.get(sri.id) ?? null) : null;
      return mapSaleToExportItem(sale, sri, cancelStatus);
    }),
    total,
  };
}

// ── Core query: ALL records (for export) ─────────────────────────────────────

const EXPORT_BATCH_SIZE = 500;

export async function queryDocumentsForExport(
  tenantId: string,
  filters: DocumentQueryFilters,
): Promise<DocumentExportItem[]> {
  const prisma = getPrismaClient();
  const { where } = await buildSaleWhere(tenantId, filters);

  const allItems: DocumentExportItem[] = [];
  let offset = 0;

  for (;;) {
    const batch = await prisma.lightweightSale.findMany({
      where,
      include: {
        customer: { select: { name: true, identification: true } },
        items: { include: { product: { select: { name: true } } } },
        payments: { select: { method: true, amount: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: EXPORT_BATCH_SIZE,
    });

    if (batch.length === 0) break;

    const batchIds = batch.map((s) => s.id);
    const { sriMap, cancelMap } = await loadSriDataForSales(tenantId, batchIds);

    for (const sale of batch) {
      const sri = sriMap.get(sale.id) ?? null;
      const cancelStatus = sri ? (cancelMap.get(sri.id) ?? null) : null;
      allItems.push(mapSaleToExportItem(sale, sri, cancelStatus));
    }

    offset += batch.length;
    if (batch.length < EXPORT_BATCH_SIZE) break;
  }

  return allItems;
}

// ── Bulk-load SRI data for a set of sale IDs ─────────────────────────────────

async function loadSriDataForSales(
  tenantId: string,
  saleIds: string[],
): Promise<{
  sriMap: Map<string, SriDocWithRelations>;
  cancelMap: Map<string, string>;
}> {
  const prisma = getPrismaClient();

  const sriDocs = await prisma.sriDocument.findMany({
    where: { tenantId, sourceType: "BASIC_SALE", sourceId: { in: saleIds } },
    select: {
      id: true,
      sourceId: true,
      documentType: true,
      status: true,
      environment: true,
      accessKey: true,
      subtotal: true,
      taxTotal: true,
      discountTotal: true,
      grandTotal: true,
      sriPaymentCode: true,
      commercialPaymentMethod: true,
      emailStatus: true,
      customerName: true,
      customerIdentification: true,
      sequentialNumber: true,
      establishment: { select: { code: true } },
      issuePoint: { select: { code: true } },
      lines: {
        select: {
          taxRate: true,
          taxAmount: true,
          subtotal: true,
          taxCategory: true,
        },
      },
      submissionJobs: {
        orderBy: { createdAt: "desc" as const },
        take: 1,
        select: {
          sriAuthorizationNumber: true,
          authorizedAt: true,
          authorizedXmlStorageKey: true,
          errorMessage: true,
          sriReceiptStatus: true,
          sriAuthorizationStatus: true,
        },
      },
    },
  });

  const sriMap = new Map<string, SriDocWithRelations>();
  for (const doc of sriDocs) {
    if (doc.sourceId) sriMap.set(doc.sourceId, doc as unknown as SriDocWithRelations);
  }

  const sriDocIds = sriDocs.map((d) => d.id);
  const cancellations = sriDocIds.length > 0
    ? await prisma.sriCancellationRequest.findMany({
        where: { tenantId, sriDocumentId: { in: sriDocIds } },
        orderBy: { createdAt: "desc" },
        distinct: ["sriDocumentId"],
        select: { sriDocumentId: true, status: true },
      })
    : [];
  const cancelMap = new Map(cancellations.map((c) => [c.sriDocumentId, c.status]));

  return { sriMap, cancelMap };
}

// ── Summary ──────────────────────────────────────────────────────────────────

export async function queryDocumentsSummary(
  tenantId: string,
  filters: DocumentQueryFilters,
): Promise<DocumentSummary> {
  const items = await queryDocumentsForExport(tenantId, filters);

  let facturaCount = 0, reciboCount = 0, creditNoteCount = 0, debitNoteCount = 0;
  let authorizedCount = 0, pendingCount = 0, rejectedCount = 0, canceledCount = 0;
  let subtotalAll = 0, taxAll = 0, totalAll = 0;
  let subtotalNeto = 0, descuentosNeto = 0, ivaNeto = 0, totalVentasNetas = 0;

  const ivaMap = new Map<string, { base: number; tax: number; cnTax: number; dnTax: number }>();

  for (const item of items) {
    const dt = item.documentType;
    if (dt === "Factura") facturaCount++;
    else if (dt === "Recibo") reciboCount++;
    else if (dt === "Nota de crédito") creditNoteCount++;
    else if (dt === "Nota de débito") debitNoteCount++;

    const st = item.sriStatus;
    if (st === "AUTHORIZED") authorizedCount++;
    else if (st === "REJECTED") rejectedCount++;
    else if (st === "CANCELLED" || item.documentStatus === "canceled") canceledCount++;
    else if (st && ["DRAFT", "READY_FOR_TESTING", "SIGNED", "SENT"].includes(st)) pendingCount++;
    else if (!st && item.documentStatus !== "canceled") pendingCount++;

    const sub = Number(item.subtotal);
    const tax = Number(item.taxTotal);
    const tot = Number(item.total);

    subtotalAll += sub;
    taxAll += tax;
    totalAll += tot;

    const isValidForFiscal = item.sriStatus === "AUTHORIZED" ||
      (!item.sriDocumentId && item.documentStatus !== "canceled");
    const isCreditNote = dt === "Nota de crédito";
    const isDebitNote = dt === "Nota de débito";
    const isRejected = st === "REJECTED" || st === "CANCELLED" || item.documentStatus === "canceled";

    if (isValidForFiscal && !isRejected) {
      const sign = isCreditNote ? -1 : 1;
      subtotalNeto += sub * sign;
      descuentosNeto += Number(item.discountTotal) * sign;
      ivaNeto += tax * sign;
      totalVentasNetas += tot * sign;
    }

    for (const tb of item.taxBreakdown) {
      const key = tb.rate;
      const entry = ivaMap.get(key) ?? { base: 0, tax: 0, cnTax: 0, dnTax: 0 };
      if (isValidForFiscal && !isRejected) {
        if (isCreditNote) {
          entry.cnTax += Number(tb.taxAmount);
        } else if (isDebitNote) {
          entry.dnTax += Number(tb.taxAmount);
        } else {
          entry.base += Number(tb.taxableBase);
          entry.tax += Number(tb.taxAmount);
        }
      }
      ivaMap.set(key, entry);
    }
  }

  const ivaBreakdown = Array.from(ivaMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([rate, v]) => ({
      rate,
      taxableBase: v.base.toFixed(2),
      taxAmount: v.tax.toFixed(2),
      creditNoteTax: v.cnTax.toFixed(2),
      debitNoteTax: v.dnTax.toFixed(2),
      netTax: (v.tax - v.cnTax + v.dnTax).toFixed(2),
    }));

  return {
    totalDocuments: items.length,
    subtotalVentas: subtotalAll.toFixed(2),
    ivaGenerado: taxAll.toFixed(2),
    totalVentas: totalAll.toFixed(2),
    facturaCount,
    reciboCount,
    creditNoteCount,
    debitNoteCount,
    authorizedCount,
    pendingCount,
    rejectedCount,
    canceledCount,
    ivaBreakdown,
    subtotalNeto: subtotalNeto.toFixed(2),
    descuentosNeto: descuentosNeto.toFixed(2),
    ivaNeto: ivaNeto.toFixed(2),
    otrosImpuestos: "0.00",
    totalVentasNetas: totalVentasNetas.toFixed(2),
  };
}

// ── Establishments and issue points for filter dropdowns ─────────────────────

export async function queryEstablishmentsAndIssuePoints(tenantId: string) {
  const prisma = getPrismaClient();
  const [establishments, issuePoints] = await Promise.all([
    prisma.sriEstablishment.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    prisma.sriIssuePoint.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, code: true, name: true, establishmentId: true },
      orderBy: { code: "asc" },
    }),
  ]);
  return { establishments, issuePoints };
}

// ── Export count (lighter than full export) ───────────────────────────────────

export async function queryDocumentsCount(
  tenantId: string,
  filters: DocumentQueryFilters,
): Promise<number> {
  const prisma = getPrismaClient();
  const { where } = await buildSaleWhere(tenantId, filters);
  return prisma.lightweightSale.count({ where });
}
