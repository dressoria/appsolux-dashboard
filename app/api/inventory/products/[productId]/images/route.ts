import { withSupportAudit } from "@/lib/core/support-route-audit";
import { imageSession, imageHttp, imageForm } from "@/lib/core/product-images-http";
import { registerLegacyProductImage, listProductImages, uploadProductImages, imageDto } from "@/lib/core/product-images";
type Context = { params: Promise<{ productId: string }> };
async function GETHandler(_request: Request, context: Context) {
  return imageHttp(async () => {
    const tenant = await imageSession(), { productId } = await context.params;
    await registerLegacyProductImage(tenant.id, productId);
    return Response.json((await listProductImages(tenant.id, productId)).map(i => imageDto(i)), { headers: { "Cache-Control": "private, no-store" } });
  });
}
async function POSTHandler(request: Request, context: Context) {
  return imageHttp(async () => {
    const tenant = await imageSession(true), { productId } = await context.params;
    await registerLegacyProductImage(tenant.id, productId);
    const images = await uploadProductImages(tenant.id, productId, await imageForm(request));
    return Response.json(images.map(i => imageDto(i)), { status: 201 });
  });
}

export const GET = withSupportAudit(GETHandler);
export const POST = withSupportAudit(POSTHandler);
