"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileKey2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type UploadState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "success"; message: string }
  | { phase: "error"; message: string };

const ACCEPTED = ".p12,.pfx,application/x-pkcs12";

export function SriSignatureUploadForm() {
  const router = useRouter();
  const [state, setState] = useState<UploadState>({ phase: "idle" });
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((f: File | null) => {
    if (!f) return;
    const ext = f.name.toLowerCase();
    if (!ext.endsWith(".p12") && !ext.endsWith(".pfx")) {
      setState({ phase: "error", message: "Solo se permiten archivos .p12 o .pfx." });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setState({ phase: "error", message: "El archivo excede el límite de 5 MB." });
      return;
    }
    setState({ phase: "idle" });
    setFile(f);
  }, []);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0] ?? null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setState({ phase: "error", message: "Selecciona un certificado .p12 o .pfx." });
      return;
    }

    setState({ phase: "loading" });

    try {
      const formData = new FormData();
      formData.set("certificate", file);
      formData.set("password", password);

      const response = await fetch("/api/sri/signature/upload", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as { error?: string; status?: string };
      if (!response.ok) {
        setState({ phase: "error", message: data.error ?? "No se pudo cargar el certificado." });
        return;
      }

      setPassword("");
      setFile(null);
      setState({
        phase: "success",
        message:
          data.status === "READY_FOR_TESTING"
            ? "Firma electrónica lista."
            : "Certificado cargado. Revisa el titular y vencimiento antes de emitir.",
      });
      router.refresh();
    } catch {
      setState({ phase: "error", message: "Error de red. Intenta nuevamente." });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors",
          dragOver
            ? "border-facturom-primary bg-facturom-primary-soft/40"
            : file
              ? "border-emerald-300 bg-emerald-50/50"
              : "border-slate-200 bg-slate-50/50 hover:border-facturom-primary/40 hover:bg-facturom-primary-soft/20",
        )}
      >
        {file ? (
          <>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <FileKey2 className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB</p>
            </div>
            <p className="text-xs text-facturom-primary">Haz clic para cambiar el archivo</p>
          </>
        ) : (
          <>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-facturom-primary-soft text-facturom-primary">
              <Upload className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-700">Arrastra tu certificado aquí</p>
              <p className="text-xs text-slate-500">o haz clic para seleccionar un archivo .p12 o .pfx</p>
            </div>
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED}
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          className="hidden"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-slate-600">
          Contraseña del certificado <span className="text-red-500">*</span>
        </label>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-facturom-primary focus:outline-none focus:ring-1 focus:ring-facturom-primary"
          autoComplete="off"
          placeholder="Ingresa la contraseña de tu certificado"
        />
        <p className="text-[11px] text-slate-400">
          Se cifra antes de guardarse y no vuelve a mostrarse.
        </p>
      </div>

      {state.phase === "error" && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
      {state.phase === "success" && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{state.message}</p>}

      <Button type="submit" disabled={state.phase === "loading"} className="w-full rounded-xl bg-facturom-primary text-white hover:bg-facturom-primary/90">
        {state.phase === "loading" ? "Guardando…" : "Guardar firma electrónica"}
      </Button>
    </form>
  );
}
