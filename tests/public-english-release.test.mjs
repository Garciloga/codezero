import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isLocaleBeta, RELEASED_LOCALES } from "../lib/localization/release-policy.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const english = JSON.parse(read("lib/localization/en-complete.json"));

const surfaces = {
  "app/(public)/page.tsx": [
    "Desarrolla experiencia al decidir. Haz visible el talento de tu equipo.",
    "¿Qué ganas con Garciloga?",
    "La visibilidad se limita al rol y a la organización. No se exponen árboles de decisiones personales o respuestas individuales a compañeros por defecto.",
    "Instala la versión web oficial de Garciloga desde Chrome para Android y accede a las funciones publicadas. Las compilaciones APK de prueba se distribuyen por separado; todavía no son instaladores comerciales certificados. Google Play y App Store aún no están disponibles.",
    "Instalar versión web oficial",
  ],
  "app/(public)/descargas/page.tsx": [
    "Tienes dos opciones: instalar Garciloga como aplicación web o descargar una APK beta nativa para probarla y enviarnos comentarios. La beta es experimental y diferente del instalador comercial.",
    "El APK nativo aún no cuenta con una versión de distribución que supere la verificación de firma e integridad. La compilación de depuración 1.3.2 no se publica como instalador oficial.",
    "Si ya instalaste la 1.3.2, no la sustituyas por esta versión anterior.",
  ],
  "app/components/public-mobile-landing.tsx": [
    "Decide, aprende y haz visible tu progreso.",
    "El progreso real se muestra al iniciar sesión.",
  ],
  "app/about/page.tsx": [
    "Experiencia para las personas. Visibilidad para desarrollar talento.",
    "Empresas que necesitan visibilidad del talento",
  ],
};
test("critical public copy has reviewed English equivalents", () => {
  for (const [file, keys] of Object.entries(surfaces)) {
    const source = read(file);
    for (const key of keys) {
      assert.ok(source.includes(key), `Source copy changed without reviewing English: ${file}: ${key}`);
      assert.ok(typeof english[key] === "string" && english[key].trim() && english[key] !== key,
        `Missing translated copy: ${file}: ${key}`);
    }
  }
});
test("official web release does not represent debug APKs as commercially signed", () => {
  const home = read("app/(public)/page.tsx");
  const policy = read("lib/product-status.ts");
  const downloads = read("app/(public)/descargas/page.tsx");
  const android = read("lib/android-approved-release.mjs");
  assert.doesNotMatch(home, /APK Android oficial está disponible/);
  assert.doesNotMatch(policy, /APK Android oficial disponible/);
  assert.match(home, /versión web oficial/);
  assert.match(downloads, /firma de desarrollo/);
  assert.match(android, /distributable:\s*false/);
});

test("Prisma and personal dashboard translate user-facing copy inside their own server components", () => {
  for (const [path, keys] of Object.entries({
    "app/components/detroid/orbit-prisma-panel.tsx": [
      "Cada decisión abre una perspectiva.",
      "Sin información suficiente para calcular el progreso.",
      "Las métricas de Prisma representan consecuencias simuladas. No conceden competencias validadas, certificaciones ni decisiones laborales.",
    ],
    "app/inicio/orbit-home.tsx": [
      "Tu próximo paso conecta aprendizaje, práctica y desarrollo profesional.",
      "Tus competencias aparecerán cuando tengan al menos tres evidencias válidas revisadas. No estimamos niveles.",
      "La lectura de cursos no acredita competencias ni certificados.",
    ],
  })) {
    const source=read(path);
    assert.match(source, /<LocalizedContent>/);
    for (const key of keys) {
      assert.ok(source.includes(key), `Critical copy no longer appears: ${path}: ${key}`);
      assert.ok(english[key] && english[key] !== key, `Missing English: ${path}: ${key}`);
    }
  }
});

test("nested marketing components translate in their own server rendering boundary", () => {
  for (const path of [
    "app/components/public-mobile-landing.tsx",
    "app/components/product-overview.tsx",
    "app/components/product-pillars.tsx",
    "app/components/product-walkthrough.tsx",
  ]) {
    const source = read(path);
    assert.match(source, /import LocalizedContent from/);
    assert.match(source, /<LocalizedContent>/);
    assert.match(source, /<\/LocalizedContent>/);
  }
});


test("English language selector is released without labelling the entire curriculum as certified", () => {
  assert.deepEqual([...RELEASED_LOCALES], ["es", "en", "pt", "fr"]);
  assert.equal(isLocaleBeta("en"), false);
  const selector = read("app/components/localization/language-selector.tsx");
  assert.match(selector, /isLocaleBeta\(value\)/);
  const scope = read("docs/releases/2026-10-30-english-web-stable.md");
  assert.match(scope, /not.*complete, reviewed English localization/i);
});
