export const APP_TIMEZONE = "America/Sao_Paulo";

/**
 * Retorna a data civil (YYYY-MM-DD) no fuso oficial de Brasília (America/Sao_Paulo),
 * evitando que servidores em UTC (como a Vercel) virem o dia às 21h BRT.
 */
export function getHojeIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}
