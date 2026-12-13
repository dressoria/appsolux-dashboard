import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/appsolux/layout/logout-button";
import { OnboardingBusinessForm } from "@/components/appsolux/onboarding/onboarding-business-form";
import { FacturomBrand } from "@/components/public/facturom-brand";
import { routes } from "@/config/routes";
import { requireAppUser } from "@/lib/auth/require-app-user";

export default async function OnboardingPage() {
  const user = await requireAppUser();

  if (user.tenant?.id) redirect(routes.facturacion);

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8"
      style={{ background: "linear-gradient(145deg, var(--facturom-primary-dark) 0%, #1a0a30 50%, var(--facturom-primary-dark) 100%)" }}
    >
      {/* Blobs */}
      <div
        className="pointer-events-none absolute -top-20 -left-20 h-[450px] w-[450px] rounded-full blur-[120px] opacity-20"
        style={{ background: "radial-gradient(circle, rgba(91,19,168,0.9), transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute top-1/4 right-0 h-[350px] w-[350px] rounded-full blur-[100px] opacity-15"
        style={{ background: "radial-gradient(circle, var(--facturom-accent), transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-10 left-1/3 h-[300px] w-[300px] rounded-full blur-[90px] opacity-10"
        style={{ background: "radial-gradient(circle, #FF0099, transparent 70%)" }}
      />

      <div className="relative z-10 w-full max-w-lg">
        {/* Top bar: logo + actions */}
        <div className="mb-5 flex items-center justify-between px-1">
          <Link href={routes.home} aria-label="Ir al inicio de Facturom">
            <FacturomBrand variant="white" imageClassName="h-9 w-auto" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href={`${routes.contacto}?servicio=acceso-empresa`}
              className="text-xs font-medium text-white/60 underline decoration-white/20 underline-offset-4 transition-colors hover:text-white/90"
            >
              Solicitar acceso a empresa
            </Link>
            <LogoutButton inverted />
          </div>
        </div>

        {/* Main card */}
        <section className="rounded-2xl border border-white/10 bg-white shadow-2xl shadow-black/30">
          <div className="px-6 pt-6 pb-2 sm:px-8 sm:pt-8">
            <h1 className="text-xl font-black tracking-tight text-gray-950 sm:text-2xl">
              Crea tu negocio
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Podrás completar la configuración fiscal después.
            </p>
          </div>

          <div className="px-6 pb-6 sm:px-8 sm:pb-8">
            <OnboardingBusinessForm defaultEmail={user.email} />
          </div>
        </section>

        <p className="mt-4 text-center text-xs text-white/40">
          © {new Date().getFullYear()} Facturom · facturom.com
        </p>
      </div>
    </main>
  );
}
