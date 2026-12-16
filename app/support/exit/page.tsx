import { SupportModeBar } from "@/components/appsolux/admin/support-mode-bar";
export default function SupportExitPage() {
  return <main className="mx-auto max-w-xl p-8 pt-24"><SupportModeBar force /><h1 className="text-2xl font-semibold">Operación fuera del alcance de soporte</h1><p className="mt-4">Utiliza la barra superior para salir. Las operaciones sensibles permanecen bloqueadas.</p></main>;
}
