import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EMBED_PATH, embedFrameAncestors, embedHeaders, embedSnippet, parseEmbedOrigins } from "../lib/service360/web-embed.ts";

test("parses allowed origins strictly", () => {
  assert.deepEqual(parseEmbedOrigins("https://Shop.Example.com/\nhttps://help.example.com:8443, https://shop.example.com"),
    ["https://help.example.com:8443", "https://shop.example.com"]);
  assert.deepEqual(parseEmbedOrigins(""), []);
  for (const bad of ["http://a.example.com", "https://*.example.com", "https://a.example.com/path", "https://localhost",
    "https://a.io; script-src *", "javascript:alert(1)", "https://a.io 'unsafe-inline'"])
    assert.equal(parseEmbedOrigins(bad), null, bad);
  assert.equal(parseEmbedOrigins(Array.from({ length: 6 }, (_, i) => `https://s${i}.example.com`).join("\n")), null);
  assert.equal(parseEmbedOrigins(42), null);
});

test("frame-ancestors never widens beyond validated origins", () => {
  assert.equal(embedFrameAncestors([]), "frame-ancestors 'none'");
  assert.equal(embedFrameAncestors(null), "frame-ancestors 'none'");
  assert.equal(embedFrameAncestors(["https://a.example.com", "* 'unsafe-inline'", 7]), "frame-ancestors https://a.example.com");
  const headers = embedHeaders(["https://a.example.com"]);
  assert.match(headers["Content-Security-Policy"], /frame-ancestors https:\/\/a\.example\.com;/);
  assert.match(headers["Content-Security-Policy"], /connect-src 'self'/);
  assert.equal(headers["Cache-Control"], "private, no-store, max-age=0");
  assert.equal(Object.keys(headers).some((key) => key.toLowerCase() === "x-frame-options"), false);
});

test("embed path and snippet", () => {
  const id = "00000000-0000-4000-8000-0000000000ab";
  assert.equal(EMBED_PATH.exec(`/service-360/embed/${id}`)?.[1], id);
  assert.equal(EMBED_PATH.exec(`/service-360/embed/${id}/x`), null);
  assert.equal(embedSnippet("https://app.example.com", id, "fr"),
    `<script src="https://app.example.com/service360-widget.js" data-channel="${id}" data-lang="fr" defer></script>`);
});

test("only the embed route escapes the global frame denial", () => {
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /source: "\/:path\(\(\?!service-360\/embed\/\)\.\*\)"/);
  const proxy = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
  assert.match(proxy, /service360_web_embed/);
  const loader = readFileSync(new URL("../public/service360-widget.js", import.meta.url), "utf8");
  assert.match(loader, /\/service-360\/embed\//);
  assert.doesNotMatch(loader, /innerHTML|eval\(|document\.write/);
});
