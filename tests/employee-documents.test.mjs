import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {
  MB, EMPLOYEE_MAX_BYTES, MANAGEMENT_MAX_BYTES, scopeOf, canSeeFile, canUpload, canManageFolders, canSetVisibility, canLock, canDeleteFile,
  initialVisibility, maxUploadBytes, uploaderRole, sniffKind, extensionMatches, sanitizeFilename, sanitizeFolderName, objectPathFor,
} from "../lib/employee-documents/policy.ts";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const ORG = "11111111-1111-4111-8111-111111111111";
const ids = {admin: "a0", leader: "l0", otherLeader: "l1", member: "m0", other: "m1", outsider: "x0"};
const admin = {userId: ids.admin, role: "admin"}, owner = {userId: "o0", role: "owner"};
const leader = {userId: ids.leader, role: "manager"}, supervisor = {userId: "s0", role: "supervisor"};
const otherLeader = {userId: ids.otherLeader, role: "manager"};
const member = {userId: ids.member, role: "learner"};
const directReport = {userId: ids.member, reportsTo: ids.leader, active: true};
const stranger = {userId: ids.other, reportsTo: ids.otherLeader, active: true};

test("alcance: persona solo el suyo, team leader solo su equipo directo, admin toda la empresa", () => {
  assert.equal(scopeOf(member, directReport), "SELF");
  assert.equal(scopeOf(member, stranger), "NONE");
  assert.equal(scopeOf(leader, directReport), "MANAGER");
  assert.equal(scopeOf(leader, stranger), "NONE");
  assert.equal(scopeOf(otherLeader, directReport), "NONE");
  assert.equal(scopeOf(admin, stranger), "ADMIN");
  assert.equal(scopeOf(owner, directReport), "ADMIN");
});

test("team leader NO hereda jerarquía hacia abajo: el reporte de un reporte no cuenta", () => {
  const grandchild = {userId: "g0", reportsTo: ids.member, active: true};
  assert.equal(scopeOf(leader, grandchild), "NONE");
  assert.equal(scopeOf(supervisor, {userId: "z", reportsTo: "s0", active: true}), "MANAGER");
});

test("un team leader sin reports_to ni relación no ve a nadie; una persona inactiva queda fuera para su líder", () => {
  assert.equal(scopeOf(leader, {userId: "n", reportsTo: null, active: true}), "NONE");
  assert.equal(scopeOf(leader, {...directReport, active: false}), "NONE");
  assert.equal(scopeOf(member, {...directReport, active: false}), "NONE");
  assert.equal(scopeOf(admin, {...directReport, active: false}), "ADMIN"); // admin conserva el expediente
});

test("la persona ve lo publicado y lo que ella subió; gestión ve todo", () => {
  const hidden = {uploadedBy: ids.leader, visibility: "MANAGEMENT_ONLY", locked: false};
  const shown = {uploadedBy: ids.leader, visibility: "EMPLOYEE_VISIBLE", locked: false};
  const own = {uploadedBy: ids.member, visibility: "EMPLOYEE_VISIBLE", locked: false};
  assert.equal(canSeeFile("SELF", member, hidden), false);
  assert.equal(canSeeFile("SELF", member, shown), true);
  assert.equal(canSeeFile("SELF", member, own), true);
  for (const scope of ["MANAGER", "ADMIN"]) { assert.equal(canSeeFile(scope, leader, hidden), true); assert.equal(canSeeFile(scope, leader, own), true); }
  assert.equal(canSeeFile("NONE", member, shown), false);
});

test("subir: todos con acceso; carpetas, visibilidad y bloqueo: solo gestión", () => {
  for (const scope of ["SELF", "MANAGER", "ADMIN"]) assert.equal(canUpload(scope), true);
  assert.equal(canUpload("NONE"), false);
  assert.equal(canManageFolders("SELF"), false);
  assert.equal(canSetVisibility("SELF"), false);
  assert.equal(canLock("SELF"), false);
  for (const scope of ["MANAGER", "ADMIN"]) { assert.equal(canManageFolders(scope), true); assert.equal(canSetVisibility(scope), true); assert.equal(canLock(scope), true); }
});

test("borrar: la persona solo lo suyo y no bloqueado; gestión siempre", () => {
  const own = {uploadedBy: ids.member, visibility: "EMPLOYEE_VISIBLE", locked: false};
  assert.equal(canDeleteFile("SELF", member, own), true);
  assert.equal(canDeleteFile("SELF", member, {...own, locked: true}), false);
  assert.equal(canDeleteFile("SELF", member, {...own, uploadedBy: ids.leader}), false);
  assert.equal(canDeleteFile("MANAGER", leader, {...own, locked: true}), true);
  assert.equal(canDeleteFile("ADMIN", admin, own), true);
});

test("visibilidad inicial: la persona sube visible; gestión sube solo gestión salvo que publique", () => {
  assert.equal(initialVisibility("SELF"), "EMPLOYEE_VISIBLE");
  assert.equal(initialVisibility("SELF", "MANAGEMENT_ONLY"), "EMPLOYEE_VISIBLE"); // no existe "solo yo"
  assert.equal(initialVisibility("MANAGER"), "MANAGEMENT_ONLY");
  assert.equal(initialVisibility("ADMIN", "EMPLOYEE_VISIBLE"), "EMPLOYEE_VISIBLE");
});

test("tope por rol de quien sube: persona 10 MB; team leader y admin 50 MB", () => {
  assert.equal(EMPLOYEE_MAX_BYTES, 10 * MB);
  assert.equal(MANAGEMENT_MAX_BYTES, 50 * MB);
  assert.equal(maxUploadBytes("learner"), 10 * MB);
  for (const r of ["manager", "supervisor", "admin", "owner"]) assert.equal(maxUploadBytes(r), 50 * MB);
  assert.equal(uploaderRole("learner"), "EMPLOYEE");
  assert.equal(uploaderRole("supervisor"), "MANAGER");
  assert.equal(uploaderRole("owner"), "ADMIN");
});

test("firma de bytes: no se confía en la extensión ni en el MIME", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7\n");
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
  assert.equal(sniffKind(pdf, "a.pdf"), "pdf");
  assert.equal(sniffKind(zip, "a.docx"), "docx");
  assert.equal(sniffKind(zip, "a.xlsx"), "xlsx");
  assert.equal(sniffKind(zip, "a.zip"), null);
  assert.equal(sniffKind(zip, "a.pptx"), null);
  assert.equal(sniffKind(png, "a.png"), "png");
  assert.equal(sniffKind(jpg, "a.jpg"), "jpeg");
  assert.equal(sniffKind(heic, "a.heic"), "heic");
  assert.equal(sniffKind(new TextEncoder().encode("MZ\x90\x00 ejecutable"), "virus.pdf"), null);
  assert.equal(sniffKind(new TextEncoder().encode("<html><script>alert(1)</script>"), "a.pdf"), null);
  assert.equal(sniffKind(new Uint8Array(), "a.pdf"), null);
  assert.equal(extensionMatches("pdf", "a.pdf"), true);
  assert.equal(extensionMatches("pdf", "a.png"), false); // un PDF que se llama .png no pasa
  assert.equal(extensionMatches("jpeg", "foto.JPG"), true);
});

test("nombres: sin rutas, sin caracteres de control; carpetas sin diagonales", () => {
  assert.equal(sanitizeFilename("../../etc/passwd.pdf"), "passwd.pdf");
  assert.equal(sanitizeFilename("C:\\Users\\x\\contrato.pdf"), "contrato.pdf");
  assert.equal(sanitizeFilename('a"b<c>.pdf'), "abc.pdf");
  assert.equal(sanitizeFilename("   "), null);
  assert.equal(sanitizeFilename(".hidden.pdf"), "hidden.pdf");
  assert.ok(sanitizeFilename("x".repeat(500) + ".pdf").length <= 200);
  assert.ok(sanitizeFilename("x".repeat(500) + ".pdf").endsWith(".pdf"));
  assert.equal(sanitizeFolderName("  Nómina  2026 "), "Nómina 2026");
  assert.equal(sanitizeFolderName("a/b"), null);
  assert.equal(sanitizeFolderName("a\\b"), null);
  assert.equal(sanitizeFolderName(""), null);
  assert.equal(sanitizeFolderName("x".repeat(81)), null);
  assert.equal(sanitizeFolderName(42), null);
});

test("la ruta en storage no incluye el nombre original", () => {
  const path = objectPathFor(ORG, ids.member, "2f1b0000-0000-4000-8000-000000000000");
  assert.equal(path, `${ORG}/${ids.member}/2f1b0000-0000-4000-8000-000000000000`);
  assert.ok(!path.includes("."));
});

// ---------------------------------------------------------------- contrato estático de BD, API y menú

const migration = read("supabase/migrations/20261113190000_employee_documents.sql");
test("migración: RLS, sin acceso para anon/authenticated, FKs por empresa y bitácora inmutable", () => {
  for (const t of ["emp_doc_folders", "emp_doc_files", "emp_doc_pending_uploads", "emp_doc_activity"]) {
    assert.match(migration, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(migration, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
  }
  assert.match(migration, /foreign key \(organization_id, owner_user_id\)\s+references public\.organization_memberships/);
  assert.match(migration, /EMP_DOC_ACTIVITY_APPEND_ONLY/);
  assert.match(migration, /before truncate/);
  assert.match(migration, /emp_doc_files_employee_limit check \(uploaded_by_role <> 'EMPLOYEE' or byte_size <= 10485760\)/);
  assert.match(migration, /byte_size bigint not null check \(byte_size between 1 and 52428800\)/);
  assert.match(migration, /EMP_DOC_FOLDER_TOO_DEEP/);
  assert.match(migration, /EMP_DOC_FILE_IDENTITY_IMMUTABLE/);
});
test("migración: bucket privado y sin políticas en storage.objects; retención solo lista, no borra", () => {
  assert.match(migration, /values \('employee-documents', 'employee-documents', false, 52428800/);
  assert.doesNotMatch(migration, /create policy[^;]*storage\.objects/i);
  assert.doesNotMatch(migration, /\bdelete\s+from\s+storage\./i);
  assert.match(migration, /interval '1 year'/);
  // Incluido en todos los planes: la migración no crea ni consulta derechos comerciales.
  assert.doesNotMatch(migration, /organization_module_subscriptions|commercial_modules|has_module_access/);
});

const routes = {
  upload: read("app/api/v1/documents/upload/route.ts"), folders: read("app/api/v1/documents/folders/route.ts"),
  folder: read("app/api/v1/documents/folders/[id]/route.ts"), batch: read("app/api/v1/documents/batch/route.ts"), doc: read("app/api/v1/documents/[id]/route.ts"),
};
test("API: toda ruta autoriza con routeAccess; las mutaciones exigen Origin y límite de tasa", () => {
  for (const [name, src] of Object.entries(routes)) {
    assert.match(src, /routeAccess\(/, name);
    assert.match(src, /force-dynamic/, name);
  }
  const serverSrc = read("lib/employee-documents/server.ts");
  assert.match(serverSrc, /isTrustedBrowserRequest\(req\)/);
  assert.match(serverSrc, /consumeRateLimit\(/);
  assert.match(serverSrc, /"emp-docs-upload"|rate/);
  for (const [name, src] of Object.entries(routes)) {
    if (name === "doc") { assert.match(src, /mutating: false/); assert.equal((src.match(/mutating: true/g) ?? []).length, 2); }
    else assert.match(src, /mutating: true/, name);
  }
});
test("servidor: 404 indistinguible, URL firmada de 60 s, bitácora y sin dependencia de time_tracking", () => {
  const src = read("lib/employee-documents/server.ts");
  assert.match(src, /SIGNED_DOWNLOAD_SECONDS/);
  assert.match(read("lib/employee-documents/policy.ts"), /SIGNED_DOWNLOAD_SECONDS = 60/);
  assert.match(src, /from\("organization_memberships"\)/);
  assert.doesNotMatch(src, /tt_my_context|ttActor|has_module_access|time_tracking/);
  assert.match(src, /sniffKind\(/);
  assert.match(src, /createHash\("sha256"\)/);
  assert.match(src, /logActivity\(a, "DOWNLOADED"/);
  assert.match(src, /logActivity\(a, "VISIBILITY_CHANGED"/);
  assert.match(src, /role !== "owner" && a\.actor\.role !== "admin"/); // bitácora solo admin
});
test("equipo directo: se filtra por reports_to del actor, no por jerarquía", () => {
  const src = read("lib/employee-documents/server.ts");
  assert.match(src, /q = q\.eq\("reports_to", actor\.userId\)/);
});
test("menú y clasificación: Mis documentos y Documentos del equipo existen y viven en People", () => {
  const nav = read("lib/navigation-workspaces.ts");
  assert.match(nav, /item\('Mis documentos','\/documentos\?empresa='/);
  assert.match(nav, /item\('Documentos del equipo','\/documentos\/equipo\?empresa='/);
  assert.match(read("lib/suite-navigation.ts"), /path\.startsWith\('\/documentos\/'\)\) return 'people'/);
});
test("páginas: equipo solo para gestión y 404 si no hay acceso", () => {
  assert.match(read("app/documentos/equipo/page.tsx"), /!ctx\.isAdmin && !ctx\.isLeader\)\) notFound\(\)/);
  assert.match(read("app/documentos/persona/[userId]/page.tsx"), /if \(!access\) notFound\(\)/);
  assert.match(read("app/documentos/page.tsx"), /resolveAccess\(actor, ctx\.userId\)/);
});
test("no hay un archivo de migración duplicado para el archivero", () => {
  assert.equal(readdirSync(new URL("../supabase/migrations", import.meta.url)).filter(f => /employee_documents/.test(f)).length, 1);
});

test("contratos de RR. HH. en el archivero: solo lectura, solo la persona y administración, sin duplicar archivos", () => {
  const src = read("lib/employee-documents/server.ts");
  assert.match(src, /async function loadContractDocs/);
  assert.match(src, /a\.scope === "SELF" \|\| \(a\.scope === "ADMIN" && isAdmin\)/); // el team leader no los ve
  assert.match(src, /from\("hr_employee_contracts"\)\.select\("id"\)/);
  assert.match(src, /from\("hr_employee_contract_documents"\)\.select\("id,filename,byte_size,created_at"\)/);
  // Nunca se escribe en las tablas ni en el bucket de RR. HH. desde el archivero.
  assert.doesNotMatch(src, /from\("hr_employee_contract[^"]*"\)\.(insert|update|delete|upsert)/);
  assert.doesNotMatch(src, /storage\.from\("hr-employee-contracts"\)/);
  assert.match(src, /contracts === null\) return \{error: "ARCHIVE_UNAVAILABLE"\}/); // falla cerrado
  const ui = read("app/documentos/archive-client.tsx");
  assert.match(ui, /\/api\/hr\/employee-contracts\/document\?organizationId=/); // descarga por la ruta existente y autorizada
  assert.match(ui, /Solo lectura · RR\. HH\./);
  assert.match(ui, /!inContracts && <form/); // sin crear carpetas ni subir dentro de contratos
  assert.match(ui, /can\.upload && !inContracts/);
});
