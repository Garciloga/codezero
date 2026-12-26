import { isIP } from "node:net";

// Deliberately IPv4-only until the full IPv6 egress threat model is audited.
// Reject every IANA special-purpose/private range used by metadata services,
// host networks, carrier-grade NAT, non-public documentation and relays.
export function isPublicIPv4(address) {
  if (typeof address !== "string" || isIP(address) !== 4) return false;
  const [a,b,c] = address.split(".").map(Number);
  return !(
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && ((b === 0 && (c === 0 || c === 2)) ||
                    (b === 88 && c === 99) || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

/** Returns ONE vetted IP that must be supplied to the real TLS socket lookup.
 * ALL returned IPv4 records must be public, not just the first one.
 * IPv6-only destinations are rejected; IPv6 records are never connected to.
 */
export function choosePinnedIPv4(records) {
  const denied = () => {
    const error = new Error("Unsafe outbound DNS answer");
    error.code = "EGRESS_DENIED";
    error.retryable = false;
    throw error;
  };
  if (!Array.isArray(records) || records.length < 1 || records.length > 32) denied();
  const ipv4 = [];
  for (const record of records) {
    if (!record || typeof record !== "object" ||
        (record.family !== 4 && record.family !== 6) ||
        typeof record.address !== "string" ||
        isIP(record.address) !== record.family) denied();
    if (record.family === 4) {
      if (!isPublicIPv4(record.address)) denied();
      ipv4.push(record.address);
    }
  }
  if (!ipv4.length) denied();
  return ipv4[0];
}
