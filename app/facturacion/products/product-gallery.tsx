"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IMAGE_CATEGORIES } from "@/lib/core/product-commercial-input";
type Photo = { id: string; downloadUrl: string; category: string; externalEnabled: boolean; isPrimary: boolean; position: number };
const categories = ["Frontal", "Posterior", "Ingredientes", "Beneficios", "Publicidad", "Otras"];
export function ProductGallery({ productId, pending, setPending }: { productId?: string; pending: File[]; setPending: (files: File[]) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const base = `/api/inventory/products/${productId}/images`;
  const load = async () => { const res = await fetch(base); const json = await res.json(); if (!res.ok) throw new Error(json.message ?? "No se pudo cargar la galería."); setPhotos(json); };
  useEffect(() => { if (productId) { let active = true; fetch(`/api/inventory/products/${productId}/images`).then(async res => { const data = await res.json(); if (!res.ok) throw new Error(data.message ?? "No se pudo cargar la galería."); if (active) setPhotos(data); }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; } }, [productId]);
  const action = async (url: string, method: string, body?: BodyInit, json = false) => {
    setBusy(true); setError("");
    try { const res = await fetch(url, { method, body, ...(json ? { headers: { "Content-Type": "application/json" } } : {}) }); if (!res.ok) { const err = await res.json(); throw new Error(err.message ?? "No se pudo actualizar la fotografía."); } await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Error de conexión."); } finally { setBusy(false); }
  };
  const patch = (photo: Photo, data: object) => action(`${base}/${photo.id}`, "PATCH", JSON.stringify(data), true);
  return <div className="space-y-4"><h2 className="font-semibold">Fotografías del producto</h2><p className="text-sm text-muted-foreground">JPG, PNG y WEBP, hasta 5 MB cada una, 20 fotografías por producto y 25 MB por carga. Las nuevas fotografías requieren habilitación explícita para integraciones.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <label className="block text-sm font-medium">Subir fotografías<input aria-label="Subir fotografías" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} className="mt-2 block text-sm" onChange={e => { const files = Array.from(e.target.files ?? []); if (!productId) setPending(files); else { const body = new FormData(); files.forEach(f => body.append("files", f)); void action(base, "POST", body); } e.target.value = ""; }} /></label>
    {!productId && <p className="text-sm text-muted-foreground">{pending.length ? `${pending.length} fotografías seleccionadas. Se cargarán al guardar el producto.` : "Selecciona fotografías y guarda el producto para completar la carga."}</p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{photos.map((photo, index) => <div className="rounded-lg border p-3 space-y-3" key={photo.id}>
      {/* Authenticated URL; Next Image's server optimizer has no session cookie. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <a href={photo.downloadUrl} target="_blank" rel="noreferrer"><img src={photo.downloadUrl} alt={`Fotografía ${index + 1}: ${categories[IMAGE_CATEGORIES.indexOf(photo.category as typeof IMAGE_CATEGORIES[number])] ?? "Otras"}`} className="h-44 w-full object-contain" /></a>
      <label className="block text-sm">Clasificación<select aria-label={`Clasificación fotografía ${index + 1}`} className="mt-1 w-full rounded border p-2" value={photo.category} disabled={busy} onChange={e => void patch(photo, { category: e.target.value })}>{IMAGE_CATEGORIES.map((key, i) => <option value={key} key={key}>{categories[i]}</option>)}</select></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={photo.externalEnabled} disabled={busy} onChange={e => void patch(photo, { externalEnabled: e.target.checked })} />Disponible para integraciones</label>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant={photo.isPrimary ? "default" : "outline"} disabled={busy || photo.isPrimary} onClick={() => void patch(photo, { isPrimary: true })}>{photo.isPrimary ? "Principal" : "Hacer principal"}</Button><Button aria-label={`Mover fotografía ${index + 1} antes`} type="button" size="sm" variant="outline" disabled={busy || index === 0} onClick={() => void patch(photo, { position: index - 1 })}>←</Button><Button aria-label={`Mover fotografía ${index + 1} después`} type="button" size="sm" variant="outline" disabled={busy || index === photos.length - 1} onClick={() => void patch(photo, { position: index + 1 })}>→</Button><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void action(`${base}/${photo.id}`, "DELETE")}>Eliminar</Button></div>
      <label className="block text-sm">Reemplazar fotografía<input aria-label={`Reemplazar fotografía ${index + 1}`} className="mt-1 block w-full text-xs" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) { const body = new FormData(); body.append("files", file); void action(`${base}/${photo.id}`, "PUT", body); } e.target.value = ""; }} /></label>
    </div>)}</div>
  </div>;
}
