"use client";
import { useState } from "react";

/** Keep a request key through a failed/unknown response; success starts a new operation. */
export function createFinancialRequest(fetcher: typeof fetch = fetch) {
  const pending = new Map<string, string>();
  return async (url: string, options: RequestInit): Promise<Response> => {
    if (typeof options.body !== "string") throw new Error("La operación requiere datos JSON.");
    const body: unknown = JSON.parse(options.body);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Datos financieros inválidos.");
    const input = body as Record<string, unknown>;
    const identity = `${options.method ?? "POST"}:${url}:${options.body}`;
    const requestKey = input.requestKey ?? pending.get(identity) ?? crypto.randomUUID();
    if (typeof requestKey !== "string") throw new Error("Clave de operación inválida.");
    pending.set(identity, requestKey);
    const response = await fetcher(url, { ...options, body: JSON.stringify({ ...input, requestKey }) });
    if (response.ok) pending.delete(identity);
    return response;
  };
}

export function useFinancialRequest() {
  const [request] = useState(() => createFinancialRequest());
  return request;
}
