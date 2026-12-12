// Backend base URL. Set NEXT_PUBLIC_API_URL (inlined at build time) to point the frontend elsewhere.
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

/** Formats a price in millions, e.g. 7.5 -> "£7.5m". */
export function formatPrice(value: number): string {
  return `£${Number(value).toFixed(1)}m`;
}
