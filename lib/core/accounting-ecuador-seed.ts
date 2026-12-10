/**
 * Catálogo contable Ecuador — NIIF (Supercias)
 * Fuente: Superintendencia de Compañías, Valores y Seguros
 * https://www.supercias.gob.ec/bd_supercias/formularios/Formularios%20e%20Instructivos/PLAN%20DE%20CUENTAS.pdf
 * Consulta: 2026-12-07
 */

export type SeedAccount = {
  code: string;
  name: string;
  superciaCode: string;
  rootType: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "COST_EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  isGroup: boolean;
  allowsPosting: boolean;
  f101Code: string | null;
  origin: "OFFICIAL" | "AUXILIARY";
  signPresentation: "P" | "N" | "D";
  financialStatementType: 1 | 2 | 3 | 5;
};

export const CATALOG_VERSION = "SUPERCIAS-NIIF-2026";
export const CATALOG_SOURCE = "SUPERCIAS_NIIF_EC";

// ─── 1. ACTIVO ─────────────────────────────────────────────────────────────────

const ACTIVO: SeedAccount[] = [
  { code: "1", name: "ACTIVO", superciaCode: "1", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: "399", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.01 ACTIVO CORRIENTE
  { code: "1.01", name: "ACTIVO CORRIENTE", superciaCode: "101", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.01.01 EFECTIVO Y EQUIVALENTES
  { code: "1.01.01", name: "EFECTIVO Y EQUIVALENTES AL EFECTIVO", superciaCode: "10101", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "311", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  // Auxiliary sub-accounts under efectivo
  { code: "1.01.01.01", name: "CAJA GENERAL", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "311", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.01.02", name: "CAJA CHICA", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "311", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.01.03", name: "BANCOS", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "311", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.01.04", name: "FONDOS EN TRÁNSITO", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "311", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },

  // 1.01.02 ACTIVOS FINANCIEROS
  { code: "1.01.02", name: "ACTIVOS FINANCIEROS", superciaCode: "10102", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.01.02.01", name: "ACTIVOS FINANCIEROS A VALOR RAZONABLE CON CAMBIOS EN RESULTADOS", superciaCode: "1010201", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "312", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.02", name: "ACTIVOS FINANCIEROS DISPONIBLES PARA LA VENTA", superciaCode: "1010202", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "312", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.03", name: "ACTIVOS FINANCIEROS MANTENIDOS HASTA EL VENCIMIENTO", superciaCode: "1010203", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "312", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.04", name: "(-) PROVISIÓN POR DETERIORO", superciaCode: "1010204", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "312", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.01.02.05", name: "DOCUMENTOS Y CUENTAS POR COBRAR CLIENTES NO RELACIONADOS", superciaCode: "1010205", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.05.01", name: "DE ACTIVIDADES ORDINARIAS QUE GENEREN INTERESES", superciaCode: "101020501", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "315", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.05.02", name: "DE ACTIVIDADES ORDINARIAS QUE NO GENEREN INTERESES", superciaCode: "101020502", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "315", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.06", name: "DOCUMENTOS Y CUENTAS POR COBRAR CLIENTES RELACIONADOS", superciaCode: "1010206", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "313", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.07", name: "OTRAS CUENTAS POR COBRAR RELACIONADAS", superciaCode: "1010207", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "317", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.08", name: "OTRAS CUENTAS POR COBRAR", superciaCode: "1010208", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "319", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.02.09", name: "(-) PROVISIÓN CUENTAS INCOBRABLES Y DETERIORO", superciaCode: "1010209", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "321", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.01.03 INVENTARIOS
  { code: "1.01.03", name: "INVENTARIOS", superciaCode: "10103", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.01.03.01", name: "INVENTARIOS DE MATERIA PRIMA", superciaCode: "1010301", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "325", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.02", name: "INVENTARIOS DE PRODUCTOS EN PROCESO", superciaCode: "1010302", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "326", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.03", name: "INVENTARIOS DE SUMINISTROS O MATERIALES A SER CONSUMIDOS EN EL PROCESO DE PRODUCCIÓN", superciaCode: "1010303", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "327", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.04", name: "INVENTARIOS DE SUMINISTROS O MATERIALES A SER CONSUMIDOS EN LA PRESTACIÓN DE SERVICIO", superciaCode: "1010304", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "327", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.05", name: "INVENTARIOS DE PRODUCTOS TERMINADOS Y MERCADERÍA EN ALMACÉN - PRODUCIDO POR LA COMPAÑÍA", superciaCode: "1010305", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "328", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.06", name: "INVENTARIOS DE PRODUCTOS TERMINADOS Y MERCADERÍA EN ALMACÉN - COMPRADO DE TERCEROS", superciaCode: "1010306", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "328", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.07", name: "MERCADERÍAS EN TRÁNSITO", superciaCode: "1010307", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "329", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.08", name: "OBRAS EN CONSTRUCCIÓN", superciaCode: "1010308", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "326", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.09", name: "OBRAS TERMINADAS", superciaCode: "1010309", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "330", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.10", name: "MATERIALES O BIENES PARA LA CONSTRUCCIÓN", superciaCode: "1010310", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "332", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.11", name: "INVENTARIOS REPUESTOS, HERRAMIENTAS Y ACCESORIOS", superciaCode: "1010311", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "325", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.12", name: "OTROS INVENTARIOS", superciaCode: "1010312", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "325", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.03.13", name: "(-) PROVISIÓN POR VALOR NETO DE REALIZACIÓN Y OTRAS PÉRDIDAS EN EL INVENTARIO", superciaCode: "1010313", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.01.04 SERVICIOS Y OTROS PAGOS ANTICIPADOS
  { code: "1.01.04", name: "SERVICIOS Y OTROS PAGOS ANTICIPADOS", superciaCode: "10104", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.04.01", name: "SEGUROS PAGADOS POR ANTICIPADO", superciaCode: "1010401", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "331", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.04.02", name: "ARRIENDOS PAGADOS POR ANTICIPADO", superciaCode: "1010402", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "331", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.04.03", name: "ANTICIPOS A PROVEEDORES", superciaCode: "1010403", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "331", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.04.04", name: "OTROS ANTICIPOS ENTREGADOS", superciaCode: "1010404", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "331", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.01.05 ACTIVOS POR IMPUESTOS CORRIENTES
  { code: "1.01.05", name: "ACTIVOS POR IMPUESTOS CORRIENTES", superciaCode: "10105", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.05.01", name: "CRÉDITO TRIBUTARIO A FAVOR DE LA EMPRESA (IVA)", superciaCode: "1010501", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "323", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.05.02", name: "CRÉDITO TRIBUTARIO A FAVOR DE LA EMPRESA (I.R.)", superciaCode: "1010502", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "324", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.05.03", name: "ANTICIPO DE IMPUESTO A LA RENTA", superciaCode: "1010503", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "324", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  // Auxiliary tax asset accounts
  { code: "1.01.05.04", name: "RETENCIONES DE IVA RECIBIDAS", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "323", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.05.05", name: "RETENCIONES DE RENTA RECIBIDAS", superciaCode: "", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "324", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },

  // 1.01.06 - 1.01.08
  { code: "1.01.06", name: "ACTIVOS NO CORRIENTES MANTENIDOS PARA LA VENTA Y OPERACIONES DISCONTINUADAS", superciaCode: "10106", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "332", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.07", name: "CONSTRUCCIONES EN PROCESO (NIC 11 Y SECC.23 PYMES)", superciaCode: "10107", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "332", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.01.08", name: "OTROS ACTIVOS CORRIENTES", superciaCode: "10108", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.02 ACTIVO NO CORRIENTE
  { code: "1.02", name: "ACTIVO NO CORRIENTE", superciaCode: "102", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.02.01 PROPIEDADES, PLANTA Y EQUIPO
  { code: "1.02.01", name: "PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "10201", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.01.01", name: "TERRENOS", superciaCode: "1020101", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "349", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.02", name: "EDIFICIOS", superciaCode: "1020102", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "341", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.03", name: "CONSTRUCCIONES EN CURSO", superciaCode: "1020103", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "350", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.04", name: "INSTALACIONES", superciaCode: "1020104", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "344", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.05", name: "MUEBLES Y ENSERES", superciaCode: "1020105", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "343", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.06", name: "MAQUINARIA Y EQUIPO", superciaCode: "1020106", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "344", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.07", name: "NAVES, AERONAVES, BARCAZAS Y SIMILARES", superciaCode: "1020107", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "342", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.08", name: "EQUIPO DE COMPUTACIÓN", superciaCode: "1020108", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "345", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.09", name: "VEHÍCULOS, EQUIPOS DE TRANSPORTE Y EQUIPO CAMINERO MÓVIL", superciaCode: "1020109", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "346", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.10", name: "OTROS PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "1020110", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.11", name: "REPUESTOS Y HERRAMIENTAS", superciaCode: "1020111", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.12", name: "(-) DEPRECIACIÓN ACUMULADA PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "1020112", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.01.13", name: "(-) DETERIORO ACUMULADO DE PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "1020113", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.01.14", name: "ACTIVOS DE EXPLORACIÓN Y EXPLOTACIÓN", superciaCode: "1020114", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.01.14.01", name: "ACTIVOS DE EXPLORACIÓN Y EXPLOTACIÓN", superciaCode: "102011401", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.01.14.02", name: "(-) AMORTIZACIÓN ACUMULADA DE ACTIVOS DE EXPLORACIÓN Y EXPLOTACIÓN", superciaCode: "102011402", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.01.14.03", name: "(-) DETERIORO ACUMULADO DE ACTIVOS DE EXPLORACIÓN Y EXPLOTACIÓN", superciaCode: "102011403", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.02.02 PROPIEDADES DE INVERSIÓN
  { code: "1.02.02", name: "PROPIEDADES DE INVERSIÓN", superciaCode: "10202", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.02.01", name: "TERRENOS", superciaCode: "1020201", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "349", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.02.02", name: "EDIFICIOS", superciaCode: "1020202", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "341", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.02.03", name: "(-) DEPRECIACIÓN ACUMULADA DE PROPIEDADES DE INVERSIÓN", superciaCode: "1020203", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.02.04", name: "(-) DETERIORO ACUMULADO DE PROPIEDADES DE INVERSIÓN", superciaCode: "1020204", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "348", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.02.03 ACTIVOS BIOLÓGICOS
  { code: "1.02.03", name: "ACTIVOS BIOLÓGICOS", superciaCode: "10203", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.03.01", name: "ANIMALES VIVOS EN CRECIMIENTO", superciaCode: "1020301", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.03.02", name: "ANIMALES VIVOS EN PRODUCCIÓN", superciaCode: "1020302", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.03.03", name: "PLANTAS EN CRECIMIENTO", superciaCode: "1020303", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.03.04", name: "PLANTAS EN PRODUCCIÓN", superciaCode: "1020304", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.03.05", name: "(-) DEPRECIACIÓN ACUMULADA DE ACTIVOS BIOLÓGICOS", superciaCode: "1020305", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.03.06", name: "(-) DETERIORO ACUMULADO DE ACTIVOS BIOLÓGICOS", superciaCode: "1020306", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "347", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.02.04 ACTIVO INTANGIBLE
  { code: "1.02.04", name: "ACTIVO INTANGIBLE", superciaCode: "10204", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.04.01", name: "PLUSVALÍAS", superciaCode: "1020401", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "371", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.04.02", name: "MARCAS, PATENTES, DERECHOS DE LLAVE, CUOTAS PATRIMONIALES Y OTROS SIMILARES", superciaCode: "1020402", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "371", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.04.03", name: "ACTIVOS DE EXPLORACIÓN Y EXPLOTACIÓN", superciaCode: "1020403", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "375", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.04.04", name: "(-) AMORTIZACIÓN ACUMULADA DE ACTIVO INTANGIBLE", superciaCode: "1020404", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "378", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.04.05", name: "(-) DETERIORO ACUMULADO DE ACTIVO INTANGIBLE", superciaCode: "1020405", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "378", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.04.06", name: "OTROS INTANGIBLES", superciaCode: "1020406", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "377", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.02.05 ACTIVOS POR IMPUESTOS DIFERIDOS
  { code: "1.02.05", name: "ACTIVOS POR IMPUESTOS DIFERIDOS", superciaCode: "10205", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "392", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 1.02.06 ACTIVOS FINANCIEROS NO CORRIENTES
  { code: "1.02.06", name: "ACTIVOS FINANCIEROS NO CORRIENTES", superciaCode: "10206", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "1.02.06.01", name: "ACTIVOS FINANCIEROS MANTENIDOS HASTA EL VENCIMIENTO", superciaCode: "1020601", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "382", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.06.02", name: "(-) PROVISIÓN POR DETERIORO DE ACTIVOS FINANCIEROS MANTENIDOS HASTA EL VENCIMIENTO", superciaCode: "1020602", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "382", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.06.03", name: "DOCUMENTOS Y CUENTAS POR COBRAR", superciaCode: "1020603", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "383", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.06.04", name: "(-) PROVISIÓN CUENTAS INCOBRABLES DE ACTIVOS FINANCIEROS NO CORRIENTES", superciaCode: "1020604", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "391", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },

  // 1.02.07 OTROS ACTIVOS NO CORRIENTES
  { code: "1.02.07", name: "OTROS ACTIVOS NO CORRIENTES", superciaCode: "10207", rootType: "ASSET", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.07.01", name: "INVERSIONES SUBSIDIARIAS", superciaCode: "1020701", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "381", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.07.02", name: "INVERSIONES ASOCIADAS", superciaCode: "1020702", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "381", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.07.03", name: "INVERSIONES NEGOCIOS CONJUNTOS", superciaCode: "1020703", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "382", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.07.04", name: "OTRAS INVERSIONES", superciaCode: "1020704", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "382", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "1.02.07.05", name: "(-) PROVISIÓN VALUACIÓN DE INVERSIONES", superciaCode: "1020705", rootType: "ASSET", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "381", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "1.02.07.06", name: "OTROS ACTIVOS NO CORRIENTES", superciaCode: "1020706", rootType: "ASSET", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "392", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
];

// ─── 2. PASIVO ──────────────────────────────────────────────────────────────────

const PASIVO: SeedAccount[] = [
  { code: "2", name: "PASIVO", superciaCode: "2", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 2.01 PASIVO CORRIENTE
  { code: "2.01", name: "PASIVO CORRIENTE", superciaCode: "201", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.01", name: "PASIVOS FINANCIEROS A VALOR RAZONABLE CON CAMBIOS EN RESULTADO", superciaCode: "20101", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.02", name: "PASIVOS POR CONTRATOS DE ARRENDAMIENTO FINANCIEROS", superciaCode: "20102", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "415", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.03", name: "CUENTAS Y DOCUMENTOS POR PAGAR", superciaCode: "20103", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.03.01", name: "LOCALES", superciaCode: "2010301", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "411", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.03.02", name: "DEL EXTERIOR", superciaCode: "2010302", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "412", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.04", name: "OBLIGACIONES CON INSTITUCIONES FINANCIERAS", superciaCode: "20104", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.04.01", name: "LOCALES", superciaCode: "2010401", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "415", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.04.02", name: "DEL EXTERIOR", superciaCode: "2010402", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "416", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.05", name: "PROVISIONES", superciaCode: "20105", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.05.01", name: "LOCALES", superciaCode: "2010501", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "428", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.05.02", name: "DEL EXTERIOR", superciaCode: "2010502", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "428", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.06", name: "PORCIÓN CORRIENTE DE OBLIGACIONES EMITIDAS", superciaCode: "20106", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "427", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07", name: "OTRAS OBLIGACIONES CORRIENTES", superciaCode: "20107", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.01", name: "CON LA ADMINISTRACIÓN TRIBUTARIA", superciaCode: "2010701", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  // Auxiliary sub-detail for tax liabilities
  { code: "2.01.07.01.01", name: "IVA EN VENTAS POR PAGAR", superciaCode: "", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.01.02", name: "RETENCIONES DE IVA POR PAGAR", superciaCode: "", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.01.03", name: "RETENCIONES DE RENTA POR PAGAR", superciaCode: "", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "AUXILIARY", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.02", name: "IMPUESTO A LA RENTA POR PAGAR DEL EJERCICIO", superciaCode: "2010702", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "423", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.03", name: "CON EL IESS", superciaCode: "2010703", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.04", name: "POR BENEFICIOS DE LEY A EMPLEADOS", superciaCode: "2010704", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.05", name: "PARTICIPACIÓN TRABAJADORES POR PAGAR DEL EJERCICIO", superciaCode: "2010705", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "424", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.07.06", name: "DIVIDENDOS POR PAGAR", superciaCode: "2010706", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.08", name: "CUENTAS POR PAGAR DIVERSAS – RELACIONADAS", superciaCode: "20108", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "419", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.09", name: "OTROS PASIVOS FINANCIEROS", superciaCode: "20109", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "417", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.10", name: "ANTICIPOS DE CLIENTES", superciaCode: "20110", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "421", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.11", name: "PASIVOS DIRECTAMENTE ASOCIADOS CON LOS ACTIVOS NO CORRIENTES Y OPERACIONES DISCONTINUADAS", superciaCode: "20111", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "489", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.12", name: "PORCIÓN CORRIENTE DE PROVISIONES POR BENEFICIOS A EMPLEADOS", superciaCode: "20112", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.12.01", name: "JUBILACIÓN PATRONAL", superciaCode: "2011201", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "428", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.12.02", name: "OTROS BENEFICIOS A LARGO PLAZO PARA LOS EMPLEADOS", superciaCode: "2011202", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "428", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.01.13", name: "OTROS PASIVOS CORRIENTES", superciaCode: "20113", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "428", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },

  // 2.02 PASIVO NO CORRIENTE
  { code: "2.02", name: "PASIVO NO CORRIENTE", superciaCode: "202", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.01", name: "PASIVOS POR CONTRATOS DE ARRENDAMIENTO FINANCIERO", superciaCode: "20201", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "445", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.02", name: "CUENTAS Y DOCUMENTOS POR PAGAR", superciaCode: "20202", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.02.01", name: "LOCALES", superciaCode: "2020201", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "441", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.02.02", name: "DEL EXTERIOR", superciaCode: "2020202", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "442", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.03", name: "OBLIGACIONES CON INSTITUCIONES FINANCIERAS", superciaCode: "20203", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.03.01", name: "LOCALES", superciaCode: "2020301", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "445", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.03.02", name: "DEL EXTERIOR", superciaCode: "2020302", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "446", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.04", name: "CUENTAS POR PAGAR DIVERSAS / RELACIONADAS", superciaCode: "20204", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.04.01", name: "LOCALES", superciaCode: "2020401", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "449", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.04.02", name: "DEL EXTERIOR", superciaCode: "2020402", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "450", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.05", name: "OBLIGACIONES EMITIDAS", superciaCode: "20205", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "455", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.06", name: "ANTICIPOS DE CLIENTES", superciaCode: "20206", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "449", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.07", name: "PROVISIONES POR BENEFICIOS A EMPLEADOS", superciaCode: "20207", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.07.01", name: "JUBILACIÓN PATRONAL", superciaCode: "2020701", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "456", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.07.02", name: "OTROS BENEFICIOS NO CORRIENTES PARA LOS EMPLEADOS", superciaCode: "2020702", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "457", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.08", name: "OTRAS PROVISIONES", superciaCode: "20208", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "458", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.09", name: "PASIVO DIFERIDO", superciaCode: "20209", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.09.01", name: "INGRESOS DIFERIDOS", superciaCode: "2020901", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "479", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.09.02", name: "PASIVOS POR IMPUESTOS DIFERIDOS", superciaCode: "2020902", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "479", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "2.02.10", name: "OTROS PASIVOS NO CORRIENTES", superciaCode: "20210", rootType: "LIABILITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "489", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
];

// ─── 3. PATRIMONIO ──────────────────────────────────────────────────────────────

const PATRIMONIO: SeedAccount[] = [
  { code: "3", name: "PATRIMONIO NETO", superciaCode: "3", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0", name: "PATRIMONIO ATRIBUIBLE A LOS PROPIETARIOS DE LA CONTROLADORA", superciaCode: "30", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.1", name: "CAPITAL", superciaCode: "301", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.1.01", name: "CAPITAL SUSCRITO O ASIGNADO", superciaCode: "30101", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "501", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.1.02", name: "(-) CAPITAL SUSCRITO NO PAGADO, ACCIONES EN TESORERÍA", superciaCode: "30102", rootType: "EQUITY", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "503", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "3.0.2", name: "APORTES DE SOCIOS O ACCIONISTAS PARA FUTURA CAPITALIZACIÓN", superciaCode: "302", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "505", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.3", name: "PRIMA POR EMISIÓN PRIMARIA DE ACCIONES", superciaCode: "303", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.4", name: "RESERVAS", superciaCode: "304", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.4.01", name: "RESERVA LEGAL", superciaCode: "30401", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "507", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.4.02", name: "RESERVAS FACULTATIVA Y ESTATUTARIA", superciaCode: "30402", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.5", name: "OTROS RESULTADOS INTEGRALES", superciaCode: "305", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.5.01", name: "SUPERÁVIT DE ACTIVOS FINANCIEROS DISPONIBLES PARA LA VENTA", superciaCode: "30501", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.5.02", name: "SUPERÁVIT POR REVALUACIÓN DE PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "30502", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.5.03", name: "SUPERÁVIT POR REVALUACIÓN DE ACTIVOS INTANGIBLES", superciaCode: "30503", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.5.04", name: "OTROS SUPERÁVIT POR REVALUACIÓN", superciaCode: "30504", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.6", name: "RESULTADOS ACUMULADOS", superciaCode: "306", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.6.01", name: "GANANCIAS ACUMULADAS", superciaCode: "30601", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "513", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.6.02", name: "(-) PÉRDIDAS ACUMULADAS", superciaCode: "30602", rootType: "EQUITY", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "515", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "3.0.6.03", name: "RESULTADOS ACUMULADOS PROVENIENTES DE LA ADOPCIÓN POR PRIMERA VEZ DE LAS NIIF", superciaCode: "30603", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "509", origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.6.04", name: "RESERVA DE CAPITAL", superciaCode: "30604", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.6.05", name: "RESERVA POR DONACIONES", superciaCode: "30605", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.6.06", name: "RESERVA POR VALUACIÓN", superciaCode: "30606", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.6.07", name: "SUPERÁVIT POR REVALUACIÓN DE INVERSIONES", superciaCode: "30607", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.7", name: "RESULTADOS DEL EJERCICIO", superciaCode: "307", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 1 },
  { code: "3.0.7.01", name: "GANANCIA NETA DEL PERIODO", superciaCode: "30701", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "517", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
  { code: "3.0.7.02", name: "(-) PÉRDIDA NETA DEL PERIODO", superciaCode: "30702", rootType: "EQUITY", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "519", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 1 },
  { code: "3.1", name: "PARTICIPACIÓN NO CONTROLADORA", superciaCode: "31", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 1 },
];

// ─── 4. INGRESOS ────────────────────────────────────────────────────────────────

const INGRESOS: SeedAccount[] = [
  { code: "4", name: "INGRESOS", superciaCode: "", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "AUXILIARY", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1", name: "INGRESOS DE ACTIVIDADES ORDINARIAS", superciaCode: "41", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "4.1.01", name: "VENTA DE BIENES", superciaCode: "4101", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.02", name: "PRESTACIÓN DE SERVICIOS", superciaCode: "4102", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.03", name: "CONTRATOS DE CONSTRUCCIÓN", superciaCode: "4103", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.04", name: "SUBVENCIONES DEL GOBIERNO", superciaCode: "4104", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.05", name: "REGALÍAS", superciaCode: "4105", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "606", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.06", name: "INTERESES", superciaCode: "4106", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.06.01", name: "INTERESES GENERADOS POR VENTAS A CRÉDITO", superciaCode: "410601", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "605", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.06.02", name: "OTROS INTERESES GENERADOS", superciaCode: "410602", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "605", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.07", name: "DIVIDENDOS", superciaCode: "4107", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "608", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.08", name: "GANANCIA POR MEDICIÓN A VALOR RAZONABLE DE ACTIVOS BIOLÓGICOS", superciaCode: "4108", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "606", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.09", name: "OTROS INGRESOS DE ACTIVIDADES ORDINARIAS", superciaCode: "4109", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.1.10", name: "(-) DESCUENTO EN VENTAS", superciaCode: "4110", rootType: "INCOME", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "4.1.11", name: "(-) DEVOLUCIONES EN VENTAS", superciaCode: "4111", rootType: "INCOME", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "4.1.12", name: "(-) BONIFICACIÓN EN PRODUCTO", superciaCode: "4112", rootType: "INCOME", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "601", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "4.1.13", name: "(-) OTRAS REBAJAS COMERCIALES", superciaCode: "4113", rootType: "INCOME", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "4.2", name: "GANANCIA BRUTA", superciaCode: "42", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3", name: "OTROS INGRESOS", superciaCode: "43", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3.01", name: "DIVIDENDOS", superciaCode: "4301", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "608", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3.02", name: "INTERESES FINANCIEROS", superciaCode: "4302", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "605", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3.03", name: "GANANCIA EN INVERSIONES EN ASOCIADAS / SUBSIDIARIAS Y OTRAS", superciaCode: "4303", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "606", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3.04", name: "VALUACIÓN DE INSTRUMENTOS FINANCIEROS A VALOR RAZONABLE CON CAMBIO EN RESULTADOS", superciaCode: "4304", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "606", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "4.3.05", name: "OTRAS RENTAS", superciaCode: "4305", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "606", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
];

// ─── 5. COSTOS Y GASTOS ─────────────────────────────────────────────────────────

const COSTOS_GASTOS: SeedAccount[] = [
  { code: "5", name: "COSTOS Y GASTOS", superciaCode: "", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "AUXILIARY", signPresentation: "P", financialStatementType: 2 },

  // 5.1 COSTO DE VENTAS Y PRODUCCIÓN
  { code: "5.1", name: "COSTO DE VENTAS Y PRODUCCIÓN", superciaCode: "51", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01", name: "MATERIALES UTILIZADOS O PRODUCTOS VENDIDOS", superciaCode: "5101", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.01", name: "(+) INVENTARIO INICIAL DE BIENES NO PRODUCIDOS POR LA COMPAÑÍA", superciaCode: "510101", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "701", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.02", name: "(+) COMPRAS NETAS LOCALES DE BIENES NO PRODUCIDOS POR LA COMPAÑÍA", superciaCode: "510102", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "702", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.03", name: "(+) IMPORTACIONES DE BIENES NO PRODUCIDOS POR LA COMPAÑÍA", superciaCode: "510103", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "703", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.04", name: "(-) INVENTARIO FINAL DE BIENES NO PRODUCIDOS POR LA COMPAÑÍA", superciaCode: "510104", rootType: "COST_EXPENSE", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "705", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "5.1.01.05", name: "(+) INVENTARIO INICIAL DE MATERIA PRIMA", superciaCode: "510105", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "706", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.06", name: "(+) COMPRAS NETAS LOCALES DE MATERIA PRIMA", superciaCode: "510106", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "707", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.07", name: "(+) IMPORTACIONES DE MATERIA PRIMA", superciaCode: "510107", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "708", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.08", name: "(-) INVENTARIO FINAL DE MATERIA PRIMA", superciaCode: "510108", rootType: "COST_EXPENSE", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "709", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "5.1.01.09", name: "(+) INVENTARIO INICIAL DE PRODUCTOS EN PROCESO", superciaCode: "510109", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "710", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.10", name: "(-) INVENTARIO FINAL DE PRODUCTOS EN PROCESO", superciaCode: "510110", rootType: "COST_EXPENSE", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "711", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "5.1.01.11", name: "(+) INVENTARIO INICIAL PRODUCTOS TERMINADOS", superciaCode: "510111", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "712", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.01.12", name: "(-) INVENTARIO FINAL DE PRODUCTOS TERMINADOS", superciaCode: "510112", rootType: "COST_EXPENSE", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: "713", origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },

  // 5.1.02 MANO DE OBRA DIRECTA
  { code: "5.1.02", name: "(+) MANO DE OBRA DIRECTA", superciaCode: "5102", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.02.01", name: "SUELDOS Y BENEFICIOS SOCIALES", superciaCode: "510201", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "715", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.02.02", name: "GASTO PLANES DE BENEFICIOS A EMPLEADOS", superciaCode: "510202", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "737", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.1.03 MANO DE OBRA INDIRECTA
  { code: "5.1.03", name: "(+) MANO DE OBRA INDIRECTA", superciaCode: "5103", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.03.01", name: "SUELDOS Y BENEFICIOS SOCIALES", superciaCode: "510301", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "715", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.03.02", name: "GASTO PLANES DE BENEFICIOS A EMPLEADOS", superciaCode: "510302", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "737", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.1.04 OTROS COSTOS INDIRECTOS DE FABRICACIÓN
  { code: "5.1.04", name: "(+) OTROS COSTOS INDIRECTOS DE FABRICACIÓN", superciaCode: "5104", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.01", name: "DEPRECIACIÓN PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "510401", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "781", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.02", name: "DETERIORO O PÉRDIDAS DE ACTIVOS BIOLÓGICOS", superciaCode: "510402", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "781", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.03", name: "DETERIORO DE PROPIEDAD, PLANTA Y EQUIPO", superciaCode: "510403", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "781", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.04", name: "EFECTO VALOR NETO DE REALIZACIÓN DE INVENTARIOS", superciaCode: "510404", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.05", name: "GASTO POR GARANTÍAS EN VENTA DE PRODUCTOS O SERVICIOS", superciaCode: "510405", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.06", name: "MANTENIMIENTO Y REPARACIONES", superciaCode: "510406", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "727", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.07", name: "SUMINISTROS MATERIALES Y REPUESTOS", superciaCode: "510407", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "733", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.1.04.08", name: "OTROS COSTOS DE PRODUCCIÓN", superciaCode: "510408", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.2 GASTOS
  { code: "5.2", name: "GASTOS", superciaCode: "52", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.2.01 GASTOS DE ADMINISTRACIÓN
  { code: "5.2.01", name: "GASTOS DE ADMINISTRACIÓN", superciaCode: "5201", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.01", name: "SUELDOS, SALARIOS Y DEMÁS REMUNERACIONES", superciaCode: "520101", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "716", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.02", name: "APORTES A LA SEGURIDAD SOCIAL (incluido fondo de reserva)", superciaCode: "520102", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "720", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.03", name: "BENEFICIOS SOCIALES E INDEMNIZACIONES", superciaCode: "520103", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "718", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.04", name: "GASTO PLANES DE BENEFICIOS A EMPLEADOS", superciaCode: "520104", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "738", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.05", name: "HONORARIOS, COMISIONES Y DIETAS A PERSONAS NATURALES", superciaCode: "520105", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "722", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.06", name: "REMUNERACIONES A OTROS TRABAJADORES AUTÓNOMOS", superciaCode: "520106", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "790", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.07", name: "HONORARIOS A EXTRANJEROS POR SERVICIOS OCASIONALES", superciaCode: "520107", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "724", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.08", name: "MANTENIMIENTO Y REPARACIONES", superciaCode: "520108", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "728", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.09", name: "ARRENDAMIENTO OPERATIVO", superciaCode: "520109", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "725", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.10", name: "COMISIONES", superciaCode: "520110", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "750", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.11", name: "PROMOCIÓN Y PUBLICIDAD", superciaCode: "520111", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "732", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.12", name: "COMBUSTIBLES", superciaCode: "520112", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "730", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.13", name: "LUBRICANTES", superciaCode: "520113", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "730", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.14", name: "SEGUROS Y REASEGUROS (primas y cesiones)", superciaCode: "520114", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "772", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.15", name: "TRANSPORTE", superciaCode: "520115", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "736", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.16", name: "GASTOS DE GESTIÓN (agasajos a accionistas, trabajadores y clientes)", superciaCode: "520116", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "775", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.17", name: "GASTOS DE VIAJE", superciaCode: "520117", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "778", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.18", name: "AGUA, ENERGÍA, LUZ Y TELECOMUNICACIONES", superciaCode: "520118", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "788", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.19", name: "NOTARIOS Y REGISTRADORES DE LA PROPIEDAD O MERCANTILES", superciaCode: "520119", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "790", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.21", name: "DEPRECIACIONES", superciaCode: "520121", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.21.01", name: "PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "52012101", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.21.02", name: "PROPIEDADES DE INVERSIÓN", superciaCode: "52012102", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.22", name: "AMORTIZACIONES", superciaCode: "520122", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.22.01", name: "INTANGIBLES", superciaCode: "52012201", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "786", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.22.02", name: "OTROS ACTIVOS", superciaCode: "52012202", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "786", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.23", name: "GASTO DETERIORO", superciaCode: "520123", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.23.01", name: "PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "52012301", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.23.06", name: "OTROS ACTIVOS", superciaCode: "52012306", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.24", name: "GASTOS POR CANTIDADES ANORMALES DE UTILIZACIÓN EN EL PROCESO DE PRODUCCIÓN", superciaCode: "520124", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.24.01", name: "MANO DE OBRA", superciaCode: "52012401", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.24.02", name: "MATERIALES", superciaCode: "52012402", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.24.03", name: "COSTOS DE PRODUCCIÓN", superciaCode: "52012403", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.25", name: "GASTO POR REESTRUCTURACIÓN", superciaCode: "520125", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.26", name: "VALOR NETO DE REALIZACIÓN DE INVENTARIOS", superciaCode: "520126", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.01.28", name: "OTROS GASTOS", superciaCode: "520128", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.2.02 GASTOS DE VENTAS
  { code: "5.2.02", name: "GASTOS DE VENTAS", superciaCode: "5202", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.01", name: "SUELDOS, SALARIOS Y DEMÁS REMUNERACIONES", superciaCode: "520201", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "716", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.02", name: "APORTES A LA SEGURIDAD SOCIAL (incluido fondo de reserva)", superciaCode: "520202", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "720", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.03", name: "BENEFICIOS SOCIALES E INDEMNIZACIONES", superciaCode: "520203", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "718", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.04", name: "GASTO PLANES DE BENEFICIOS A EMPLEADOS", superciaCode: "520204", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "738", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.05", name: "HONORARIOS, COMISIONES Y DIETAS A PERSONAS NATURALES", superciaCode: "520205", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "722", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.06", name: "REMUNERACIONES A OTROS TRABAJADORES AUTÓNOMOS", superciaCode: "520206", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "790", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.07", name: "HONORARIOS A EXTRANJEROS POR SERVICIOS OCASIONALES", superciaCode: "520207", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "724", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.08", name: "MANTENIMIENTO Y REPARACIONES", superciaCode: "520208", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "728", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.09", name: "ARRENDAMIENTO OPERATIVO", superciaCode: "520209", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "725", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.10", name: "COMISIONES", superciaCode: "520210", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "750", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.12", name: "COMBUSTIBLES", superciaCode: "520212", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "730", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.13", name: "LUBRICANTES", superciaCode: "520213", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "730", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.14", name: "SEGUROS Y REASEGUROS (primas y cesiones)", superciaCode: "520214", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "772", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.15", name: "TRANSPORTE", superciaCode: "520215", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "736", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.16", name: "GASTOS DE GESTIÓN (agasajos a accionistas, trabajadores y clientes)", superciaCode: "520216", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "775", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.17", name: "GASTOS DE VIAJE", superciaCode: "520217", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "778", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.18", name: "AGUA, ENERGÍA, LUZ Y TELECOMUNICACIONES", superciaCode: "520218", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "788", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.19", name: "NOTARIOS Y REGISTRADORES DE LA PROPIEDAD O MERCANTILES", superciaCode: "520219", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "790", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.20", name: "IMPUESTOS, CONTRIBUCIONES Y OTROS", superciaCode: "520220", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "776", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.21", name: "DEPRECIACIONES", superciaCode: "520221", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.21.01", name: "PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "52022101", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.21.02", name: "PROPIEDADES DE INVERSIÓN", superciaCode: "52022102", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.22", name: "AMORTIZACIONES", superciaCode: "520222", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.22.01", name: "INTANGIBLES", superciaCode: "52022201", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "786", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.22.02", name: "OTROS ACTIVOS", superciaCode: "52022202", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "786", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23", name: "GASTO DETERIORO", superciaCode: "520223", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.01", name: "PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "52022301", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "782", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.02", name: "INVENTARIOS", superciaCode: "52022302", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "742", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.03", name: "INSTRUMENTOS FINANCIEROS", superciaCode: "52022303", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "742", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.04", name: "INTANGIBLES", superciaCode: "52022304", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.05", name: "CUENTAS POR COBRAR", superciaCode: "52022305", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "742", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.23.06", name: "OTROS ACTIVOS", superciaCode: "52022306", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.24", name: "GASTOS POR CANTIDADES ANORMALES DE UTILIZACIÓN EN EL PROCESO DE PRODUCCIÓN", superciaCode: "520224", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.24.01", name: "MANO DE OBRA", superciaCode: "52022401", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.24.02", name: "MATERIALES", superciaCode: "52022402", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.24.03", name: "COSTOS DE PRODUCCIÓN", superciaCode: "52022403", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.25", name: "GASTO POR REESTRUCTURACIÓN", superciaCode: "520225", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "744", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.26", name: "VALOR NETO DE REALIZACIÓN DE INVENTARIOS", superciaCode: "520226", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.27", name: "GASTO IMPUESTO A LA RENTA (ACTIVOS Y PASIVOS DIFERIDOS)", superciaCode: "520227", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "704", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.02.28", name: "OTROS GASTOS", superciaCode: "520228", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.2.03 GASTOS FINANCIEROS
  { code: "5.2.03", name: "GASTOS FINANCIEROS", superciaCode: "5203", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.03.01", name: "INTERESES", superciaCode: "520301", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "754", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.03.02", name: "COMISIONES", superciaCode: "520302", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "750", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.03.03", name: "GASTOS DE FINANCIAMIENTO DE ACTIVOS", superciaCode: "520303", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.03.04", name: "DIFERENCIA EN CAMBIO", superciaCode: "520304", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.03.05", name: "OTROS GASTOS FINANCIEROS", superciaCode: "520305", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },

  // 5.2.04 OTROS GASTOS
  { code: "5.2.04", name: "OTROS GASTOS", superciaCode: "5204", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.04.01", name: "PÉRDIDA EN INVERSIONES EN ASOCIADAS / SUBSIDIARIAS Y OTRAS", superciaCode: "520401", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "5.2.04.02", name: "OTROS", superciaCode: "520402", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: "770", origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
];

// ─── 6-8. RESULTADOS DEL PERIODO ────────────────────────────────────────────────

const RESULTADOS: SeedAccount[] = [
  { code: "6.0", name: "GANANCIA (PÉRDIDA) ANTES DE 15% A TRABAJADORES E IMPUESTO A LA RENTA DE OPERACIONES CONTINUADAS", superciaCode: "60", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "6.1", name: "15% PARTICIPACIÓN TRABAJADORES", superciaCode: "61", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "6.2", name: "GANANCIA (PÉRDIDA) ANTES DE IMPUESTOS", superciaCode: "62", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "6.3", name: "IMPUESTO A LA RENTA CAUSADO", superciaCode: "63", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "6.4", name: "GANANCIA (PÉRDIDA) DE OPERACIONES CONTINUADAS ANTES DEL IMPUESTO DIFERIDO", superciaCode: "64", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "6.5", name: "(-) GASTO POR IMPUESTO DIFERIDO", superciaCode: "65", rootType: "COST_EXPENSE", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "6.6", name: "(+) INGRESO POR IMPUESTO DIFERIDO", superciaCode: "66", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "6.7", name: "GANANCIA (PÉRDIDA) DE OPERACIONES CONTINUADAS", superciaCode: "67", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "7.9", name: "GANANCIA (PÉRDIDA) NETA DEL PERIODO", superciaCode: "79", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "7.9.01", name: "PROPIETARIOS DE LA CONTROLADORA", superciaCode: "7901", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "7.9.02", name: "PARTICIPACIÓN ATRIBUIBLE A LA NO CONTROLADORA (informativo)", superciaCode: "7902", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.1", name: "COMPONENTES DEL OTRO RESULTADO INTEGRAL", superciaCode: "81", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "8.1.01", name: "DIFERENCIA DE CAMBIO POR CONVERSIÓN", superciaCode: "8101", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "8.1.02", name: "VALUACIÓN DE ACTIVOS FINANCIEROS DISPONIBLES PARA LA VENTA", superciaCode: "8102", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.1.03", name: "GANANCIAS POR REVALUACIÓN DE PROPIEDADES, PLANTA Y EQUIPO", superciaCode: "8103", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.1.04", name: "GANANCIAS (PÉRDIDAS) ACTUARIALES POR PLANES DE BENEFICIOS DEFINIDOS", superciaCode: "8104", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.1.05", name: "REVERSIÓN DEL DETERIORO (PÉRDIDA POR DETERIORO) DE UN ACTIVO REVALUADO", superciaCode: "8105", rootType: "EQUITY", normalBalance: "DEBIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "N", financialStatementType: 2 },
  { code: "8.1.06", name: "PARTICIPACIÓN DE OTRO RESULTADO INTEGRAL DE ASOCIADAS", superciaCode: "8106", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "8.1.07", name: "IMPUESTO SOBRE LAS GANANCIAS RELATIVO A OTRO RESULTADO INTEGRAL", superciaCode: "8107", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.1.08", name: "OTROS (DETALLAR EN NOTAS)", superciaCode: "8108", rootType: "EQUITY", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "8.2", name: "RESULTADO INTEGRAL TOTAL DEL AÑO", superciaCode: "82", rootType: "INCOME", normalBalance: "CREDIT", isGroup: true, allowsPosting: false, f101Code: null, origin: "OFFICIAL", signPresentation: "D", financialStatementType: 2 },
  { code: "8.2.01", name: "PROPIETARIOS DE LA CONTROLADORA", superciaCode: "8201", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
  { code: "8.2.02", name: "PARTICIPACIÓN NO CONTROLADORA (informativo)", superciaCode: "8202", rootType: "INCOME", normalBalance: "CREDIT", isGroup: false, allowsPosting: true, f101Code: null, origin: "OFFICIAL", signPresentation: "P", financialStatementType: 2 },
];

// ─── Combined catalog ───────────────────────────────────────────────────────────

export const ECUADOR_NIIF_ACCOUNTS: SeedAccount[] = [
  ...ACTIVO,
  ...PASIVO,
  ...PATRIMONIO,
  ...INGRESOS,
  ...COSTOS_GASTOS,
  ...RESULTADOS,
];

// ─── F101 casillero → Supercias account codes mapping ───────────────────────────

export const ECUADOR_F101_MAPPINGS: Record<string, string[]> = {
  "311": ["10101"],
  "312": ["1010201", "1010202", "1010203", "1010204"],
  "313": ["1010206"],
  "315": ["1010205"],
  "317": ["1010207"],
  "319": ["1010208"],
  "321": ["1010209"],
  "323": ["1010501"],
  "324": ["1010502", "1010503"],
  "325": ["1010301", "1010311", "1010312"],
  "326": ["1010302", "1010308"],
  "327": ["1010303", "1010304"],
  "328": ["1010305", "1010306", "1010311", "1010312"],
  "329": ["1010307"],
  "330": ["1010309"],
  "331": ["1010401", "1010402", "1010403", "1010404"],
  "332": ["1010310", "10106", "10107"],
  "341": ["1020102", "1020202"],
  "342": ["1020107"],
  "343": ["1020105"],
  "344": ["1020106", "1020104"],
  "345": ["1020108"],
  "346": ["1020109"],
  "347": ["1020110", "1020111", "1020301", "1020302", "1020303", "1020304", "1020305", "1020306", "102011401"],
  "348": ["1020112", "1020113", "1020203", "1020204", "102011402", "102011403"],
  "349": ["1020101", "1020201"],
  "350": ["1020103"],
  "371": ["1020401", "1020402"],
  "375": ["1020403"],
  "377": ["1020406"],
  "378": ["1020404", "1020405"],
  "381": ["1020701", "1020702", "1020705", "1020602"],
  "382": ["1020601", "1020602", "1020703", "1020704", "1020705"],
  "383": ["1020603"],
  "391": ["1020604"],
  "392": ["10205", "1020706"],
  "399": ["1"],
  "411": ["2010301"],
  "412": ["2010302"],
  "415": ["20102", "2010401"],
  "416": ["20102", "2010402"],
  "417": ["20109"],
  "419": ["20108", "2010706", "20110"],
  "421": ["20110", "2010701", "2010703", "2010704"],
  "423": ["2010702"],
  "424": ["2010705"],
  "427": ["20106"],
  "428": ["2010501", "2010502", "2011201", "2011202", "20113"],
  "441": ["2020201"],
  "442": ["2020202"],
  "445": ["20201", "2020301"],
  "446": ["20201", "2020302"],
  "449": ["2020401", "20206"],
  "450": ["2020402", "20206"],
  "455": ["20205"],
  "456": ["2020701"],
  "457": ["2020702"],
  "458": ["20208"],
  "479": ["20209"],
  "489": ["20111", "20101", "20210"],
  "501": ["30101"],
  "503": ["30102"],
  "505": ["302"],
  "507": ["30401"],
  "509": ["303", "305", "30402", "30603"],
  "513": ["30601"],
  "515": ["30602"],
  "517": ["30701"],
  "519": ["30702"],
  "601": ["4101", "4102", "4103", "4104", "4109", "4110", "4111", "4112"],
  "605": ["4106", "4302"],
  "606": ["4105", "4108", "4303", "4304", "4305"],
  "608": ["4107", "4301"],
  "701": ["510101"],
  "702": ["510102"],
  "703": ["510103"],
  "705": ["510104"],
  "706": ["510105"],
  "707": ["510106"],
  "708": ["510107"],
  "709": ["510108"],
  "710": ["510109"],
  "711": ["510110"],
  "712": ["510111"],
  "713": ["510112"],
  "715": ["510201", "510301"],
  "716": ["520101", "520201"],
  "718": ["520103", "520203"],
  "720": ["520102", "520202"],
  "722": ["520105", "520205"],
  "724": ["520107", "520207"],
  "725": ["520109", "520209"],
  "727": ["510406"],
  "728": ["520108", "520208"],
  "730": ["520112", "520113", "520212", "520213"],
  "732": ["520111"],
  "733": ["510407"],
  "736": ["520115", "520215"],
  "737": ["510202", "510302"],
  "738": ["520104", "520204"],
  "742": ["52022303", "52022305"],
  "744": ["510405", "520125", "520225", "52022302", "52022304", "52012306", "52022306"],
  "750": ["520302", "520110", "520210"],
  "754": ["520301"],
  "770": ["510404", "520304", "520305", "520401", "520402", "520124", "520224", "520126", "520226"],
  "772": ["520114", "520214"],
  "775": ["520116", "520216"],
  "776": ["520220"],
  "778": ["520117", "520217"],
  "781": ["510401", "510402", "510403"],
  "782": ["52012101", "52022101", "52012102", "52022102", "52012301", "52022301"],
  "786": ["52012201", "52012202", "52022201", "52022202"],
  "788": ["520118", "520218"],
  "790": ["520106", "520206", "520119", "520219"],
};

// ─── Default account mapping keys → seed codes ──────────────────────────────────

export const DEFAULT_ACCOUNT_MAPPINGS: Partial<Record<string, string>> = {
  TRANSITORY_CLEARING: "1.01.01.04",
  ASSUMED_WITHHOLDING_LIABILITY: "2.01.07.01.03",
  ASSUMED_WITHHOLDING_EXPENSE: "5.2.02.28",
  CUSTOMER_RECEIVABLE_LOCAL: "1.01.02.05.02",
  CUSTOMER_RECEIVABLE_FOREIGN: "1.01.02.06",
  CUSTOMER_ADVANCE_LOCAL: "2.01.10",
  CUSTOMER_ADVANCE_FOREIGN: "2.01.10",
  IMPORTED_CUSTOMER_OBLIGATION: "1.01.02.08",
  SUPPLIER_PAYABLE_LOCAL: "2.01.03.01",
  SUPPLIER_PAYABLE_FOREIGN: "2.01.03.02",
  SUPPLIER_ADVANCE_LOCAL: "1.01.04.03",
  SUPPLIER_ADVANCE_FOREIGN: "1.01.04.04",
  IMPORTED_SUPPLIER_OBLIGATION: "2.01.03.01",
  INVENTORY_TAXABLE: "1.01.03.06",
  INVENTORY_ZERO: "1.01.03.06",
  INVENTORY_NON_OBJECT: "1.01.03.06",
  INVENTORY_EXEMPT: "1.01.03.06",
  COGS_TAXABLE: "5.1.01.02",
  COGS_ZERO: "5.1.01.02",
  COGS_NON_OBJECT: "5.1.01.02",
  COGS_EXEMPT: "5.1.01.02",
  SALES_TAXABLE: "4.1.01",
  SALES_ZERO: "4.1.01",
  SALES_NON_OBJECT: "4.1.01",
  SALES_EXEMPT: "4.1.01",
  SALES_EXPORT: "4.1.01",
  SALES_CREDIT_NOTE_DISCOUNT_TAXABLE: "4.1.10",
  SALES_CREDIT_NOTE_DISCOUNT_ZERO: "4.1.10",
  SALES_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "4.1.10",
  SALES_CREDIT_NOTE_DISCOUNT_EXEMPT: "4.1.10",
  SALES_CREDIT_NOTE_RETURN_TAXABLE: "4.1.11",
  SALES_CREDIT_NOTE_RETURN_ZERO: "4.1.11",
  SALES_CREDIT_NOTE_RETURN_NON_OBJECT: "4.1.11",
  SALES_CREDIT_NOTE_RETURN_EXEMPT: "4.1.11",
  PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_DISCOUNT_ZERO: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_DISCOUNT_EXEMPT: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_RETURN_TAXABLE: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_RETURN_ZERO: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_RETURN_NON_OBJECT: "5.1.01.02",
  PURCHASE_CREDIT_NOTE_RETURN_EXEMPT: "5.1.01.02",
  UNSUPPORTED_MERCHANDISE: "1.01.03.12",
  PHYSICAL_COUNT_ADJUSTMENT: "5.2.02.28",
  VAT_OUTPUT: "2.01.07.01.01",
  VAT_INPUT: "1.01.05.01",
  VAT_COST_EXPENSE: "5.2.02.20",
  CLOSING_ACCUMULATED_RESULTS: "3.0.6.01",
  CLOSING_PROFIT_LOSS: "3.0.7.01",
  CLOSING_CURRENT_RESULT: "3.0.7.01",
  CARD_CLEARING: "1.01.01.04",
  TREASURY_CASH_DIFFERENCE_GAIN: "4.3.05",
  TREASURY_CASH_DIFFERENCE_LOSS: "5.2.04.02",
  TREASURY_BANK_FEES: "5.2.03.02",
  TREASURY_OTHER_INCOME: "4.3.05",
  TREASURY_OTHER_EXPENSE: "5.2.04.02",
};

export function buildParentCode(code: string): string | null {
  const parts = code.split(".");
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(".");
}
