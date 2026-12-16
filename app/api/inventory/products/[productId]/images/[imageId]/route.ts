import { withSupportAudit } from "@/lib/core/support-route-audit";
import { imageSession, imageHttp, imageForm } from "@/lib/core/product-images-http";
import { downloadProductImage, editProductImage, replaceProductImage } from "@/lib/core/product-images";
type Context = { params: Promise<{ productId: string; imageId: string }> };
async function GETHandler(_request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(), p = await context.params; return downloadProductImage(tenant.id, p.productId, p.imageId); });
}
async function PATCHHandler(request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await editProductImage(tenant.id, p.productId, p.imageId, await request.json()); return Response.json({ ok: true }); });
}
async function PUTHandler(request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await replaceProductImage(tenant.id, p.productId, p.imageId, await imageForm(request)); return Response.json({ ok: true }); });
}
async function DELETEHandler(_request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await editProductImage(tenant.id, p.productId, p.imageId, {}, true); return Response.json({ ok: true }); });
}

export const GET = withSupportAudit(GETHandler);
export const PATCH = withSupportAudit(PATCHHandler);
export const PUT = withSupportAudit(PUTHandler);
export const DELETE = withSupportAudit(DELETEHandler);
