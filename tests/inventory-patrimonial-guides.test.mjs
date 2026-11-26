import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {adminGuides} from "../lib/usage-guides/admin.ts";
// Adaptación de integración (ronda 3): en staging el fragmento exportaba
// `patrimonialAuditGuides` y el JSON tenía solo 3 casos. En el repo las 2
// guías viven como objetos dentro de `adminGuides` (patrón de G1 y del resto
// de guías) y las 3 preguntas se añaden a los casos existentes; las
// comprobaciones son las mismas, leídas desde el estado fusionado.
const patrimonialAuditGuides=adminGuides.filter(g=>["auditoria-patrimonial-de-inventario","operaciones-fallidas-de-inventario"].includes(g.slug));
const questions=JSON.parse(readFileSync(new URL("../docs/nara/usage-guide-questions.json",import.meta.url),"utf8"));
const component=readFileSync(new URL("../components/inventory/InventoryPatrimonialAudit.tsx",import.meta.url),"utf8");
const failuresComponent=readFileSync(new URL("../components/inventory/InventoryCommandFailures.tsx",import.meta.url),"utf8");
test("patrimonial guides have 4-6 FAQs each and answers match the real UI",()=>{
 assert.equal(patrimonialAuditGuides.length,2);
 for(const guide of patrimonialAuditGuides){
  assert.equal(guide.audience,"administrador");
  assert.ok(guide.faqs.length>=4&&guide.faqs.length<=6,"4–6 preguntas por guía: "+guide.slug);
  assert.ok(guide.sections.length>=1);
  for(const faq of guide.faqs){
   assert.match(faq.q,/¿/);
   assert.ok(faq.a.length>20);
  }
 }
 const audit=patrimonialAuditGuides.find(g=>g.slug==="auditoria-patrimonial-de-inventario");
 assert.ok(audit);
 // Cada botón o etiqueta citado en la guía existe en el componente real.
 for(const label of ["Planificar auditoría","Abrir auditoría","Iniciar conteo","Registrar conteo","Vincular conteo","Enviar a conciliación","Cerrar auditoría","Activos sin uso"])assert.ok(component.includes(label),label+" no está en InventoryPatrimonialAudit.tsx");
 // Cada respuesta de la guía de auditoría menciona al menos una etiqueta real
 // de la pantalla (botón, pestaña o sección), no texto inventado.
 const uiLabels=["Planificar auditoría","Sesiones","Ver detalle","Contando","Condición contada","Registrar conteo","Vincular conteo","Enviar a conciliación","Cerrar auditoría","Activos sin uso","valor"];
 for(const faq of audit.faqs)assert.ok(uiLabels.some(l=>faq.a.includes(l)),faq.q+" no menciona ninguna etiqueta real de la UI");
 const failures=patrimonialAuditGuides.find(g=>g.slug==="operaciones-fallidas-de-inventario");
 assert.ok(failures);
 for(const label of ["Operaciones fallidas","Marcar como resuelto","Marcar como muerto","Resolver…"])assert.ok(failuresComponent.includes(label),label+" no está en InventoryCommandFailures.tsx");
});
test("new Nara questions point at the new guides",()=>{
 const expected=[
  {guide:"auditoria-patrimonial-de-inventario",question:"¿Cómo planifico una auditoría patrimonial del inventario?"},
  {guide:"auditoria-patrimonial-de-inventario",question:"¿Dónde veo los activos sin uso de la empresa?"},
  {guide:"operaciones-fallidas-de-inventario",question:"¿Dónde veo las operaciones de inventario que fallaron y cómo las resuelvo?"},
 ];
 for(const c of expected)assert.ok(questions.cases.some(x=>x.guide===c.guide&&x.question===c.question),c.question+" no está en usage-guide-questions.json");
 const slugs=new Set(patrimonialAuditGuides.map(g=>g.slug));
 for(const c of expected){
  assert.ok(slugs.has(c.guide),c.guide+" no tiene guía en lib/usage-guides/admin.ts");
  assert.match(c.question,/¿/);
 }
});
