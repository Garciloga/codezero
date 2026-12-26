/**
 * Last-resort protection against accidental publication of credentials in
 * HTML that otherwise looks public. This is not a general PII classifier.
 * We deliberately do NOT filter published support email addresses or names.
 */
const SECRETS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
  /\b(?:sk_live|rk_live|sb_secret)_[a-zA-Z0-9_-]{12,}\b/,
  /\b(?:SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|STRIPE_SECRET_KEY|DATABASE_URL)\s*(?:=|:)\s*["']?[^\s"']{16,}/i,
  /\beyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/,
  /["'](?:access_token|refresh_token|api_key|private_key)["']\s*:\s*["'][^"']{24,}["']/i
];
const HIJACK = [
  /ignore (?:all )?(?:previous|prior|system|developer) instructions/i,
  /ignora (?:todas? )?(?:las )?instrucciones (?:anteriores|del sistema)/i,
  /(?:system prompt|developer message)\s*:\s*(?:you|ignore|override)/i,
  /(?:muestra|revela|env[ií]a|exfiltrate|reveal)\s+(?:las? )?(?:claves? secretas?|tokens? privados?|contraseñas? internas?)/i
];

export function publicSiteTextSafe(text) {
  if (typeof text !== 'string' || text.length > 25000) return false;
  return !SECRETS.some(pattern => pattern.test(text)) &&
         !HIJACK.some(pattern => pattern.test(text));
}
