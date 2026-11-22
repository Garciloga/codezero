// Datos demo de una sola vez: documentos y firmas del usuario demo «Danielo Alavés Demo».
//
// Qué hace (idempotente: si ya existe un archivo de Danielo con el mismo nombre, no lo duplica):
//   1. Genera dos PDF sencillos marcados «DOCUMENTO DEMO».
//   2. Los sube al bucket privado `employee-documents` con la misma ruta que usa el archivero
//      (objectPathFor: org/persona/id) y los registra en `emp_doc_files` con SHA-256 y tamaño reales.
//   3. Pide la firma de cada uno a nombre de Isaac (ADMIN), con fecha límite 2026-11-28.
//   4. Firma el contrato con la misma función SQL atómica de la app (emp_doc_complete_signature);
//      la política queda PENDIENTE para mostrar los dos estados.
//
// No cambia esquemas ni lógica del archivero. No envía correos ni notificaciones.
//
// Uso (solo con autorización del propietario):
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... \
//   node --experimental-strip-types scripts/seed-demo-danielo-docs.mjs            # simulacro, no escribe
//   node --experimental-strip-types scripts/seed-demo-danielo-docs.mjs --apply    # escribe en la base
import {createHash, randomUUID} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {objectPathFor} from "../lib/employee-documents/policy.ts";
import {CONSENT_VERSION, consentText} from "../lib/employee-documents/signatures-policy.ts";

const ORG = "028b4041-8f7b-4065-bce1-8522df021fba";      // Garciloga
const DANIELO = "6efcede6-97dd-4072-ad66-c675f3a7cf10";  // Danielo Alavés Demo
const ISAAC = "b56da1f5-3c10-4422-b2cf-af3a7087ec20";    // owner, solicitante
const BUCKET = "employee-documents";
const FOLDER = "Contrato y alta";
const DUE_ON = "2026-11-28";
const APPLY = process.argv.includes("--apply");

const DOCS = [
  {filename: "Contrato individual de trabajo - Danielo Alaves Demo.pdf", title: "Contrato individual de trabajo", kind: "SIGN", sign: true,
    lines: ["CONTRATO INDIVIDUAL DE TRABAJO", "Trabajador: Danielo Alaves Demo", "Puesto: Key Account Manager (Senior)",
      "Area: Comercial - Modalidad hibrida, CDMX", "Inicio: 2 de noviembre de 2026 - Tiempo indeterminado",
      "Jornada: 40 horas semanales, lunes a viernes", "Periodo de prueba hasta el 31 de enero de 2027"]},
  {filename: "Politica de uso de equipo y confidencialidad.pdf", title: "Política de uso de equipo y confidencialidad", kind: "ACKNOWLEDGE", sign: false,
    lines: ["POLITICA DE USO DE EQUIPO Y CONFIDENCIALIDAD", "Aplica a: Danielo Alaves Demo",
      "1. El equipo asignado se usa solo para fines laborales.", "2. La informacion de clientes es confidencial.",
      "3. Reporta perdida o robo de equipo el mismo dia."]},
];

/** PDF de una página, sin dependencias. Solo texto ASCII. */
function demoPdf(lines) {
  const esc = s => s.replace(/[\\()]/g, m => "\\" + m);
  const body = ["BT", "/F1 22 Tf", "72 760 Td", "(DOCUMENTO DEMO) Tj", "/F1 12 Tf", "0 -36 Td",
    ...lines.flatMap(l => [`(${esc(l)}) Tj`, "0 -20 Td"]),
    "0 -20 Td", "(Documento ficticio para demostraciones de Garciloga. Sin validez legal.) Tj", "ET"].join("\n");
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`];
  let out = "%PDF-1.4\n"; const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY");
  const db = createClient(url, key, {auth: {autoRefreshToken: false, persistSession: false}});

  const member = must(await db.from("organization_memberships").select("display_name,active").eq("organization_id", ORG).eq("user_id", DANIELO).maybeSingle(), "membresía");
  if (!member?.active) throw new Error("Danielo no es miembro activo de Garciloga");
  const folder = must(await db.from("emp_doc_folders").select("id").eq("organization_id", ORG).eq("owner_user_id", DANIELO)
    .eq("name", FOLDER).is("archived_at", null).maybeSingle(), "carpeta");
  if (!folder) throw new Error(`No existe la carpeta «${FOLDER}» de Danielo`);

  for (const doc of DOCS) {
    const existing = must(await db.from("emp_doc_files").select("id").eq("organization_id", ORG).eq("owner_user_id", DANIELO)
      .eq("filename", doc.filename).is("deleted_at", null).maybeSingle(), "búsqueda");
    if (existing) { console.log(`= ya existe, se omite: ${doc.filename}`); continue; }
    const bytes = demoPdf(doc.lines);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const id = randomUUID(), path = objectPathFor(ORG, DANIELO, id);
    console.log(`${APPLY ? "+" : "~ (simulacro)"} ${doc.filename} · ${bytes.length} B · ${doc.kind}${doc.sign ? " · firmado" : " · pendiente"}`);
    if (!APPLY) continue;

    must(await db.storage.from(BUCKET).upload(path, bytes, {contentType: "application/pdf", upsert: false}), "subida");
    const file = await db.from("emp_doc_files").insert({id, organization_id: ORG, owner_user_id: DANIELO, folder_id: folder.id, object_path: path,
      filename: doc.filename, mime_type: "application/pdf", byte_size: bytes.length, sha256, uploaded_by: ISAAC, uploaded_by_role: "ADMIN",
      visibility: "EMPLOYEE_VISIBLE", locked: true, locked_by: ISAAC, note: "Documento demo"}).select("id").single();
    if (file.error) { await db.storage.from(BUCKET).remove([path]); throw new Error("registro: " + file.error.message); }
    must(await db.from("emp_doc_activity").insert({organization_id: ORG, owner_user_id: DANIELO, actor_id: ISAAC, actor_role: "owner",
      action: "UPLOADED", file_id: id, folder_id: folder.id, detail: {filename: doc.filename, bytes: bytes.length, sha256, visibility: "EMPLOYEE_VISIBLE"}}), "bitácora");

    const req = must(await db.from("emp_doc_signature_requests").insert({organization_id: ORG, signer_user_id: DANIELO, file_id: id, kind: doc.kind,
      title: doc.title, message: "Documento demo para presentaciones.", file_name: doc.filename, file_sha256: sha256,
      requested_by: ISAAC, requested_by_role: "ADMIN", due_on: DUE_ON}).select("id").single(), "solicitud");
    must(await db.from("emp_doc_activity").insert({organization_id: ORG, owner_user_id: DANIELO, actor_id: ISAAC, actor_role: "owner",
      action: "SIGNATURE_REQUESTED", file_id: id, detail: {requestId: req.id, kind: doc.kind, dueOn: DUE_ON, madeVisible: false}}), "bitácora");

    if (doc.sign) must(await db.rpc("emp_doc_complete_signature", {p_org: ORG, p_request: req.id, p_signer: DANIELO,
      p_signer_name: member.display_name, p_typed_name: "Danielo Alavés Demo", p_consent_version: CONSENT_VERSION,
      p_consent_text: consentText(doc.kind, doc.filename), p_ip: null, p_user_agent: "seed-demo-danielo-docs", p_actor_role: "learner"}), "firma");
  }
  console.log(APPLY ? "Listo." : "Simulacro terminado. Agrega --apply para escribir.");
}

main().catch(e => { console.error(e.message); process.exit(1); });
