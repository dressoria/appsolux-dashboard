import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getLegalOperator, missingLegalOperatorFields } from "../lib/legal/config";
import { legalDocuments } from "../lib/legal/catalog";
import { prepareLegalDraft, approveLegalDraft, publishLegalRelease } from "../lib/legal/publication";
import type { LegalApproval } from "../lib/legal/publication";
import { getPrismaClient } from "../lib/db/prisma";
const args = process.argv.slice(2);
const option = (name: string) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
async function main() {
  const action = args[0] ?? "check";
  if (action === "check") { console.log({ missing: missingLegalOperatorFields(), message: "No se modificó la base. Completar identidad y revisión antes de publicar." }); return; }
  if (action === "prepare") {
    const operator = getLegalOperator();
    const contents: Record<string, string> = {};
    for (const doc of legalDocuments) {
      const draftsDir = resolve("docs/legal/drafts");
      const filePath = resolve(draftsDir, `${doc.type}.md`);
      if (!filePath.startsWith(draftsDir)) throw new Error(`Ruta no permitida: ${doc.type}`);
      let text = await readFile(filePath, "utf8");
      for (const [key, value] of Object.entries(operator)) if (value) text = text.replaceAll(`{{${key}}}`, value);
      contents[doc.type] = text;
    }
    const release = await prepareLegalDraft({ version: option("--version") ?? "", effectiveAt: new Date(operator.effectiveDate), contents });
    console.log({ id: release.id, hash: release.hash, status: release.status, missing: missingLegalOperatorFields() });
  } else if (action === "approve") {
    const review = JSON.parse(await readFile(option("--review-file") ?? "", "utf8"));
    const mode = option("--approval-mode") ?? (option("--lawyer-reference") ? "legal-review" : "");
    let approval: LegalApproval;
    if (mode === "legal-review") {
      approval = { mode: "legal-review", lawyerReference: option("--lawyer-reference") ?? "" };
    } else if (mode === "representative") {
      approval = { mode: "representative-approval", approverName: option("--approver-name") ?? "", approverEmail: option("--approver-email") ?? "", evidence: option("--approver-evidence") ?? "Aprobación expresa del representante autorizado" };
    } else {
      throw new Error("Especificar --lawyer-reference (revisión jurídica) o --approval-mode representative (aprobación del representante).");
    }
    const release = await approveLegalDraft(option("--id") ?? "", option("--hash") ?? "", approval, review);
    console.log({ id: release.id, hash: release.hash, status: release.status });
  } else if (action === "publish") {
    if (!args.includes("--publish-reviewed-contracts")) throw new Error("Publicación requiere --publish-reviewed-contracts y el hash revisado.");
    const release = await publishLegalRelease(option("--id") ?? "", option("--hash") ?? "");
    console.log({ id: release.id, hash: release.hash, status: release.status });
  } else if (action === "purge-expired-technical") {
    if (!args.includes("--apply")) { console.log({ dryRun: true, count: await getPrismaClient().legalAcceptanceTechnicalEvidence.count({ where: { expiresAt: { lte: new Date() } } }) }); return; }
    console.log(await getPrismaClient().legalAcceptanceTechnicalEvidence.deleteMany({ where: { expiresAt: { lte: new Date() } } }));
  } else throw new Error("Acción desconocida.");
}
main().catch(() => { console.error("No se completó la operación legal. Revisa parámetros, configuración y estado del borrador."); process.exitCode = 1; }).finally(async () => { if (process.env.DATABASE_URL) await getPrismaClient().$disconnect(); });
