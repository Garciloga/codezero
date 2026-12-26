import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const shell=readFileSync(new URL("../app/components/vivo-shell.tsx",import.meta.url),"utf8");
const endpoint=readFileSync(new URL("../app/api/notifications/route.ts",import.meta.url),"utf8");
test("sin sesión, las páginas públicas no montan la campana que solicita avisos protegidos",()=>{
  assert.match(shell,/\{authenticated&&<NotificationBell userId=\{userId\}\/>\}<LanguageSelector\s*\/>/);
  assert.match(shell,/\|\| !authenticated/);
});
test("la API de avisos mantiene 401 cuando no hay sesión",()=>{
  assert.match(endpoint,/new Response\(null,\{status:401,headers\}\)/);
  assert.match(endpoint,/await loadNotices\(\)/);
});
test("las vistas autenticadas conservan el centro de avisos",()=>{
  const toolbar=shell.slice(shell.lastIndexOf('<div className="vivo-toolbar">'));
  assert.match(toolbar,/<NotificationBell userId=\{userId\}\/><LanguageSelector\s*\/>/);
});
