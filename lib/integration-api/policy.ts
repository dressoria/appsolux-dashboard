import "@/lib/security/server-only";
import {
  getTenantCommercialPlan,
  checkModuleAccess,
} from "@/lib/core/capabilities";
import { getTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import type { ApiActor } from "./auth";
import type { ApiScope } from "./catalog";
import { ApiError } from "./errors";

// La autorización comercial es independiente de
// la autenticación y los scopes de cada API key.
export async function apiKeyPlanPolicy(
  tenantId: string
): Promise<{ enabled: boolean; policy: string }> {
  const commercialPlan = await getTenantCommercialPlan(tenantId);

  return {
    enabled: checkModuleAccess(
      commercialPlan,
      "api_integrations"
    ).allowed,
    policy: "enterprise-entitlement-v1",
  };
}

export async function enforceOperationPolicy(actor: ApiActor, method: string, scopes: readonly ApiScope[]) {
  if (!(await apiKeyPlanPolicy(actor.tenant.id)).enabled) throw new ApiError(403, "API_PLAN_DISABLED", "La API no está habilitada para esta empresa.");
  const access = await getTenantOperationalAccess(actor.tenant.id);
  if (method !== "GET" && !access.canOperate) throw new ApiError(403, "TENANT_OPERATION_SUSPENDED", "La empresa no puede realizar operaciones en su estado actual.");
  // Los scopes individuales se conservan en la capa
  // de autorización existente. El plan no los amplía.
  void scopes;
}
