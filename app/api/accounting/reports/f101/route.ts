import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getF101Report, getHomologationStatus } from "@/lib/core/accounting-tax-homologation";
import { ECUADOR_F101_MAPPINGS } from "@/lib/core/accounting-ecuador-seed";

const CASILLERO_DESCRIPTIONS: Record<string, string> = {
  "311": "Efectivo y equivalentes",
  "312": "Activos financieros (valor razonable, disponibles para venta, mantenidos al vencimiento)",
  "313": "Cuentas por cobrar clientes relacionados",
  "315": "Cuentas por cobrar clientes no relacionados",
  "317": "Otras cuentas por cobrar relacionadas",
  "319": "Otras cuentas por cobrar",
  "321": "(-) Provisión cuentas incobrables",
  "323": "Crédito tributario a favor (IVA)",
  "324": "Crédito tributario a favor (I.R.)",
  "325": "Inventarios materia prima / repuestos / otros",
  "326": "Inventarios productos en proceso / obras en construcción",
  "327": "Inventarios suministros / materiales",
  "328": "Inventarios productos terminados / mercadería",
  "329": "Mercaderías en tránsito",
  "330": "Obras terminadas",
  "331": "Servicios y otros pagos anticipados",
  "332": "Otros activos corrientes",
  "341": "Edificios",
  "342": "Naves, aeronaves, barcazas y similares",
  "343": "Muebles y enseres",
  "344": "Maquinaria, equipo, instalaciones",
  "345": "Equipo de computación",
  "346": "Vehículos, equipo de transporte",
  "347": "Otros PPE, biológicos, exploración",
  "348": "(-) Depreciación acumulada PPE",
  "349": "Terrenos",
  "350": "Construcciones en curso",
  "371": "Plusvalías, marcas, patentes",
  "375": "Activos exploración intangible",
  "377": "Otros intangibles",
  "378": "(-) Amortización / deterioro intangibles",
  "381": "Inversiones subsidiarias / asociadas",
  "382": "Inversiones financieras NC",
  "383": "Documentos y CxC NC",
  "391": "(-) Provisión CxC NC",
  "392": "Activos por impuestos diferidos / otros NC",
  "399": "Total activos",
  "411": "CxP locales corrientes",
  "412": "CxP exterior corrientes",
  "415": "Obligaciones financieras locales corrientes",
  "416": "Obligaciones financieras exterior corrientes",
  "417": "Otros pasivos financieros",
  "419": "CxP diversas relacionadas / anticipos clientes",
  "421": "Obligaciones tributarias y sociales corrientes",
  "423": "Impuesto renta por pagar del ejercicio",
  "424": "Participación trabajadores por pagar",
  "427": "Porción corriente obligaciones emitidas",
  "428": "Provisiones corrientes",
  "441": "CxP locales no corrientes",
  "442": "CxP exterior no corrientes",
  "445": "Obligaciones financieras locales NC",
  "446": "Obligaciones financieras exterior NC",
  "449": "CxP diversas relacionadas NC / anticipos clientes NC",
  "450": "CxP diversas exterior NC",
  "455": "Obligaciones emitidas NC",
  "456": "Jubilación patronal NC",
  "457": "Otros beneficios empleados NC",
  "458": "Otras provisiones NC",
  "479": "Pasivo diferido",
  "489": "Otros pasivos NC",
  "501": "Capital suscrito o asignado",
  "503": "(-) Capital suscrito no pagado / acciones en tesorería",
  "505": "Aportes socios futura capitalización",
  "507": "Reserva legal",
  "509": "Prima emisión, reservas, ORI, NIIF adopción",
  "513": "Ganancias acumuladas",
  "515": "(-) Pérdidas acumuladas",
  "517": "Ganancia neta del periodo",
  "519": "(-) Pérdida neta del periodo",
  "601": "Ingresos actividades ordinarias",
  "605": "Intereses",
  "606": "Regalías, biológicos, inversiones, otros",
  "608": "Dividendos",
  "701": "Inv. inicial bienes no producidos",
  "702": "Compras netas locales bienes no producidos",
  "703": "Importaciones bienes no producidos",
  "705": "(-) Inv. final bienes no producidos",
  "706": "Inv. inicial materia prima",
  "707": "Compras netas locales materia prima",
  "708": "Importaciones materia prima",
  "709": "(-) Inv. final materia prima",
  "710": "Inv. inicial productos en proceso",
  "711": "(-) Inv. final productos en proceso",
  "712": "Inv. inicial productos terminados",
  "713": "(-) Inv. final productos terminados",
  "715": "Sueldos MOD / MOI",
  "716": "Sueldos administración / ventas",
  "718": "Beneficios sociales e indemnizaciones",
  "720": "Aportes seguridad social",
  "722": "Honorarios, comisiones, dietas PN",
  "724": "Honorarios extranjeros",
  "725": "Arrendamiento operativo",
  "727": "Mantenimiento y reparaciones (producción)",
  "728": "Mantenimiento y reparaciones (admin/ventas)",
  "730": "Combustibles y lubricantes",
  "732": "Promoción y publicidad",
  "733": "Suministros materiales y repuestos (producción)",
  "736": "Transporte",
  "737": "Planes de beneficios empleados (producción)",
  "738": "Planes de beneficios empleados (admin/ventas)",
  "742": "Deterioro instrumentos financieros / CxC",
  "744": "Deterioro intangibles / otros, garantías, reestructuración",
  "750": "Comisiones (admin/ventas/financieras)",
  "754": "Intereses financieros",
  "770": "Otros gastos financieros / VNR / pérdidas inversiones",
  "772": "Seguros y reaseguros",
  "775": "Gastos de gestión",
  "776": "Impuestos, contribuciones y otros",
  "778": "Gastos de viaje",
  "781": "Depreciación PPE producción",
  "782": "Depreciación / deterioro PPE admin/ventas",
  "786": "Amortización intangibles / otros",
  "788": "Agua, energía, telecomunicaciones",
  "790": "Remuneraciones trabajadores autónomos / notarios",
};

function buildCasilleroMappings() {
  return Object.entries(ECUADOR_F101_MAPPINGS).map(([casillero, codes]) => ({
    casillero,
    description: CASILLERO_DESCRIPTIONS[casillero] ?? `Casillero ${casillero}`,
    superciasCodes: codes,
  }));
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const plan = await getActivePlan(tenant.id);
  if (!plan) return NextResponse.json({ error: "No hay plan activo." }, { status: 404 });

  const sp = req.nextUrl.searchParams;
  const mode = sp.get("mode");
  const mappings = buildCasilleroMappings();

  if (mode === "status") {
    const status = await getHomologationStatus(tenant.id, plan.id, mappings);
    return NextResponse.json(status);
  }

  const dateTo = sp.get("dateTo");
  try {
    if (dateTo) parseAccountingReportDate(dateTo, true);

  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Fechas inválidas.",
    }, { status: 400 });
  }

  if (!dateTo) return NextResponse.json({ error: "Parámetro requerido: dateTo." }, { status: 400 });

  const rows = await getF101Report(tenant.id, plan.id, parseAccountingReportDate(dateTo, true), mappings);
  return NextResponse.json({ rows, planId: plan.id });
}
