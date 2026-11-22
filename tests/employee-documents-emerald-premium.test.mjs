import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = source("app/documentos/documentos.module.css");
const mine = source("app/documentos/page.tsx");
const firmas = source("app/documentos/firmas/page.tsx");
const persona = source("app/documentos/persona/[userId]/page.tsx");
const archive = source("app/documentos/archive-client.tsx");
const signatures = source("app/documentos/signatures-panel.tsx");

test("Emerald Premium: the dark hero always has readable white headings and lead text", () => {
  assert.match(css, /\/\* Emerald Premium · Documentos y Firmas/);
  assert.match(css, /\.hero h1\{[\s\S]*?color:#fff!important/);
  assert.match(css, /\.hero \.lead\{[\s\S]*?color:#def6e9!important/);
  assert.match(css, /\.btn,\.uploadBtn\{[\s\S]*?color:#fff!important/);
});

test("responsive layout keeps signatures, folder controls and document selection usable", () => {
  assert.match(css, /@media \(max-width:720px\)\{/);
  assert.match(css, /\.formGrid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css, /\.check\{display:block;grid-area:check\}/);
  assert.match(css, /\.file:not\(:has\(> \.check\)\)/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /\.page:has\(\.uploadBar\)\{padding-bottom:calc\(260px \+ env\(safe-area-inset-bottom,0px\)\)\}/);
  assert.match(css, /\.file:not\(:has\(> \.check\)\)\{grid-template-columns:auto minmax\(0,1fr\) auto auto\}/);
});

test("signature counters only count server-authorized rows, never a cross-tenant lookup", () => {
  assert.match(firmas, /const visibleRows = "error" in overview \? \[\] : overview\.canManage \? \[\.\.\.overview\.mine, \.\.\.overview\.team\] : overview\.mine/);
  assert.match(firmas, /const pendingCount = visibleRows\.filter/);
  assert.match(firmas, /const overdueCount = visibleRows\.filter/);
  assert.match(firmas, /aria-label="Resumen de solicitudes"/);
  assert.match(firmas, /await documentsActor\(null, ctx\.organizationId/);
});

test("employee has a direct link to an already authorized signatures page", () => {
  assert.match(mine, /<div className=\{s\.heroActions\}>[\s\S]*?Firmas y acuses<\/Link>/);
  assert.match(mine, /\(ctx\.isAdmin \|\| ctx\.isLeader\) && <Link[\s\S]*?Archiveros del equipo/);
  assert.match(firmas, /await documentsPageContext\(empresa\)/);
  assert.match(mine, /Array\.isArray\(signatures\) && <SignaturesPanel/);
  assert.match(mine, /ownerUserId=\{ctx\.userId\}/);
  assert.match(mine, /scope="SELF"/);
  assert.match(mine, /rows=\{signatures\}/);
});

test("redesign leaves server access checks and existing signature controls in place", () => {
  assert.match(persona, /await resolveAccess\(actor, userId\)/);
  assert.match(persona, /if \(!access\) notFound\(\)/);
  assert.match(archive, /\{can\.manageFolders &&/);
  assert.match(archive, /\{can\.setVisibility &&/);
  assert.match(archive, /\{f\.canDelete &&/);
  assert.match(signatures, /management && <form className=\{s\.sigForm\}/);
  assert.match(signatures, /const mine = !management && row\.status === "PENDING"/);
});
