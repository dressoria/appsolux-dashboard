import { imageSession, imageHttp, imageForm } from "@/lib/core/product-images-http";
import { downloadProductImage, editProductImage, replaceProductImage } from "@/lib/core/product-images";
type Context = { params: Promise<{ productId: string; imageId: string }> };
export async function GET(_request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(), p = await context.params; return downloadProductImage(tenant.id, p.productId, p.imageId); });
}
export async function PATCH(request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await editProductImage(tenant.id, p.productId, p.imageId, await request.json()); return Response.json({ ok: true }); });
}
export async function PUT(request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await replaceProductImage(tenant.id, p.productId, p.imageId, await imageForm(request)); return Response.json({ ok: true }); });
}
export async function DELETE(_request: Request, context: Context) {
  return imageHttp(async () => { const tenant = await imageSession(true), p = await context.params; await editProductImage(tenant.id, p.productId, p.imageId, {}, true); return Response.json({ ok: true }); });
}
