"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";

export function LogoutButton({ inverted = false, clerkActive = true }: { inverted?: boolean; clerkActive?: boolean }) {
  return clerkActive ? <ClerkLogoutButton inverted={inverted} /> : <SessionLogoutButton inverted={inverted} />;
}
function SessionLogoutButton({ inverted }: { inverted: boolean }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} className={inverted ? "text-white" : "rounded-full border px-3 py-1 text-xs"} onClick={async () => { setBusy(true); try { const response = await fetch("/api/auth/logout", { method: "POST" }); if (!response.ok) throw new Error("No se pudo cerrar la sesión."); window.location.assign("/"); } catch { setBusy(false); } }}>{busy ? "Saliendo..." : "Cerrar sesión"}</button>;
}
function ClerkLogoutButton({ inverted }: { inverted: boolean }) {
  const { signOut } = useClerk();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setIsSubmitting(true);
    try {
      await signOut({ redirectUrl: "/" });
    } catch {
      setIsSubmitting(false);
    }
  }

  return (
    <button
      type="button"
      disabled={isSubmitting}
      onClick={handleLogout}
      className={inverted
        ? "rounded-full border border-white/20 bg-white/8 px-3 py-1 text-xs text-white/75 transition hover:bg-white/15 hover:text-white disabled:opacity-60"
        : "rounded-full border px-3 py-1 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"}
    >
      {isSubmitting ? "Saliendo..." : "Cerrar sesion"}
    </button>
  );
}
