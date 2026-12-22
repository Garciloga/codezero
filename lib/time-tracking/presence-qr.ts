const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Host impreso en los QR de sucursal (ver app/presence-screen). */
const OFFICIAL_ORIGIN = "https://garciloga.com";

/**
 * Extrae el token de un QR de presencia. Acepta el enlace que muestra la pantalla de la sucursal
 * (/p/<token>), el enlace con ?presenceToken= y el token solo. Rechaza cualquier otro sitio.
 * La vigencia, la sucursal y la ubicación las valida siempre el servidor.
 */
export function readPresenceToken(raw: string, currentOrigin: string): string | null {
  const text = raw.trim();
  if (UUID.test(text)) return text;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.origin !== currentOrigin && url.origin !== OFFICIAL_ORIGIN) return null;
  const token = /^\/p\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? url.searchParams.get("presenceToken");
  return token && UUID.test(token) ? token : null;
}
