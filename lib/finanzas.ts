// Tipos y helpers del módulo de Finanzas & Comercial.
// Montos siempre en enteros de ARS (pesos). Formato con formatARS (lib/pricing).

export type TaxMode = "sin_iva" | "mas_iva" | "iva_incluido";
export type AccountStatus = "activa" | "cerrada" | "pausada";
export type PaymentKind = "anticipo" | "saldo" | "cuota" | "otro";
export type PaymentMethod = "transferencia" | "mercadopago" | "efectivo" | "cheque" | "otro";
export type EntryDirection = "ingreso" | "egreso";

export type ClientAccount = {
  id: string;
  lead_id: string | null;
  hub_user_id: string | null;
  name: string;
  contact: string | null;
  total_ars: number;
  tax_mode: TaxMode;
  status: AccountStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type AccountPayment = {
  id: string;
  account_id: string;
  kind: PaymentKind;
  amount_ars: number;
  method: PaymentMethod;
  paid_at: string;
  reference: string | null;
  comprobante_path: string | null;
  notes: string | null;
  created_at: string;
};

export type FinEntry = {
  id: string;
  direction: EntryDirection;
  category: string;
  description: string | null;
  amount_ars: number;
  iva_ars: number;
  occurred_at: string;
  method: string | null;
  account_id: string | null;
  payment_id: string | null;
  comprobante_path: string | null;
  created_at: string;
};

/** Cuenta corriente con sus pagos y saldo calculado (para la UI). */
export type AccountWithBalance = ClientAccount & {
  paid_ars: number;
  balance_ars: number;
  payments?: AccountPayment[];
};

export const TAX_LABEL: Record<TaxMode, string> = {
  sin_iva: "Sin IVA",
  mas_iva: "+ IVA",
  iva_incluido: "IVA incluido",
};

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  activa: "Activa",
  cerrada: "Cerrada",
  pausada: "Pausada",
};

export const KIND_LABEL: Record<PaymentKind, string> = {
  anticipo: "Anticipo",
  saldo: "Saldo",
  cuota: "Cuota",
  otro: "Otro",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  transferencia: "Transferencia",
  mercadopago: "Mercado Pago (principal)",
  efectivo: "Efectivo",
  cheque: "Cheque",
  otro: "Otro",
};

// Categorías sugeridas para el libro (no es un check en DB: texto libre).
export const INCOME_CATEGORIES = ["cobro_cliente", "otro_ingreso"] as const;
export const EXPENSE_CATEGORIES = [
  "sueldos",
  "honorarios",
  "infraestructura",
  "software",
  "publicidad",
  "impuestos",
  "comisiones",
  "otros",
] as const;

export const CATEGORY_LABEL: Record<string, string> = {
  cobro_cliente: "Cobro a cliente",
  otro_ingreso: "Otro ingreso",
  sueldos: "Sueldos",
  honorarios: "Honorarios",
  infraestructura: "Infraestructura",
  software: "Software / herramientas",
  publicidad: "Publicidad",
  impuestos: "Impuestos",
  comisiones: "Comisiones",
  otros: "Otros",
};

export const TAX_MODES = ["sin_iva", "mas_iva", "iva_incluido"] as const;
export const ACCOUNT_STATUSES = ["activa", "cerrada", "pausada"] as const;
export const PAYMENT_KINDS = ["anticipo", "saldo", "cuota", "otro"] as const;
// Mercado Pago es la cuenta principal de RUN (primero = default en los formularios).
export const PAYMENT_METHODS = [
  "mercadopago",
  "transferencia",
  "efectivo",
  "cheque",
  "otro",
] as const;
export const ENTRY_DIRECTIONS = ["ingreso", "egreso"] as const;

/** Suma de pagos de una cuenta y su saldo pendiente. */
export function balanceOf(total_ars: number, payments: { amount_ars: number }[]): {
  paid_ars: number;
  balance_ars: number;
} {
  const paid = payments.reduce((s, p) => s + (p.amount_ars || 0), 0);
  return { paid_ars: paid, balance_ars: (total_ars || 0) - paid };
}

export function labelOf(map: Record<string, string>, key: string): string {
  return map[key] ?? key;
}
