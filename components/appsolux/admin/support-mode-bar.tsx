"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Shield, LogOut, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

type SupportSession = {
  id: string;
  adminEmail: string;
  tenantId: string;
  tenantName: string;
  reason: string;
  scope: string[];
  expiresAt: string;
  startedAt: string;
};

export function SupportModeBar({ force = false }: { force?: boolean } = {}) {
  const [session, setSession] = useState<SupportSession | null>(null);
  const [timeLeft, setTimeLeft] = useState("");
  const [isPending, startTransition] = useTransition();
  const activeRef = useRef(true);
  const hadSession = useRef(false);

  useEffect(() => {
    activeRef.current = true;

    async function poll() {
      try {
        const res = await fetch("/api/admin/support-sessions/active");
        const data = await res.json();
        if (!activeRef.current) return;
        if (data.ok && data.session) {
          hadSession.current = true;
          setSession(data.session);
        } else {
          if (hadSession.current && !force && window.location.pathname !== "/support/exit") window.location.assign("/support/exit");
          setSession(null);
        }
      } catch {
        // silently ignore
      }
    }

    const interval = setInterval(poll, 30_000);
    poll();
    return () => {
      activeRef.current = false;
      clearInterval(interval);
    };
  }, [force]);

  useEffect(() => {
    if (!session) return;

    function tick() {
      const diff = new Date(session!.expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft("Expirada");
        setSession(null);
        return;
      }
      const minutes = Math.floor(diff / 60_000);
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      setTimeLeft(hours > 0 ? `${hours}h ${mins}m` : `${mins}m`);
    }

    tick();
    const interval = setInterval(tick, 15_000);
    return () => clearInterval(interval);
  }, [session]);

  function handleEndSession() {
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/support-sessions/active", {
          method: "DELETE",
        });
        if (!response.ok) throw new Error("No se pudo cerrar la sesión.");
        setSession(null);
        window.location.assign("/admin/billing");
      } catch {
        // retry on next poll
      }
    });
  }

  if (!session && !force) return null;

  return (
    <div className="fixed top-0 right-0 left-0 z-[100] flex items-center justify-between gap-3 border-b-2 border-amber-400 bg-amber-50 px-4 py-2 text-sm shadow-sm">
      <div className="flex items-center gap-3">
        <Shield className="h-4 w-4 text-amber-700" />
        <span className="font-semibold text-amber-900">
          Modo soporte
        </span>
        <span className="text-amber-800">
          Empresa: <strong>{session?.tenantName ?? "Sesión finalizada"}</strong>
        </span>
        <span className="text-amber-700">
          Admin: {session?.adminEmail ?? "Administrador autenticado"}
        </span>
        <span className="hidden items-center gap-1 text-amber-700 sm:flex">
          <Clock className="h-3.5 w-3.5" />
          {timeLeft}
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleEndSession}
        disabled={isPending}
        className="border-amber-400 text-amber-800 hover:bg-amber-100"
      >
        <LogOut className="mr-1.5 h-3.5 w-3.5" />
        Salir del soporte
      </Button>
    </div>
  );
}
