import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIPv4, choosePinnedIPv4 } from "../lib/integration-engine/egress-addresses.mjs";

test("reject nonpublic IPv4 and IPv6 with native node:net", () => {
  const denied = ["0.1.2.3","10.0.0.1","100.64.1.1","100.127.255.255",
    "127.0.0.1","169.254.169.254","172.16.1.1","172.31.255.255",
    "192.0.0.9","192.0.2.1","192.88.99.5","192.168.0.1",
    "198.18.1.1","198.19.1.1","198.51.100.2","203.0.113.1",
    "224.0.0.1","240.0.0.1","255.255.255.255","::1","::ffff:127.0.0.1",
    "001.1.1.1","1.1.1.256"];
  for (const value of denied) assert.equal(isPublicIPv4(value), false, value);
  for (const value of ["1.1.1.1","8.8.8.8","9.9.9.9","208.67.222.222"]) {
    assert.equal(isPublicIPv4(value), true, value);
  }
});

test("pin a verified public IPv4, never private rebound addresses", () => {
  assert.equal(choosePinnedIPv4([{family:6,address:"2606:4700:4700::1111"},
    {family:4,address:"8.8.8.8"}]), "8.8.8.8");
  for (const list of [[],null,[{family:4,address:"127.0.0.1"}],
    [{family:4,address:"8.8.8.8"},{family:4,address:"10.0.0.5"}],
    [{family:6,address:"::1"}],[{family:4,address:"1.2.3.4"},null],
    [{family:4,address:"garbage"}],[{family:8,address:"8.8.8.8"}],
    Array(33).fill({family:4,address:"8.8.8.8"})]) {
    assert.throws(() => choosePinnedIPv4(list), {code:"EGRESS_DENIED",retryable:false});
  }
});
