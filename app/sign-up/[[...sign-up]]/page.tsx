import { SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { FacturomBrand } from "@/components/public/facturom-brand";

const benefits = [
  "Factura, vende y controla tu negocio desde un solo lugar.",
  "Documentos SRI, POS, inventario y clientes conectados en Facturom.",
  "Prueba gratuita para empezar sin compromiso.",
  "Ruta clara para pasar a planes pagados cuando tu negocio crece.",
];

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen">
      <div
        className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex lg:w-[44%] xl:w-2/5 xl:p-12"
        style={{ background: `linear-gradient(145deg, var(--facturom-primary-dark) 0%, #2e0b52 58%, var(--facturom-primary-dark) 100%)` }}
      >
        <div
          className="pointer-events-none absolute top-0 left-0 h-[350px] w-[350px] rounded-full blur-[100px] opacity-20"
          style={{ background: `radial-gradient(circle, rgba(91,19,168,0.9), transparent 70%)` }}
        />
        <div
          className="pointer-events-none absolute bottom-0 right-0 h-[300px] w-[300px] rounded-full blur-[80px] opacity-15"
          style={{ background: `radial-gradient(circle, var(--facturom-accent), transparent 70%)` }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center">
            <FacturomBrand
              variant="white"
              imageClassName="h-11 w-auto"
              textClassName="text-[1.45rem]"
            />
          </Link>
          <Link href="/" className="flex items-center gap-1.5 text-xs text-gray-500 transition-colors hover:text-gray-300">
            <ArrowLeft size={13} />
            Volver al inicio
          </Link>
        </div>

        <div className="relative z-10 space-y-8">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-facturom-yellow">
              Empieza gratis
            </p>
            <h1 className="mb-4 text-3xl font-black leading-tight text-white xl:text-4xl">
              Factura, vende y controla
              <br />
              <span
                style={{
                  background: "linear-gradient(120deg, var(--facturom-primary-soft), var(--facturom-accent))",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                tu negocio desde un solo lugar.
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-gray-400">
              Documentos SRI, POS, inventario y clientes conectados en Facturom.
            </p>
          </div>

          <ul className="space-y-3">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-3 text-sm text-gray-300">
                <CheckCircle size={15} className="mt-0.5 shrink-0 text-facturom-primary-soft" />
                {benefit}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-3 text-xs">
            <Link href="/precios" className="rounded-full border border-white/10 px-3 py-1.5 text-gray-300 transition-colors hover:border-white/20 hover:text-white">
              Ver planes
            </Link>
            <Link href="/contacto" className="rounded-full border border-white/10 px-3 py-1.5 text-gray-300 transition-colors hover:border-white/20 hover:text-white">
              Contactar soporte
            </Link>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
            <Link href="/terminos-y-condiciones" className="underline transition-colors hover:text-gray-400">Términos</Link>
            <Link href="/politica-de-privacidad" className="underline transition-colors hover:text-gray-400">Privacidad</Link>
          </div>
        </div>

        <div className="relative z-10">
          <div className="mb-3 flex items-center gap-2">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-xs font-medium text-gray-600">facturom.com</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>
          <p className="text-center text-xs text-gray-700">Facturación electrónica para Ecuador · Cumplimiento SRI</p>
        </div>
      </div>

      <div className="flex w-full items-center justify-center bg-gray-50 px-5 py-12 lg:w-[56%] xl:w-3/5">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <Link href="/" className="mb-2 inline-flex items-center lg:hidden">
            <FacturomBrand imageClassName="h-10 w-auto" textClassName="text-[1.35rem]" />
          </Link>

          <div className="flex flex-wrap justify-center gap-3 text-xs text-gray-500 lg:hidden">
            <Link href="/precios">Ver planes</Link>
            <Link href="/contacto">Contactar soporte</Link>
          </div>

          <SignUp />

          <p className="max-w-sm text-center text-xs leading-relaxed text-gray-500">
            Al crear tu cuenta aceptas los{" "}
            <Link href="/terminos-y-condiciones" className="underline hover:text-gray-700">
              Términos y Condiciones
            </Link>{" "}
            y reconoces nuestra{" "}
            <Link href="/politica-de-privacidad" className="underline hover:text-gray-700">
              Política de Privacidad
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
