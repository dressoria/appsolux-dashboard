import "@/lib/security/server-only";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { auditSupportOperation } from "./admin-support-session";
import { SUPPORT_COOKIE } from "./admin-support-policy";
export function withSupportAudit<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    if (!(await cookies()).get(SUPPORT_COOKIE)) return handler(...args);
    const user = await getCurrentUser();
    if (!user?.supportSession) return handler(...args);
    try {
      const response = await handler(...args);
      await auditSupportOperation(user.supportSession.id, "request.complete", { result: `HTTP_${response.status}` }).catch(() => { console.error("No se pudo registrar la finalización de una operación de soporte."); });
      return response;
    } catch (error) {
      await auditSupportOperation(user.supportSession.id, "request.complete", { result: "failed" }).catch(() => undefined);
      throw error;
    }
  };
}
