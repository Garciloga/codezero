import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { IntegrationError } from "./core.mjs";

const invalid = (code, message) => { throw Object.assign(new IntegrationError(code, message), { retryable: false }); };
const validSecret = secret => {
  if (typeof secret !== "string" || secret.length < 32 || secret.length > 4096) invalid("INVALID_SECRET", "secret not available");
};
const validBody = body => {
  if (typeof body !== "string" || Buffer.byteLength(body, "utf8") > 65536) invalid("INVALID_BODY", "webhook payload exceeds limit");
};
const mac = (secret, timestamp, body) =>
  createHmac("sha256", secret).update(String(timestamp) + "." + body, "utf8").digest("hex");

/** Sign exact raw bytes (UTF-8) with short-lived timestamp to prevent tampering. */
export function signWebhook({ secret, body, timestamp = Math.floor(Date.now() / 1000) }) {
  validSecret(secret); validBody(body);
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) invalid("INVALID_INPUT", "invalid timestamp");
  return "t=" + timestamp + ",v1=" + mac(secret, timestamp, body);
}

/** Signature verification does not itself persist replay IDs: feed event IDs to the idempotent engine. */
export function verifyWebhookSignature({ secret, body, signature, nowSeconds = Math.floor(Date.now() / 1000), toleranceSeconds = 300 }) {
  validSecret(secret); validBody(body);
  if (typeof signature !== "string" || signature.length > 600 ||
      !Number.isSafeInteger(nowSeconds) || !Number.isSafeInteger(toleranceSeconds) ||
      toleranceSeconds < 1 || toleranceSeconds > 900) invalid("INVALID_SIGNATURE", "invalid signature");
  const pairs = signature.split(",").map(s => s.trim().split("="));
  const times = pairs.filter(p => p.length === 2 && p[0] === "t");
  const variants = pairs.filter(p => p.length === 2 && p[0] === "v1" && /^[0-9a-f]{64}$/.test(p[1]));
  if (times.length !== 1 || variants.length < 1 || variants.length > 4 || !/^\d{1,12}$/.test(times[0][1])) {
    invalid("INVALID_SIGNATURE", "invalid signature");
  }
  const timestamp = Number(times[0][1]);
  if (!Number.isSafeInteger(timestamp) || Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    invalid("EXPIRED_SIGNATURE", "signature has expired");
  }
  const expected = Buffer.from(mac(secret, timestamp, body), "hex");
  if (!variants.some(p => timingSafeEqual(expected, Buffer.from(p[1], "hex")))) {
    invalid("INVALID_SIGNATURE", "invalid signature");
  }
  return true;
}

/**
 * Vault-backed inbound signing key rollover. The resolver provides secret
 * material transiently (never in workflow configuration or DB rows). Prior
 * secret must have an explicit expiry, bounded to the next 24 hours.
 *
 * Both eligible keys are checked to avoid revealing which key verified via
 * immediate early return. This does NOT replace event deduplication.
 */
export function verifyRotatedWebhookSignature({
  activeSecret,previousSecret=null,previousValidUntilSeconds=null,
  body,signature,nowSeconds=Math.floor(Date.now()/1000),toleranceSeconds=300,
}={}) {
  validSecret(activeSecret);
  if(previousSecret!==null){
    validSecret(previousSecret);
    if(!Number.isSafeInteger(previousValidUntilSeconds) ||
       previousValidUntilSeconds<0 ||
       previousValidUntilSeconds>nowSeconds+86400){
      invalid("INVALID_CONFIG","previous signing key expiry is invalid");
    }
  } else if(previousValidUntilSeconds!==null){
    invalid("INVALID_CONFIG","expiry supplied without previous key");
  }
  let verified=false,expired=false;
  const keys=[activeSecret];
  if(previousSecret!==null && nowSeconds<=previousValidUntilSeconds)keys.push(previousSecret);
  for(const key of keys){
    try{
      verifyWebhookSignature({secret:key,body,signature,nowSeconds,toleranceSeconds});
      verified=true;
    }catch(error){
      if(error?.code==="EXPIRED_SIGNATURE")expired=true;
      else if(error?.code!=="INVALID_SIGNATURE")throw error;
    }
  }
  if(!verified)invalid(expired?"EXPIRED_SIGNATURE":"INVALID_SIGNATURE",
    "webhook signature not verified");
  return true;
}

/** Explicit trusted egress destinations only; separate infrastructure must enforce DNS/IP egress policy. */
export function validateWebhookDestination(value, allowHosts) {
  if (!Array.isArray(allowHosts) || !allowHosts.length) invalid("CONFIG_ERROR", "no outbound allowlist");
  let url;
  try { url = new URL(value); } catch { invalid("INVALID_DESTINATION", "invalid webhook URL"); }
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.hash ||
      url.port && url.port !== "443" || isIP(hostname) ||
      !/^[a-z0-9.-]+$/.test(hostname) ||
      hostname === "localhost" || hostname.endsWith(".localhost") ||
      !allowHosts.some(host => typeof host === "string" && host.toLowerCase() === hostname)) {
    invalid("INVALID_DESTINATION", "destination is not allowlisted HTTPS");
  }
  return url.toString();
}

/** Adapter for the core action registry: no raw secrets in workflow definitions. */
// Raw adapter requires an explicit transport. Production callers should use
// makeHardenedOutboundWebhookHandler() from egress.mjs, which pins DNS to TLS.
export function makeOutboundWebhookHandler({ allowHosts, resolveSecret, authorizeEgress, fetchImpl, timeoutMs = 8000 } = {}) {
  if (typeof resolveSecret !== "function" || typeof authorizeEgress !== "function" || typeof fetchImpl !== "function" ||
      !Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    invalid("CONFIG_ERROR", "invalid outbound connector configuration");
  }
  return async ({ tenantId, event, idempotencyKey, configuration, signal }) => {
    // The workflow engine supplies a cooperative AbortSignal. The webhook
    // must not keep sending a request after cancellation or a worker timeout.
    if (signal !== undefined && (typeof signal?.aborted !== "boolean" ||
        typeof signal?.addEventListener !== "function")) {
      invalid("INVALID_INPUT", "invalid outbound cancellation signal");
    }
    const cancelled=()=>{
      if(signal?.aborted)throw Object.assign(
        new IntegrationError("ACTION_CANCELLED","integration action cancelled"),
        {retryable:true});
    };
    cancelled();
    if (!configuration || typeof configuration.secretRef !== "string" ||
        !/^[a-zA-Z0-9_.-]{1,128}$/.test(configuration.secretRef)) {
      invalid("INVALID_CREDENTIAL_REF", "missing credential reference");
    }
    const destination = validateWebhookDestination(configuration.endpoint, allowHosts);
    // Egress authorization MUST validate tenant policy and enforce resolved IP
    // restrictions using the same transport. DNS-only prechecks are insufficient
    // against rebinding. No secret is loaded or network call made until approved.
    let permitted = false;
    try { permitted = (await authorizeEgress({ tenantId, destination })) === true; }
    catch { /* deny on policy or DNS failures */ }
    if (!permitted) invalid("EGRESS_DENIED", "secure egress policy rejected request");
    cancelled();
    const secret = await resolveSecret({ tenantId, secretRef: configuration.secretRef });
    cancelled();
    validSecret(secret);
    const body = JSON.stringify({ idempotencyKey, event });
    validBody(body);
    const timeoutSignal=AbortSignal.timeout(timeoutMs);
    const requestSignal=signal===undefined ? timeoutSignal : AbortSignal.any([signal,timeoutSignal]);
    let response;
    try {
      cancelled();
      response = await fetchImpl(destination, { method: "POST", redirect: "error",
        signal: requestSignal,
        headers: { "content-type": "application/json", "x-garciloga-signature": signWebhook({ secret, body }),
          "x-garciloga-event-id": event.id, "idempotency-key": idempotencyKey },
        body });
    } catch (error) {
      // Worker cancellation takes precedence over network failures so the
      // caller can distinguish intentional aborts from transient DNS faults.
      cancelled();
      // Preserve only known fail-closed transport denials. Sanitized codes
      // prevent private/rebound DNS and overlarge responses from being retried
      // indefinitely by the workflow engine. Never disclose resolver details.
      if (error?.retryable === false &&
          ["EGRESS_DENIED","EGRESS_RESPONSE_LIMIT","EGRESS_ABORTED"].includes(error.code)) {
        invalid(error.code, "outbound request denied");
      }
      throw Object.assign(new Error("outbound request failed"),
        { retryable: true, code: "NETWORK_FAILURE" });
    }
    cancelled();
    if (response && response.ok === true) return;
    const status = Number(response?.status ?? 0);
    const retryable = status === 429 || status >= 500 || status === 0;
    throw Object.assign(new Error("outbound delivery failed"), { retryable, code: "HTTP_" + status });
  };
}

/** Framework-neutral entry point: caller resolves trusted tenant and privileged actor, never from webhook JSON. */
export function makeIncomingWebhookConsumer({
  engine, resolveSecret, providerId, maxEventAgeSeconds = 86400,
  maxFutureSkewSeconds = 300,
} = {}) {
  if (!engine || typeof engine.publish !== "function" || typeof resolveSecret !== "function" ||
      typeof providerId !== "string" || !/^[a-z][a-z0-9_.-]{0,40}$/.test(providerId) ||
      !Number.isSafeInteger(maxEventAgeSeconds) || maxEventAgeSeconds < 60 ||
      maxEventAgeSeconds > 604800 || !Number.isSafeInteger(maxFutureSkewSeconds) ||
      maxFutureSkewSeconds < 0 || maxFutureSkewSeconds > 300) {
    invalid("CONFIG_ERROR", "invalid inbound connector configuration");
  }
  return async ({ tenantId, actor, signature, rawBody, nowSeconds }) => {
    // Resolve the tenant from trusted host authentication before consulting
    // the tenant's vault. The engine still independently checks permissions
    // when publishing, but vault reads must also fail closed.
    if(typeof tenantId!=="string" ||
       !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(tenantId) ||
       !actor || actor.tenantId!==tenantId){
      invalid("FORBIDDEN","webhook tenant context invalid");
    }
    validBody(rawBody);
    const secret = await resolveSecret({ tenantId, providerId });
    if(typeof secret==="string"){
      verifyWebhookSignature({ secret, body: rawBody, signature, nowSeconds });
    }else{
      if(!secret || typeof secret!=="object" || Array.isArray(secret)){
        invalid("INVALID_SECRET","trusted signing keys missing");
      }
      verifyRotatedWebhookSignature({
        activeSecret:secret.activeSecret,
        previousSecret:secret.previousSecret??null,
        previousValidUntilSeconds:secret.previousValidUntilSeconds??null,
        body:rawBody,signature,nowSeconds,
      });
    }
    let parsed;
    try { parsed = JSON.parse(rawBody); } catch { invalid("INVALID_BODY", "invalid JSON"); }
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object" ||
        typeof parsed.id !== "string" || typeof parsed.type !== "string") {
      invalid("INVALID_BODY", "webhook event contract invalid");
    }
    // Signed event occurrence time prevents old providers/events from being
    // replayed after tenant-scoped database deduplication retention expires.
    // Clock comes from the trusted host (not a request body field).
    const eventTime=typeof parsed.occurredAt==="string"
      ? Date.parse(parsed.occurredAt) : NaN;
    if(!Number.isFinite(eventTime) || !Number.isSafeInteger(nowSeconds ?? Math.floor(Date.now()/1000))){
      invalid("INVALID_EVENT_AGE","signed occurrence time required");
    }
    const receivedMs=(nowSeconds ?? Math.floor(Date.now()/1000))*1000;
    if(eventTime < receivedMs-maxEventAgeSeconds*1000 ||
       eventTime > receivedMs+maxFutureSkewSeconds*1000){
      invalid("INVALID_EVENT_AGE","event occurrence outside allowed time window");
    }
    // A caller-controlled tenantId in the payload is intentionally ignored.
    return engine.publish({ id: providerId + "." + parsed.id, tenantId,
      type: parsed.type, version: parsed.version, occurredAt: parsed.occurredAt, payload: parsed.payload }, actor);
  };
}
