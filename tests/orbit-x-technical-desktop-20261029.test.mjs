import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const page = read("app/technical-addon/page.tsx");
const style = read("app/technical-addon/orbit-desktop.module.css");

test("technical addon retains server-only entitlement, pricing and waitlist behavior", () => {
 for (const fragment of [
  'workspaceUser()', 'if(!session)redirect("/login")',
  'TECHNICAL_ADDON_OFFERS.map(offer=>',
  'technicalLegacyAccess(session.profile.plan_name,session.profile.role)',
  'catalog.get(offer.key)==="coming_soon"',
  '<AddonWaitlistButton addonKey={offer.key}',
  'Tu acceso actual no cambia',
  'Estos precios todavía no generan cobros',
  'No hay una fecha prometida.'
 ]) assert.ok(page.includes(fragment), fragment);
});

test("approved PC composition exposes visual hero, useful sections and preserved actions", () => {
 for (const fragment of [
  'styles.heroGraphic', 'styles.heroActions', 'styles.accessMark',
  'styles.benefits', 'styles.benefitGrid', 'styles.pricing',
  'Práctica', 'Integra herramientas', 'Potencia tu perfil', 'Aprende a tu ritmo'
 ]) {
  if (fragment === "Práctica") assert.ok(page.includes("Practica con proyectos"));
  else assert.ok(page.includes(fragment), fragment);
 }
 assert.match(page, /href="\/learn\/1"/);
 assert.match(page, /href="\/practice"/);
 assert.match(page, /href="\/modules"/);
 assert.match(style, /@media screen and \(min-width:901px\)/);
 assert.match(style, /\.heroGraphic,\.heroActions,\.benefits\{display:none\}/);
 assert.match(style, /@media \(prefers-reduced-motion:reduce\)/);
});
