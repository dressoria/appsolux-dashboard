import { TREASURY_NAVIGATION } from "@/config/treasury-navigation";
import { SRI_TAX_NAVIGATION, SRI_SALES_NAVIGATION, SRI_PURCHASES_NAVIGATION } from "@/config/sri-tax-navigation";
import { routes } from "@/config/routes";
import type { TenantModeState } from "@/lib/core/tenant-mode";
import { treasuryViewAccess } from "@/config/treasury-access";

export type SidebarCommercialPlan =
  | "BASIC"
  | "PLUS"
  | "ADVANCED"
  | "ENTERPRISE";

export type SidebarIconName =
  | "archive"
  | "bar-chart-3"
  | "book-open"
  | "building-2"
  | "credit-card"
  | "file-check"
  | "file-text"
  | "folder-tree"
  | "layout-grid"
  | "package"
  | "receipt"
  | "settings-2"
  | "shield-check"
  | "shopping-cart"
  | "sparkles"
  | "users"
  | "wallet-cards";

export type SidebarLink = {
  kind: "link";
  title: string;
  href: string;
  icon?: SidebarIconName;
  exact?: boolean;
};

export type SidebarSubmenu = {
  kind: "submenu";
  title: string;
  items: SidebarEntry[];
};

export type SidebarEntry = SidebarLink | SidebarSubmenu;

export type NavGroup = {
  key: string;
  title: string;
  icon: SidebarIconName;
  direct?: boolean;
  items: SidebarEntry[];
};

const link = (
  title: string,
  href: string,
  icon?: SidebarIconName,
  exact = false,
): SidebarLink => ({ kind: "link", title, href, icon, exact });

export function buildSidebarNavigation(
  tenantMode: TenantModeState,
  commercialPlan: SidebarCommercialPlan = "BASIC",
): NavGroup[] {
  void tenantMode;

  const business = commercialPlan !== "BASIC";
  const enterprise = commercialPlan === "ENTERPRISE";

  function treasuryAllowed(view: string) {
    const access = treasuryViewAccess(view);

    return access === "basic" ||
      (access === "business" && business) ||
      (access === "enterprise" && enterprise);
  }
  const groups: NavGroup[] = [
    {
      key: "dashboard",
      title: "Panel de control",
      icon: "layout-grid",
      direct: true,
      items: [link("Inicio", routes.facturacion, "layout-grid", true)],
    },
    {
      key: "people",
      title: "Personas",
      icon: "users",
      items: [
        link("Clientes", routes.facturacionCustomers, "users"),
        link("Proveedores", routes.facturacionPurchasesSuppliers, "building-2"),
      ],
    },
    {
      key: "transactions",
      title: "Transacciones",
      icon: "shopping-cart",
      items: [
        {
          kind: "submenu",
          title: "Ventas",
          items: [
            link("Facturar", routes.facturacionSalesNew),
            link("Punto de Venta", routes.facturacionPos),
            link("Documentos", routes.facturacionDocuments),
            link("Proformas", routes.facturacionSalesQuotations),
            link("Órdenes de venta", routes.facturacionSalesOrders),
            link("Recibos", routes.facturacionReceipts),
            link("Notas de crédito", routes.facturacionCreditNotes),
            link("Notas de débito", routes.facturacionDebitNotes),
            link("Importar ventas", routes.facturacionSalesImports),
          ],
        },
        {
          kind: "submenu",
          title: "Compras",
          items: [
            link("Registrar compra", routes.facturacionPurchasesNew),
            link("Documentos de compra", routes.facturacionPurchasesDocuments),
            link("Recepciones", routes.facturacionPurchasesReceived),
            link("Retenciones", routes.facturacionPurchasesWithholdings),
            link("Liquidaciones", routes.facturacionPurchasesSettlements),
          ],
        },
      ],
    },
    {
      key: "sri",
      title: "SRI",
      icon: "receipt",
      items: [
        ...SRI_TAX_NAVIGATION.map((item) => link(item.title, item.href, "file-check", true)),
        {
          kind: "submenu",
          title: "Ventas",
          items: SRI_SALES_NAVIGATION.map((item) => link(item.title, item.href, undefined, true)),
        },
        {
          kind: "submenu",
          title: "Compras",
          items: SRI_PURCHASES_NAVIGATION.map((item) => link(item.title, item.href)),
        },
      ],
    },
    {
      key: "treasury",
      title: "Tesorería",
      icon: "wallet-cards",
      items: TREASURY_NAVIGATION.map((group) => ({
        kind: "submenu" as const,
        title: group.title,
        items: group.items
          .filter(item => treasuryAllowed(item.view))
          .map(item => link(item.title, item.href)),
      })).filter(group => group.items.length > 0),
    },
    {
      key: "inventory",
      title: "Inventario",
      icon: "archive",
      items: [
        link("Productos", routes.facturacionProducts, "package"),
        link("Movimientos", routes.facturacionInventoryMovements),
        link("Toma física", routes.facturacionInventoryPhysicalCount),
        link("Ajustes", routes.facturacionInventoryAdjustments),
        link("Transferencias", routes.facturacionInventoryTransfers),
        link("Kardex", routes.facturacionInventoryKardex),
        link("Valoración", routes.facturacionInventoryValuation),
        {
          kind: "submenu",
          title: "Guías de remisión",
          items: [
            link("Documentos guía", routes.facturacionInventoryShippingGuides),
            link("Vehículos", routes.facturacionInventoryVehicles),
          ],
        },
        link("Bodegas", routes.facturacionInventoryWarehouses),
        link("Catálogo", routes.facturacionInventoryCatalog),
        link("Pedidos", routes.facturacionInventoryOrders),
        {
          kind: "submenu",
          title: "Configuración",
          items: [
            link("Categorías", routes.facturacionInventorySettingsCategories),
            link("Unidades", routes.facturacionInventorySettingsUnits),
            link("Marcas", routes.facturacionInventorySettingsBrands),
          ],
        },
      ],
    },
    {
      key: "accounting",
      title: "Contabilidad",
      icon: "book-open",
      items: [
        link("Resumen", routes.facturacionAccounting, "book-open", true),
        link("Plan de cuentas", routes.facturacionAccountingChartOfAccounts),
        link("Parámetros contables", routes.facturacionAccountingParameters),
        link("Códigos retención", routes.facturacionAccountingTaxCodes),
        link("Costos y gastos", routes.facturacionAccountingCostsExpenses),
        link("Centros de costo", routes.facturacionAccountingCostCenters),
        link("Periodos", routes.facturacionAccountingPeriods),
        link("Libro diario", routes.facturacionAccountingJournal),
        {
          kind: "submenu",
          title: "Reportes contables",
          items: [
            link("Libro mayor", routes.facturacionAccountingLedger),
            link("Pérdidas y ganancias", routes.facturacionAccountingIncomeStatement),
            link("Situación financiera", routes.facturacionAccountingBalanceSheet),
            link("Balance de comprobación", routes.facturacionAccountingTrialBalance),
            link("Flujo de efectivo", routes.facturacionAccountingCashFlow),
            link("Cambios en patrimonio", routes.facturacionAccountingEquityChanges),
          ],
        },
      ],
    },
    {
      key: "reports",
      title: "Reportes",
      icon: "bar-chart-3",
      items: [link("Resumen", routes.facturacionReports, "bar-chart-3", true)],
    },
    {
      key: "company",
      title: "Empresa",
      icon: "building-2",
      items: [
        link(
          "Datos de empresa",
          routes.facturacionSettings,
          "building-2",
          true,
        ),
        link("Configuración", routes.facturacionConfiguration, "settings-2"),
        link("Configuración SRI", routes.facturacionSriWizard, "receipt"),
        link("Automatizaciones", routes.facturacionAutomations, "sparkles"),
        { kind: "submenu", title: "Integraciones", items: [
          link("Claves API", "/settings/integrations/api-keys"),
          link("Documentación API", "/settings/integrations/api-docs"),
        ] },
      ],
    },
    {
      key: "security",
      title: "Seguridad",
      icon: "shield-check",
      items: [
        link("Usuarios y permisos", routes.facturacionSettingsUsers, "users"),
      ],
    },
  ];

  const businessOnlyRoutes = new Set<string>([
    routes.facturacionPurchasesSuppliers,
    routes.facturacionInventoryPhysicalCount,
    routes.facturacionInventoryAdjustments,
    routes.facturacionInventoryTransfers,
    routes.facturacionInventoryKardex,
    routes.facturacionInventoryValuation,
    routes.facturacionInventoryShippingGuides,
    routes.facturacionInventoryVehicles,
    routes.facturacionInventoryWarehouses,
    ...SRI_PURCHASES_NAVIGATION.map(item => item.href),
  ]);

  function filterEntries(
    entries: SidebarEntry[],
    groupKey: string,
  ): SidebarEntry[] {
    const result: SidebarEntry[] = [];

    for (const entry of entries) {
      if (entry.kind === "submenu") {
        if (!business && entry.title === "Compras") continue;

        if (!business && entry.title === "Guías de remisión") {
          continue;
        }

        if (!enterprise && entry.title === "Integraciones") {
          continue;
        }

        const items = filterEntries(entry.items, groupKey);

        if (items.length > 0) {
          result.push({ ...entry, items });
        }

        continue;
      }

      if (!business && businessOnlyRoutes.has(entry.href)) {
        continue;
      }

      if (
        !enterprise &&
        entry.href.startsWith("/settings/integrations/")
      ) {
        continue;
      }

      result.push(entry);
    }

    return result;
  }

  return groups
    .filter(group => enterprise || group.key !== "accounting")
    .map(group => ({
      ...group,
      items: filterEntries(group.items, group.key),
    }))
    .filter(group => group.items.length > 0);
}
