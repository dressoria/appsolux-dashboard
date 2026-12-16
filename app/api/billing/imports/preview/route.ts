import { parseImportMode } from "@/lib/core/import-export-contracts";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { boundedJson } from "@/lib/core/tabular-file";
import { hasPermission } from "@/lib/auth/permissions";
import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { buildBillingImportPreview } from "@/lib/core/business-suite/billing-imports";
import { getTenantModeState } from "@/lib/core/tenant-mode";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";

function getStringField(body: Record<string, unknown>, field: string) {
  const value = body[field];
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: { code: "UNAUTHORIZED", message: "Sesion requerida." } }, { status: 401 });
    }

    if (!hasPermission(user, "erp:manage")) return NextResponse.json({ message: "Permiso insuficiente." }, { status: 403 });
    const tenant = await getCurrentTenant(user);
    const tenantMode = await getTenantModeState(tenant);
    if (!tenantMode.canUseAdvancedErp) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "BILLING_IMPORTS_ERP_REQUIRED",
            message: "Las cargas masivas están disponibles en Gestión Empresarial.",
          },
        },
        { status: 409 }
      );
    }

    await requireTenantOperationalAccess(tenant.id);
    const body = await boundedJson(request);
    const importMode = parseImportMode(body.importMode ?? (body.updateExisting === true ? "upsert" : "create_skip_existing"));
    const type = getStringField(body, "type") === "customers" ? "customers" : "products";
    const csvText = getStringField(body, "csvText");
    if (!csvText.trim()) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "EMPTY_IMPORT_FILE", message: "Debes subir un archivo CSV con datos." },
        },
        { status: 400 }
      );
    }

    const preview = await buildBillingImportPreview(tenant.id, type, csvText, importMode);
    return NextResponse.json({ success: true, data: { preview } });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "BILLING_IMPORT_PREVIEW_ERROR",
          message: "No se pudo generar la previsualización. Revisa el archivo y la conexión de ERPNext.",
        },
      },
      { status: 500 }
    );
  }
}
