"use client";

import { Card, CardContent } from "@/components/ui/card";
import { AccountingAction } from "../accounting-action";

type TaxMapping = {
  id: string;
  withholdingCode: {
    id: string;
    code: string;
    description: string;
    taxType: string;
  };
  assetAccount: { id: string; code: string; name: string } | null;
  liabilityAccount: { id: string; code: string; name: string } | null;
  expenseAccount: { id: string; code: string; name: string } | null;
};

type Props = {
  canWrite: boolean;
  accounts: Array<{
    id: string;
    code: string;
    name: string;
    rootType: string;
  }>;
  initialMappings: TaxMapping[];
};

export function TaxCodesClient({ initialMappings, accounts, canWrite }: Props) {
  const ivaMappings = initialMappings.filter((m) => m.withholdingCode.taxType === "IVA");
  const rentaMappings = initialMappings.filter((m) => m.withholdingCode.taxType === "RENTA");

  function renderTable(mappings: TaxMapping[], title: string) {
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-3 py-3 text-left font-medium">Código</th>
                  <th className="px-3 py-3 text-left font-medium">Descripción</th>
                  <th className="px-3 py-3 text-left font-medium">Activo</th>
                  <th className="px-3 py-3 text-left font-medium">Pasivo</th>
                  <th className="px-3 py-3 text-left font-medium">Gasto</th>
                  {canWrite && <th className="px-3 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {mappings.length === 0 ? (
                  <tr>
                    <td colSpan={canWrite ? 6 : 5} className="px-3 py-6 text-center text-muted-foreground">
                      No hay códigos configurados. Configura los códigos de retención primero.
                    </td>
                  </tr>
                ) : (
                  mappings.map((m) => (
                    <tr key={m.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-3 py-2 font-mono text-xs">{m.withholdingCode.code}</td>
                      <td className="px-3 py-2 text-xs">{m.withholdingCode.description}</td>
                      <td className="px-3 py-2 text-xs">
                        {m.assetAccount ? `${m.assetAccount.code} ${m.assetAccount.name}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {m.liabilityAccount ? `${m.liabilityAccount.code} ${m.liabilityAccount.name}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {m.expenseAccount ? `${m.expenseAccount.code} ${m.expenseAccount.name}` : "—"}
                      </td>
                      {canWrite && (
                        <td className="px-3 py-2 text-right">
                          <AccountingAction
                            title="Configurar"
                            endpoint="/api/accounting/parameters/tax-withholdings"
                            initial={{
                              withholdingCodeId: m.withholdingCode.id,
                              assetAccountId: m.assetAccount?.id ?? "",
                              liabilityAccountId: m.liabilityAccount?.id ?? "",
                              expenseAccountId: m.expenseAccount?.id ?? "",
                            }}
                            fields={[
                              { key: "withholdingCodeId",
                                label: "Código de retención", required: true,
                                options: [{
                                  value: m.withholdingCode.id,
                                  label: `${m.withholdingCode.code} — ${m.withholdingCode.description}`,
                                }] },
                              ...[
                                { key: "assetAccountId", label: "Cuenta de activo", root: "ASSET" },
                                { key: "liabilityAccountId", label: "Cuenta de pasivo", root: "LIABILITY" },
                                { key: "expenseAccountId", label: "Cuenta de gasto", root: "COST_EXPENSE" },
                              ].map(f => ({
                                key: f.key,
                                label: f.label,
                                options: accounts.filter(a => a.rootType === f.root)
                                  .map(a => ({ value: a.id, label: `${a.code} — ${a.name}` })),
                              })),
                            ]}/>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {renderTable(ivaMappings, "Retenciones IVA")}
      {renderTable(rentaMappings, "Retenciones Renta")}
    </div>
  );
}
