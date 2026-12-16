// Backend base URL. Set NEXT_PUBLIC_API_URL (inlined at build time) to point the frontend elsewhere.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

/** Formats a price in millions, e.g. 7.5 -> "£7.5m". */
export function formatPrice(value: number): string {
  return `£${Number(value).toFixed(1)}m`;
}

/** Signed price change, e.g. 0.3 -> "+£0.3m". */
export function formatChange(value: number): string {
  const v = Number(value);
  return `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}£${Math.abs(v).toFixed(1)}m`;
}
