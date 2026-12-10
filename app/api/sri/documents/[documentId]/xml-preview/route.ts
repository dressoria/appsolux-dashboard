import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { getPrismaClient } from "@/lib/db/prisma";
import { buildUnsignedSriInvoiceXmlPreview } from "@/lib/core/sri-xml";
import { buildUnsignedSriCreditNoteXml } from "@/lib/core/sri-credit-note-xml";
import { buildUnsignedSriDebitNoteXml } from "@/lib/core/sri-debit-note-xml";
import { buildSettlementXml } from "@/lib/core/purchase-settlement-xml";
import { buildWithholdingXml } from "@/lib/core/purchase-withholding-xml";
import { buildUnsignedSriRemissionGuideXml } from "@/lib/core/sri-remission-guide-xml";
import { buildSriDocumentDisplayNumber } from "@/lib/core/sri-xml";

type RouteParams = { params: Promise<{ documentId: string }> };

export async function POST(_req: NextRequest, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Sesion requerida." }, { status: 401 });

  const tenant = await getCurrentTenant(user);
  const { documentId } = await params;

  const prisma = getPrismaClient();

  const doc = await prisma.sriDocument.findFirst({
    where: { id: documentId, tenantId: tenant.id },
    include: {
      establishment: true,
      issuePoint: true,
      lines: { orderBy: { createdAt: "asc" } },
      withholdingLines: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!doc) {
    return NextResponse.json(
      { error: "Comprobante no encontrado." },
      { status: 404 },
    );
  }

  if (doc.status !== "DRAFT" && doc.status !== "READY_FOR_TESTING") {
    return NextResponse.json(
      {
        error:
          "Solo se puede generar vista previa de comprobantes en estado borrador.",
      },
      { status: 422 },
    );
  }

  const [profile, sequence, company, sale] = await Promise.all([
    prisma.sriTaxpayerProfile.findUnique({ where: { tenantId: tenant.id } }),
    prisma.sriDocumentSequence.findFirst({
      where: {
        tenantId: tenant.id,
        establishmentId: doc.establishmentId,
        issuePointId: doc.issuePointId,
        documentType: doc.documentType,
        isActive: true,
      },
    }),
    prisma.tenant.findUnique({ where: { id: tenant.id } }),
    doc.sourceType === "BASIC_SALE" && doc.sourceId
      ? prisma.lightweightSale.findFirst({
          where: { id: doc.sourceId, tenantId: tenant.id },
          include: {
            customer: true,
            payments: { orderBy: { createdAt: "asc" }, take: 1 },
          },
        })
      : null,
  ]);

  if (!profile) {
    return NextResponse.json(
      { error: "Perfil SRI no configurado." },
      { status: 422 },
    );
  }

  const sequentialNumber = doc.sequentialNumber ?? sequence?.currentNumber ?? 1;

  const profileInput = {
    legalName: profile.legalName,
    tradeName: profile.tradeName,
    ruc: profile.ruc,
    environment: profile.environment,
    accountingRequired: profile.accountingRequired,
    taxRegimeCode: profile.taxRegimeCode,
    contribuyenteRimpe: profile.contribuyenteRimpe,
    dirMatriz: profile.dirMatriz,
    companyEmail: company?.contactEmail,
    companyPhone: company?.phone,
  };

  const linesInput = doc.lines.map((l) => ({
    itemName: l.itemName,
    itemCode: l.itemCode,
    quantity: l.quantity.toString(),
    unitPrice: l.unitPrice.toString(),
    discountAmount: l.discountAmount.toString(),
    subtotal: l.subtotal.toString(),
    taxRate: l.taxRate.toString(),
    taxAmount: l.taxAmount.toString(),
    taxCategory: l.taxCategory as "TAXABLE" | "ZERO" | "NON_OBJECT" | "EXEMPT" | null,
  }));

  let result: { xml: string; displayNumber: string; warnings: string[]; missingFields: string[]; accessKey: string | null; numberingPersisted: boolean };

  if (doc.documentType === "CREDIT_NOTE") {
    const sourceInvoice = doc.sourceType === "SALES_CREDIT_NOTE" && doc.sourceId
      ? await prisma.salesCreditNote.findFirst({
          where: { id: doc.sourceId, tenantId: tenant.id },
          include: { sourceSriDocument: { select: { sequentialNumber: true, issuedAt: true, establishment: { select: { code: true } }, issuePoint: { select: { code: true } } } } },
        })
      : null;

    const srcSriDoc = sourceInvoice?.sourceSriDocument;
    const srcDisplayNumber = srcSriDoc?.sequentialNumber != null
      ? `${srcSriDoc.establishment.code}-${srcSriDoc.issuePoint.code}-${String(srcSriDoc.sequentialNumber).padStart(9, "0")}`
      : "???-???-?????????";

    result = buildUnsignedSriCreditNoteXml({
      documentId,
      persistedAccessKey: doc.accessKey,
      profile: profileInput,
      establishment: { code: doc.establishment.code, name: doc.establishment.name, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      sourceInvoice: {
        displayNumber: srcDisplayNumber,
        issuedAt: srcSriDoc?.issuedAt ?? doc.createdAt,
      },
      document: {
        customerName: doc.customerName ?? "Consumidor Final",
        customerIdentification: doc.customerIdentification,
        customerIdentificationType: doc.customerIdentificationType,
        customerEmail: doc.customerEmail,
        reason: sourceInvoice?.reason ?? "Devolución",
        subtotal: doc.subtotal.toString(),
        taxTotal: doc.taxTotal.toString(),
        grandTotal: doc.grandTotal.toString(),
        issuedAt: doc.issuedAt,
        createdAt: doc.createdAt,
      },
      lines: linesInput,
    });
  } else if (doc.documentType === "DEBIT_NOTE") {
    const sourceNote = doc.sourceType === "SALES_DEBIT_NOTE" && doc.sourceId
      ? await prisma.salesDebitNote.findFirst({
          where: { id: doc.sourceId, tenantId: tenant.id },
          include: {
            reasons: true,
            sourceSriDocument: {
              select: { sequentialNumber: true, issuedAt: true, establishment: { select: { code: true } }, issuePoint: { select: { code: true } } },
            },
          },
        })
      : null;

    const srcSriDoc = sourceNote?.sourceSriDocument;
    const srcDisplayNumber = srcSriDoc?.sequentialNumber != null
      ? `${srcSriDoc.establishment.code}-${srcSriDoc.issuePoint.code}-${String(srcSriDoc.sequentialNumber).padStart(9, "0")}`
      : "???-???-?????????";

    result = buildUnsignedSriDebitNoteXml({
      documentId,
      persistedAccessKey: doc.accessKey,
      profile: profileInput,
      establishment: { code: doc.establishment.code, name: doc.establishment.name, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      sourceInvoice: {
        displayNumber: srcDisplayNumber,
        issuedAt: srcSriDoc?.issuedAt ?? doc.createdAt,
      },
      document: {
        customerName: doc.customerName ?? "Consumidor Final",
        customerIdentification: doc.customerIdentification,
        customerIdentificationType: doc.customerIdentificationType,
        customerEmail: doc.customerEmail,
        subtotal: doc.subtotal.toString(),
        taxTotal: doc.taxTotal.toString(),
        grandTotal: doc.grandTotal.toString(),
        issuedAt: doc.issuedAt,
        createdAt: doc.createdAt,
      },
      reasons: (sourceNote?.reasons ?? []).map((r) => ({
        description: r.description,
        amount: r.amount.toString(),
        taxRate: r.taxRate.toString(),
        taxAmount: r.taxAmount.toString(),
      })),
    });
  } else if (doc.documentType === "PURCHASE_SETTLEMENT") {
    const displayNumber = buildSriDocumentDisplayNumber(
      doc.establishment.code,
      doc.issuePoint.code,
      sequentialNumber,
    );
    const accessKey = doc.accessKey ?? "";

    const xmlResult = buildSettlementXml({
      documentId,
      accessKey,
      profile: profileInput,
      establishment: { code: doc.establishment.code, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      issuedAt: doc.issuedAt ?? doc.createdAt,
      supplier: {
        name: doc.customerName ?? "",
        identification: doc.customerIdentification ?? "",
        identificationType: doc.customerIdentificationType as "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null,
      },
      lines: doc.lines.map((l) => ({
        description: l.itemName,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        discountAmount: Number(l.discountAmount),
        subtotal: Number(l.subtotal),
        taxRate: Number(l.taxRate),
        taxAmount: Number(l.taxAmount),
      })),
      subtotal: Number(doc.subtotal),
      discountTotal: Number(doc.discountTotal),
      taxTotal: Number(doc.taxTotal),
      grandTotal: Number(doc.grandTotal),
      sriPaymentCode: doc.sriPaymentCode ?? "01",
    });

    result = {
      xml: xmlResult,
      displayNumber,
      warnings: [],
      missingFields: [],
      accessKey,
      numberingPersisted: doc.sequentialNumber != null,
    };
  } else if (doc.documentType === "WITHHOLDING") {
    const displayNumber = buildSriDocumentDisplayNumber(
      doc.establishment.code,
      doc.issuePoint.code,
      sequentialNumber,
    );
    const accessKey = doc.accessKey ?? "";

    const xmlResult = buildWithholdingXml({
      documentId,
      accessKey,
      profile: profileInput,
      establishment: { code: doc.establishment.code, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      issuedAt: doc.issuedAt ?? doc.createdAt,
      supplier: {
        name: doc.customerName ?? "",
        identification: doc.customerIdentification ?? "",
        identificationType: doc.customerIdentificationType as "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null,
      },
      fiscalPeriod: (() => {
        const d = doc.issuedAt ?? doc.createdAt;
        return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
      })(),
      lines: doc.withholdingLines.map((wl) => ({
        taxType: wl.taxType as "RENTA" | "IVA",
        code: wl.code,
        taxBase: Number(wl.taxBase),
        percentage: Number(wl.percentage),
        retainedAmount: Number(wl.retainedAmount),
        purchaseDocumentNumber: wl.purchaseDocumentNumber,
        purchaseDocumentDate: wl.purchaseDocumentDate,
      })),
    });

    result = {
      xml: xmlResult,
      displayNumber,
      warnings: [],
      missingFields: [],
      accessKey,
      numberingPersisted: doc.sequentialNumber != null,
    };
  } else if (doc.documentType === "REFERRAL_GUIDE") {
    result = buildUnsignedSriRemissionGuideXml({
      documentId,
      persistedAccessKey: doc.accessKey,
      profile: { ...profileInput, specialTaxpayerNumber: null },
      establishment: { code: doc.establishment.code, name: doc.establishment.name, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      departureAddress: doc.establishment.address,
      transporter: {
        name: doc.customerName ?? "",
        identification: doc.customerIdentification ?? "",
        identificationType: doc.customerIdentificationType as "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null,
        licensePlate: "",
      },
      transportStartDate: doc.issuedAt ?? doc.createdAt,
      transportEndDate: doc.issuedAt ?? doc.createdAt,
      issuedAt: doc.issuedAt ?? doc.createdAt,
      recipients: [],
    });
  } else {
    result = buildUnsignedSriInvoiceXmlPreview({
      documentId,
      persistedAccessKey: doc.accessKey,
      profile: profileInput,
      establishment: { code: doc.establishment.code, name: doc.establishment.name, address: doc.establishment.address },
      issuePoint: { code: doc.issuePoint.code },
      sequentialNumber,
      document: {
        documentType: doc.documentType,
        customerName: doc.customerName,
        customerIdentification: doc.customerIdentification,
        customerIdentificationType: doc.customerIdentificationType,
        customerEmail: doc.customerEmail,
        customerPhone: doc.customerPhone,
        customerAddress: sale?.customer?.address,
        commercialPaymentMethod: doc.commercialPaymentMethod ?? sale?.payments[0]?.method,
        subtotal: doc.subtotal.toString(),
        taxTotal: doc.taxTotal.toString(),
        discountTotal: doc.discountTotal.toString(),
        grandTotal: doc.grandTotal.toString(),
        sriPaymentCode: doc.sriPaymentCode ?? undefined,
        issuedAt: doc.issuedAt,
        createdAt: doc.createdAt,
      },
      lines: linesInput,
    });
  }

  return NextResponse.json({
    xml: result.xml,
    displayNumber: result.displayNumber,
    warnings: result.warnings,
    missingFields: result.missingFields,
    accessKey: result.accessKey,
    numberingPersisted: result.numberingPersisted,
    status: doc.status,
  });
}
