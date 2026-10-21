import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Script } from "node:vm";
const html = readFileSync(new URL("../public/experience-center/index.html", import.meta.url), "utf8");
test("cuatro experiencias disponibles", () => {
  for (const id of ["360", "sim", "control", "commercial"]) {
    assert.match(html, new RegExp('id="exp-' + id + '"'));
    assert.match(html, new RegExp('data-tab="' + id + '"'));
  }
});
test("JS incrustado con sintaxis válida", () => {
  const match = html.match(/<script>([\s\S]+?)<\/script>/);
  assert.ok(match, "script principal presente");
  assert.doesNotThrow(() => new Script(match[1], { filename: "experience-center.js" }));
});
test("prototipo autónomo sin llamadas externas", () => {
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=['"]https?:/);
  assert.doesNotMatch(html.match(/<script>([\s\S]+?)<\/script>/)?.[1] || "", /\bfetch\s*\(|\bXMLHttpRequest\b|\bSupabase\b|\bStripe\b/);
  assert.match(html, /DEMO · Datos ficticios/);
  assert.match(html, /no se envió ningún correo|No se envió ningún correo/);
});
test("controles básicos y acceso móvil", () => {
  assert.match(html, /name="viewport"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /id="share"/);
  assert.match(html, /id="size"/);
  assert.match(html, /id="price"/);
  assert.match(html, /id="csv-upload"/);
});

test("pestañas accesibles y enlace compartible por fragmento", () => {
  const code = html.match(/<script>([\s\S]+?)<\/script>/)?.[1] || "";
  assert.match(code, /tabindex/);
  assert.match(code, /ArrowRight/);
  assert.match(code, /ArrowLeft/);
  assert.match(code, /history\.replaceState/);
  assert.match(code, /hashchange/);
  assert.match(code, /e\.preventDefault\(\)/);
  assert.match(code, /tabIds\.indexOf\(id\)<0/);
});
