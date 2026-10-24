/** Public channels confirmed by the owner on 24 October 2026. */
export function supportContact(env = process.env) {
  const email = (env.GARCILOGA_SUPPORT_EMAIL ?? 'codesceroofficial@gmail.com').trim();
  const phone = (env.GARCILOGA_SUPPORT_WHATSAPP ?? '+525533881002').trim();
  const validEmail = email.length <= 254 && /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,}$/i.test(email);
  // E.164 country code and number, explicitly configured by the operator.
  const validPhone = /^\+?[1-9]\d{7,14}$/.test(phone);
  return {
    email: validEmail ? email : null,
    emailHref: validEmail ? `mailto:${email}` : null,
    whatsappHref: validPhone ? `https://wa.me/${phone.replace(/^\+/, '')}` : null,
  };
}
