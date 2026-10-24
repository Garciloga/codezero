// The Vercel Live preview comment widget is not part of Garciloga. Keep
// application runtime errors and all first-party HTTP/CSP failures visible.
// Ignore only CSP or 401 diagnostics tied to this one known preview script.
const LIVE_SCRIPT="https://vercel.live/_next-live/feedback/feedback.js";
const feedbackPath=/^https:\/\/vercel\.live\/_next-live\/feedback\/feedback\.js(?:[?#]|$)/;
const diagnostic=/Content Security Policy|script-src|Refused to load|Loading the script|Failed to load resource|(?:^|\W)401(?:\W|$)|net::ERR_(?:BLOCKED_BY_CLIENT|FAILED)/i;
export function isKnownVercelFeedbackNoise(message,sourceUrl=""){
  if(typeof message!=="string") return false;
  const where=typeof sourceUrl==="string"?sourceUrl:"";
  const fromFeedback=feedbackPath.test(where);
  const namesFeedback=message.includes(LIVE_SCRIPT);
  return (fromFeedback||namesFeedback) && diagnostic.test(message);
}
