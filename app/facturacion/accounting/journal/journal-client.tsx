"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";

type JournalLine = {
  id: string;
  debit: string;
  credit: string;
  description: string | null;
  account: { id: string; code: string; name: string };
};

type JournalEntry = {
  id: string;
  number: string;
  updatedAt: string;
  date: string;
  description: string;
  status: string;
  sourceType: string;
  totalDebit: string;
  totalCredit: string;
  lines: JournalLine[];
};

type AccountOption = {
  id: string;
  code: string;
  name: string;
};

type DraftLine = {
  id?: string;
  accountId: string;
  description: string;
  debit: string;
  credit: string;
};

const emptyLine = (): DraftLine => ({
  accountId: "", description: "", debit: "", credit: "",
});

type Props = {
  accounts: AccountOption[];
  canWrite: boolean;
  initialEntries: JournalEntry[];
  totalPages: number;
  currentPage: number;
};

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Borrador", className: "bg-yellow-100 text-yellow-800" },
  POSTED: { label: "Contabilizado", className: "bg-green-100 text-green-800" },
  REVERSED: { label: "Reversado", className: "bg-red-100 text-red-800" },
};

export function JournalClient({
  initialEntries, totalPages, currentPage, accounts, canWrite,
}: Props) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [reversing, setReversing] = useState<JournalEntry | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [reverseDate, setReverseDate] = useState("");
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guayaquil",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date())
  );
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    emptyLine(), emptyLine(),
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const lock = useRef(false);

  const cents = (value: string) =>
    Math.round((Number(value) || 0) * 100);

  const debit = lines.reduce((sum, line) => sum + cents(line.debit), 0);
  const credit = lines.reduce((sum, line) => sum + cents(line.credit), 0);

  const valid = description.trim().length > 0 &&
    date.length > 0 &&
    debit > 0 && debit === credit &&
    lines.every(line =>
      line.accountId &&
      /^\d{0,10}(\.\d{1,2})?$/.test(line.debit) &&
      /^\d{0,10}(\.\d{1,2})?$/.test(line.credit) &&
      ((cents(line.debit) > 0 && cents(line.credit) === 0) ||
       (cents(line.credit) > 0 && cents(line.debit) === 0))
    );

  function updateLine(index: number, field: keyof DraftLine, value: string) {
    setLines(previous => previous.map((line, i) =>
      i === index ? { ...line, [field]: value } : line
    ));
  }

  async function request(url: string, body: unknown, method = "POST") {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || "No se pudo completar la operación.");
    }
    return data;
  }

  async function save() {
    if (!valid || !canWrite || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await request(
        editing
          ? `/api/accounting/journal/${editing.id}`
          : "/api/accounting/journal",
        {
        expectedUpdatedAt: editing?.updatedAt,
        date,
        description: description.trim(),
        lines: lines.map(line => ({
          ...line,
          debit: (cents(line.debit) / 100).toFixed(2),
          credit: (cents(line.credit) / 100).toFixed(2),
        })),
      }, editing ? "PATCH" : "POST");
      setShowForm(false);
      setEditing(null);
      setDescription("");
      setLines([emptyLine(), emptyLine()]);
      setSuccess(editing
        ? "Borrador actualizado correctamente."
        : "Asiento guardado como borrador.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }


  function today() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guayaquil",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  }

  function editEntry(entry: JournalEntry) {
    setEditing(entry);
    setReversing(null);
    setDate(entry.date.slice(0, 10));
    setDescription(entry.description);
    setLines(entry.lines.map(line => ({
      id: line.id,
      accountId: line.account.id,
      description: line.description ?? "",
      debit: Number(line.debit).toFixed(2),
      credit: Number(line.credit).toFixed(2),
    })));
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  async function confirmReversal() {
    if (!reversing || !reverseReason.trim() ||
        !reverseDate || !canWrite || lock.current) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await request(
        `/api/accounting/journal/${reversing.id}/reverse`,
        { date: reverseDate, reason: reverseReason.trim() },
      );

      setReversing(null);
      setReverseReason("");
      setSuccess("Asiento reversado correctamente.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al reversar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  async function postEntry(id: string) {
    if (!canWrite || lock.current) return;
    if (!window.confirm("¿Confirmas contabilizar este asiento?")) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await request(`/api/accounting/journal/${id}/post`, {});
      setSuccess("Asiento contabilizado correctamente.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al contabilizar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Página {currentPage} de {totalPages}
        </p>
        {canWrite && (
          <Button
            className="bg-[#FF0099] text-white hover:bg-[#D90082]"
            disabled={busy}
            onClick={() => {
              setEditing(null);
              setReversing(null);
              setDate(today());
              setDescription("");
              setLines([emptyLine(), emptyLine()]);
              setShowForm(true);
              setError("");
              setSuccess("");
            }}
          >
            Nuevo asiento
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {showForm && canWrite && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">
              {editing
                ? `Editar borrador ${editing.number}`
                : "Nuevo asiento contable"}
            </h2>
            {accounts.length === 0 && (
              <p className="text-sm text-amber-700">
                Configura primero un plan de cuentas activo con cuentas de movimiento.
              </p>
            )}
            <fieldset disabled={busy} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span>Fecha contable</span>
                  <Input type="date" value={date}
                    onChange={e => setDate(e.target.value)} />
                </label>
                <label className="space-y-1 text-sm">
                  <span>Concepto</span>
                  <Input value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Descripción del asiento" />
                </label>
              </div>
              {lines.map((line, index) => (
                <div key={index} className="grid gap-2 rounded-lg border p-3 lg:grid-cols-5">
                  <select
                    aria-label={`Cuenta de línea ${index + 1}`}
                    className="rounded-md border bg-background p-2 text-sm lg:col-span-2"
                    value={line.accountId}
                    onChange={e => updateLine(index, "accountId", e.target.value)}
                  >
                    <option value="">Seleccionar cuenta</option>
                    {accounts.map(account => (
                      <option key={account.id} value={account.id}>
                        {account.code} — {account.name}
                      </option>
                    ))}
                  </select>
                  <Input aria-label="Debe" type="number" min="0" step="0.01"
                    placeholder="Debe" value={line.debit}
                    onChange={e => updateLine(index, "debit", e.target.value)} />
                  <Input aria-label="Haber" type="number" min="0" step="0.01"
                    placeholder="Haber" value={line.credit}
                    onChange={e => updateLine(index, "credit", e.target.value)} />
                  <Button variant="outline" disabled={lines.length <= 2}
                    onClick={() => setLines(previous => previous.filter((_, i) => i !== index))}>
                    Quitar
                  </Button>
                  <Input className="lg:col-span-5"
                    placeholder="Descripción de la línea (opcional)"
                    value={line.description}
                    onChange={e => updateLine(index, "description", e.target.value)} />
                </div>
              ))}
              <Button variant="outline"
                disabled={lines.length >= 100}
                onClick={() => setLines(previous => [...previous, emptyLine()])}>
                + Añadir línea
              </Button>
            </fieldset>
            <div className="grid gap-3 rounded-lg bg-muted p-4 sm:grid-cols-3">
              <div>Debe: <strong>${(debit / 100).toFixed(2)}</strong></div>
              <div>Haber: <strong>${(credit / 100).toFixed(2)}</strong></div>
              <div>Diferencia: <strong>${(Math.abs(debit-credit) / 100).toFixed(2)}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy}
                onClick={() => setShowForm(false)}>Cancelar</Button>
              <Button
                className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                disabled={!valid || busy}
                onClick={save}>
                {busy ? "Guardando..." : "Guardar borrador"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {reversing && canWrite && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">
              Reversar asiento {reversing.number}
            </h2>
            <p className="text-sm text-muted-foreground">
              Se registrará un asiento inverso. El original
              permanecerá en el historial contable.
            </p>
            <label className="block space-y-1 text-sm">
              Fecha de reversión
              <Input type="date" value={reverseDate}
                disabled={busy}
                min={reversing.date.slice(0, 10)}
                onChange={e => setReverseDate(e.target.value)} />
            </label>
            <label className="block space-y-1 text-sm">
              Motivo de reversión
              <Input value={reverseReason}
                maxLength={500} disabled={busy}
                onChange={e => setReverseReason(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy}
                onClick={() => setReversing(null)}>
                Cancelar
              </Button>
              <Button variant="destructive"
                disabled={busy || !reverseReason.trim() || !reverseDate}
                onClick={confirmReversal}>
                Confirmar reversión
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {initialEntries.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No hay asientos contables registrados.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {initialEntries.map((entry) => {
            const status = STATUS_LABELS[entry.status] ?? { label: entry.status, className: "bg-gray-100" };
            return (
              <Card key={entry.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold">{entry.number}</span>
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.className}`}>
                          {status.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{entry.description}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(entry.date).toLocaleDateString("es-EC")} · {entry.sourceType}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p>D: {Number(entry.totalDebit).toFixed(2)}</p>
                      <p>C: {Number(entry.totalCredit).toFixed(2)}</p>
                    </div>
                  </div>

                  {canWrite && entry.status === "DRAFT" &&
                    entry.sourceType === "MANUAL" && (
                      <div className="mt-3 flex justify-end gap-2">
                        <Button size="sm" variant="outline"
                          disabled={busy}
                          onClick={() => editEntry(entry)}>
                          Editar
                        </Button>
                        <Button size="sm" disabled={busy || showForm}
                          onClick={() => postEntry(entry.id)}>
                          Contabilizar
                        </Button>
                      </div>
                  )}
                  {canWrite && entry.status === "POSTED" &&
                    entry.sourceType === "MANUAL" && (
                      <div className="mt-3 flex justify-end">
                        <Button size="sm" variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setShowForm(false);
                            setEditing(null);
                            setReversing(entry);
                            setReverseDate(today());
                            setReverseReason("");
                            setError("");
                            setSuccess("");
                          }}>
                          Reversar
                        </Button>
                      </div>
                  )}
                  <table className="mt-3 w-full text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-1 text-left">Cuenta</th>
                        <th className="pb-1 text-left">Descripción</th>
                        <th className="pb-1 text-right">Débito</th>
                        <th className="pb-1 text-right">Crédito</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entry.lines.map((line) => (
                        <tr key={line.id} className="border-b last:border-0">
                          <td className="py-1 font-mono">{line.account.code} {line.account.name}</td>
                          <td className="py-1 text-muted-foreground">{line.description ?? ""}</td>
                          <td className="py-1 text-right">{Number(line.debit).toFixed(2)}</td>
                          <td className="py-1 text-right">{Number(line.credit).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
