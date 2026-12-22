/** Día del mes en que vence la cuota de hosting. */
export const DUE_DAY = 22;
/** Días de gracia después del vencimiento antes de dar de baja el servicio. */
export const GRACE_DAYS = 10;
/** Primera cuota que controla el aviso (YYYY-MM). */
const FIRST_UNPAID_MONTH = "2026-12";
const DAY_MS = 24 * 60 * 60 * 1000;

export interface HostingDebt {
  /** Vencimiento de la cuota impaga más antigua. */
  dueDate: Date;
  /** Días que quedan antes de la baja. */
  daysLeft: number;
}

/**
 * Devuelve la deuda de hosting a la fecha, o null si no hay cuotas vencidas.
 *
 * @param paidUntil Último mes pago (YYYY-MM). Sin valor, se deben todas las
 * cuotas desde FIRST_UNPAID_MONTH.
 */
export function getHostingDebt(now: Date, paidUntil?: string): HostingDebt | null {
  const paid = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(paidUntil?.trim() ?? "");
  const [firstYear, firstMonth] = FIRST_UNPAID_MONTH.split("-").map(Number);

  // Los meses de Date arrancan en 0, así que el número del mes pago ya es el siguiente.
  const dueDate = paid
    ? new Date(Number(paid[1]), Number(paid[2]), DUE_DAY)
    : new Date(firstYear, firstMonth - 1, DUE_DAY);

  if (now < dueDate) return null;
  const deadline = dueDate.getTime() + GRACE_DAYS * DAY_MS;
  return { dueDate, daysLeft: Math.max(0, Math.ceil((deadline - now.getTime()) / DAY_MS)) };
}
