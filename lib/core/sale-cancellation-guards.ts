import "@/lib/security/server-only";
import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";

export class CancellationGuardError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

export async function assertNoBlockingSriDocument(
  tenantId: string,
  saleId: string,
  transaction?: Prisma.TransactionClient,
): Promise<void> {
  const prisma = transaction ?? getPrismaClient();
  const sriDoc = await prisma.sriDocument.findFirst({
    where: {
      tenantId,
      sourceType: "BASIC_SALE",
      sourceId: saleId,
      // Even an unsigned draft can be queued while cancellation is requested.
      status: { notIn: ["REJECTED", "CANCELLED"] },
    },
    select: { id: true, status: true },
  });
  if (sriDoc) {
    if (sriDoc.status === "AUTHORIZED") {
      throw new CancellationGuardError(
        "Esta venta tiene una factura electrónica autorizada. Utilice la anulación SRI en su lugar.",
      );
    }
    throw new CancellationGuardError(
      "Esta venta tiene una factura electrónica en proceso de autorización. Espere a que sea autorizada o rechazada.",
    );
  }
}
