import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";

const file=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");

test("el formulario distingue contraseñas reutilizadas de enlaces caducados",()=>{
 const page=file("app/reset-password/page.tsx");
 assert.match(page,/error\.code === "same_password"/);
 assert.match(page,/distinta de la anterior/);
 assert.match(page,/error\.code === "session_not_found"/);
 assert.doesNotMatch(page,/setMsg\("El enlace puede haber expirado\./);
});

test("recuperación de Garciloga tiene un único remitente y nunca solicita una sexta cuenta",()=>{
 const auth=file("lib/garciloga-auth-recovery.ts");
 assert.match(auth,/acceso@garciloga\.com/);
 assert.match(auth,/Restablece tu contraseña/);
 assert.doesNotMatch(auth,/noreply@|seguridad@|supabase\.io/);
});

test("flujo backend usa generateLink + Resend y aplica límites y bandera de activación",()=>{
 const route=file("app/api/auth/recovery/route.ts");
 assert.match(route,/admin\.auth\.admin\.generateLink\(\{type:"recovery",email\}\)/);
 assert.match(route,/https:\/\/api\.resend\.com\/emails/);
 assert.match(route,/GARCILOGA_AUTH_EMAIL_RESEND/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/return generic\(\)/);
 assert.doesNotMatch(route,/service_role|SUPABASE_SECRET_KEY.*console\.log/);
});

test("enlace de recuperación exige confirmación humana por POST",()=>{
 const confirm=file("app/api/auth/recovery/confirm/route.ts");
 assert.match(confirm,/export async function GET/);
 assert.match(confirm,/export async function POST/);
 assert.match(confirm,/type:"recovery"/);
 assert.match(confirm,/form action="\/api\/auth\/recovery\/confirm" method="post"/);
 assert.match(confirm,/Referrer-Policy/);
 assert.match(confirm,/no-referrer/);
 assert.match(confirm,/Cache-Control/);
});

test("la invitación empresarial usa nombre Garciloga y enlace a la suite",()=>{
 const source=file("lib/company-invitation-delivery.ts");
 assert.match(source,/Garciloga <acceso@garciloga\\.com>/);
 assert.match(source,/Garciloga \\| Invitación a tu equipo/);
 assert.match(source,/https:\\/\\/api\\.resend\\.com\\/emails/);
 assert.match(source,/Aceptar invitación/);
 assert.match(source,/CODEZERO_INVITATION_EMAIL/);
});

test("el inicio de sesión conserva el flujo original mientras se habilita el remitente oficial",()=>{
 const login=file("app/(public)/login/page.tsx");
 assert.match(login,/fetch\("\/api\/auth\/recovery"/);
 assert.match(login,/custom\.status === 503/);
 assert.match(login,/supabase\.auth\.resetPasswordForEmail/);
});

test("valida destino confiable y enlaces de 64 caracteres sin enviar correo",()=>{
 const js=String.raw`
import assert from "node:assert/strict";
import {garcilogaAppOrigin,garcilogaRecoveryLink,garcilogaRecoveryMessage} from "./lib/garciloga-auth-recovery.ts";
assert.equal(garcilogaAppOrigin("https://garciloga.com"),"https://garciloga.com");
assert.equal(garcilogaAppOrigin("https://qa-garciloga.vercel.app"),"https://qa-garciloga.vercel.app");
for(const value of ["http://garciloga.com","https://evil.test","https://garciloga.com.evil.test","https://garciloga.com/bad"]) assert.throws(()=>garcilogaAppOrigin(value));
const link=garcilogaRecoveryLink("https://garciloga.com","a".repeat(64));
assert.match(link,/^https:\/\/garciloga\.com\/api\/auth\/recovery\/confirm\?token_hash=/);
assert.throws(()=>garcilogaRecoveryLink("https://garciloga.com","bad"));
const m=garcilogaRecoveryMessage(link);
assert.match(m.html,/Garciloga/); assert.match(m.text,/Garciloga/);
assert.doesNotMatch(m.html,/Supabase/);
`;
 const run=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","-e",js],{cwd:new URL("../",import.meta.url),encoding:"utf8",timeout:10000});
 assert.equal(run.status,0,(run.stderr||"").slice(0,1200));
});
