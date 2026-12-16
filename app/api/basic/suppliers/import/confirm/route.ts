import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedJson } from "@/lib/core/tabular-file";
import { confirmPeopleImport } from "@/lib/core/people-import-confirm";
async function POSTHandler(request: Request) {
  try { const { user, tenant } = await importActor("suppliers"); const result = await confirmPeopleImport("suppliers", tenant.id, user.id, await boundedJson(request), user.supportSession?.id); return Response.json({ ok: true, ...result }); }
  catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
