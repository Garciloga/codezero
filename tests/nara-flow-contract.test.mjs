import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const help=src('app/help/page.tsx');
const assistant=src('app/components/nara-assistant.tsx');
const core=src('lib/nara-dialogue.mjs');
const fields=src('app/components/nara-ticket-fields.tsx');
const ticketPage=src('app/help/tickets/page.tsx');
const ticketApi=src('app/api/support/tickets/route.ts');
const css=src('app/components/nara-assistant.module.css');
const launcher=src('app/components/support-launcher.tsx');
const draftConsumer=src('lib/nara-draft-consumer.mjs');

test('Nara only receives existing published FAQ content, not privileged records',()=>{
  assert.match(help,/\.from\("support_faqs"\)/);
  assert.match(help,/\.eq\("status","published"\)/);
  assert.match(help,/<NaraAssistant key={user\?\.id \?\? 'anonymous'} userId={user\?\.id \?\? null}/);
  assert.doesNotMatch(assistant,/createAdminSupabase|service_role|OPENAI_API_KEY|fetch\(|\/api\/ai/);
});
test('Ticket creation remains behind the authenticated, bounded, rate-limited API',()=>{
  assert.match(ticketPage,/if \(!user\) redirect\("\/login"\)/);
  assert.match(ticketPage,/action="\/api\/support\/tickets"/);
  assert.match(ticketPage,/<NaraTicketFields userId={user.id}/);
  for (const expected of ['isTrustedBrowserRequest(req)','supabase.auth.getUser()','consumeRateLimit(', 'mutate_support_ticket'])
    assert.ok(ticketApi.includes(expected),expected);
  assert.doesNotMatch(assistant,/method=['"]post['"]|fetch\(['"]\/api\/support\/tickets/);
});
test('The user explicitly reviews and submits the ticket; drafts are ephemeral',()=>{
  assert.match(assistant,/stageNaraTicketHandoff/);
  assert.match(src('lib/nara-handoff.mjs'),/createNaraTicketDraft/);
  assert.match(draftConsumer,/parseNaraTicketDraft\(raw,userId,now\)/);
  assert.match(draftConsumer,/storage.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(fields,/Revísalo y edítalo antes de enviar/);
  assert.match(ticketPage,/type="submit">Crear ticket/);
});
test('Nara is responsive, keyboard-visible and integrated into global support',()=>{
  assert.match(launcher,/href="\/help#nara"/);
  assert.match(css,/@media\(max-width:600px\)/);
  assert.match(css,/:focus-visible/);
  assert.match(assistant,/aria-live="polite"/);
  assert.match(core,/no inventar una solución/);
});

test('The local resolution action cannot create a ticket and clears stale drafts',()=>{
  assert.match(assistant,/Mi duda quedó resuelta/);
  assert.match(assistant,/setResolved\(true\)/);
  assert.match(assistant,/sessionStorage.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(assistant,/setResolved\(false\)/);
  assert.match(assistant,/La conversación terminó sin abrir ningún ticket/);
});

test('The customer can inspect and correct the draft before ticket handoff',()=>{
  assert.match(assistant,/Resumen de tu consulta/);
  assert.match(assistant,/createNaraCaseSummary\(turns\)/);
  assert.match(assistant,/summary\.question/);
  assert.match(src('lib/nara-handoff.mjs'),/details:\[\.\.\.summary\.details\]/);
  assert.match(assistant,/onClick=\{\(\)=>editTurn\(index\)\}/);
  assert.match(assistant,/setTurns\(old=>old\.slice\(0,index\)\)/);
  assert.match(assistant,/questionInput\.current\?\.focus\(\)/);
  assert.match(assistant,/setFocusAfterEdit\(true\)/);
  assert.match(assistant,/if\(focusAfterEdit&&!completed\)/);
  assert.match(assistant,/Sin enviar/);
  assert.match(css,/@media\(max-width:600px\)/);
  assert.match(assistant,/corregir la categoría y el módulo en el formulario de soporte/i);
});

test('Nara only receives explicitly reviewed and version-pinned FAQ entries from the server',()=>{
  const gate=src('lib/nara-knowledge-gate.mjs');
  assert.match(help,/filterNaraApprovedFaqs\(sourceFaqs \?\? \[\]\)/);
  assert.match(help,/faqs=\{naraApprovedFaqs\.map/);
  assert.match(gate,/item\.question===approved\.question && item\.answer===approved\.answer/);
  assert.match(assistant,/biblioteca de respuestas está en revisión editorial/);
});

test('Nara offers local starter subjects without automatically submitting a message',()=>{
  assert.match(assistant,/const STARTERS=/);
  assert.match(assistant,/setQuestion\(item.question\)/);
  assert.match(assistant,/questionInput.current\?\.focus\(\)/);
  assert.match(assistant,/Diagnóstico guiado/);
  assert.match(assistant,/<progress value=\{turns.length\}/);
});
test('Potential sensitive data cannot be copied to a new ticket via Nara',()=>{
  assert.match(assistant,/inspectNaraSensitiveDetails\(sharedSummary\?/);
  assert.match(assistant,/privacyWarnings.length>0\)return/);
  assert.match(assistant,/role="alert"/);
  assert.match(assistant,/Abrir ticket vacío, sin copiar el chat/);
  assert.match(assistant,/desmarca cualquier detalle que no quieras compartir/);
});

test('Empty ticket navigation destroys any stale local draft',()=>{
  assert.match(assistant,/href="\/help\/tickets" className=\{styles.ticket\} onClick=\{clearPendingDraft\}>Abrir ticket vacío, sin copiar el chat/);
  assert.match(assistant,/function clearPendingDraft\(\)/);
  assert.match(assistant,/sessionStorage.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
});

test('Nara ticket tracking is owner-scoped, read-only and displays no private ticket contents',()=>{
  assert.match(help,/const latestOwnedCases = user/);
  assert.match(help,/\.from\("support_tickets"\)/);
  assert.match(help,/\.select\("id,status"\)\.eq\("user_id",user\.id\)/);
  assert.match(help,/\.order\("updated_at",\{ascending:false\}\)\.limit\(3\)/);
  assert.match(help,/normalizeNaraTicketStatuses\(latestOwnedCases\?\.data \?\? \[\]\)/);
  assert.match(assistant,/ticketStatusesUnavailable/);
  assert.match(assistant,/Seguimiento de mis casos de soporte/);
  assert.match(assistant,/statusQuestion=isNaraTicketStatusQuestion\(turns\[0\]\?\?''\)/);
  assert.match(assistant,/href=\{\`\/help\/tickets\/\$\{ticket\.id\}\`\}/);
  assert.doesNotMatch(assistant,/ticket\.subject|ticket\.description|ticket\.user_id|createAdminSupabase/);
});

test('Nara offers authenticated, user-initiated status refresh without new mutation endpoints',()=>{
  assert.match(assistant,/import \{useRouter\} from 'next\/navigation'/);
  assert.match(assistant,/startRefresh\(\(\)=>router\.refresh\(\)\)/);
  assert.match(assistant,/disabled=\{isRefreshing\}/);
  assert.match(assistant,/aria-label="Actualizar el estado de mis tickets"/);
  assert.doesNotMatch(assistant,/fetch\(|PATCH |POST |createAdminSupabase/);
});
test('Existing case status is terminal and never creates an extra support ticket',()=>{
  assert.match(assistant,/completed=resolved\|\|statusQuestion\|\|turns\.length>=NARA_MAX_TURNS/);
  assert.match(assistant,/!resolved&&!statusQuestion&&\(userId\?/);
  assert.match(assistant,/!resolved&&!statusQuestion&&<button/);
  assert.match(assistant,/statusQuestion\?null:createNaraCaseSummary\(turns\)/);
  assert.match(assistant,/statusQuestion\?'Consulta de estado completada/);
});

test('Nara calls out verified cases waiting on the customer without disclosing ticket text',()=>{
 assert.match(assistant,/recentCasesNeedingReply=ticketStatuses\.filter\(ticket=>ticket\.needsReply\)\.length/);
 assert.match(assistant,/ticket\.needsReply&&<Link prefetch=\{false\}/);
 assert.match(assistant,/Continuar con soporte/);
 assert.match(assistant,/!ticketStatusesUnavailable&&recentCasesNeedingReply>0/);
});

test('Ticket-number lookup only routes to owner-scoped existing ticket detail, no data API',()=>{
  const validator=src('lib/nara-ticket-lookup.mjs');
  const detail=src('app/help/tickets/[id]/page.tsx');
  assert.match(assistant,/parseNaraTicketNumber\(ticketNumber\)/);
  assert.match(assistant,/router\.push\(\`\/help\/tickets\/\$\{id\}\`\)/);
  assert.match(assistant,/if\(!userId\)return;/);
  assert.match(assistant,/aria-invalid=\{Boolean\(ticketLookupError\)\}/);
  assert.match(assistant,/Solo podrás abrir casos que pertenezcan a tu cuenta/);
  assert.ok(validator.includes('^[1-9][0-9]{0,14}$'));
  assert.match(detail,/\.eq\("id",ticketId\)/);
  assert.match(detail,/\.eq\("user_id",user\.id\)/);
  assert.match(detail,/if \(!ticket\) notFound\(\)/);
});

test('Ticket status guidance uses only normalized server-provided next steps',()=>{
  const model=src('lib/nara-ticket-status.mjs');
  assert.match(assistant,/ticket\.nextStep/);
  assert.match(model,/Object\.hasOwn\(STATUS_LABELS,item\.status\)/);
  assert.match(model,/NEXT_STEPS\[item\.status\]/);
  assert.doesNotMatch(assistant,/ticket\.description|ticket\.subject|ticket\.user_id/);
});

test('Preparation guidance is optional, module-aware, local and protects privacy',()=>{
  const prep=src('lib/nara-support-preparation.mjs');
  assert.match(assistant,/getNaraSupportPreparation\(summary\?\.routing\?\?null\)/);
  assert.match(assistant,/Información útil para soporte/);
  assert.match(assistant,/Estas sugerencias son opcionales/);
  assert.match(assistant,/supportPreparation\.tips\.map/);
  assert.match(assistant,/supportPreparation\.caution/);
  assert.match(prep,/Object\.hasOwn\(BY_MODULE,key\)/);
  assert.doesNotMatch(prep,/fetch\(|supabase|localStorage|sessionStorage|createAdminSupabase/);
});

test('Nara merges code-verified support answers without approving stale database FAQs',()=>{
  assert.match(help,/getNaraVerifiedSupportTopics\(\)/);
  assert.match(help,/filterNaraApprovedFaqs\(sourceFaqs \?\? \[\]\)/);
  assert.match(help,/\.concat\(getNaraVerifiedSupportTopics\(\)\)/);
  assert.match(assistant,/Fuente: Guía verificada de Nara/);
  assert.match(assistant,/Fuente: Centro de ayuda/);
});
test('A verified answer asks for feedback and preserves original context if unhelpful',()=>{
  assert.match(assistant,/¿Esta información resolvió tu duda\?/);
  assert.match(assistant,/Sí, me ayudó/);
  assert.match(assistant,/No, necesito más ayuda/);
  assert.match(assistant,/setFaqHelpful\('no'\);if\(!completed\)questionInput\.current\?\.focus\(\)/);
  assert.match(assistant,/Conservé tu consulta/);
  assert.match(assistant,/setFaqHelpful\('yes'\);setResolved\(true\)/);
  assert.match(assistant,/clearPendingDraft\(\)/);
  assert.match(assistant,/setFaqHelpful\(null\)/);
  assert.doesNotMatch(assistant,/fetch\(|createAdminSupabase|createTicketAutomatically/);
});

test('Helpful feedback follows the latest verified answer, never an older turn',()=>{
  assert.match(assistant,/index===turns\.length-1&&reply\.articles\.length>0&&!resolved/);
  assert.match(assistant,/setFaqHelpful\(null\);\s*setHandoffError\(null\);\s*setQuestion\(''\)/);
  assert.match(assistant,/setFaqHelpful\('no'\);if\(!completed\)questionInput\.current\?\.focus\(\)/);
  assert.match(assistant,/completed\?'preparar tu ticket o iniciar otra consulta/);
});

test('Handoff never navigates without verifying the one-time browser draft',()=>{
 const handoff=src('lib/nara-handoff.mjs');
 assert.match(assistant,/stageNaraTicketHandoff\(sessionStorage,userId,sharedSummary,Date\.now\(\)\)/);
 assert.match(assistant,/if\(!result\.ok\)/);
 assert.match(assistant,/router\.push\('\/help\/tickets'\+NARA_TICKET_DRAFT_FRAGMENT\)/);
 assert.match(assistant,/role="alert"/);
 assert.match(assistant,/No pude transferir el borrador al formulario/);
 assert.match(assistant,/Abrir formulario sin resumen/);
 assert.match(assistant,/el ticket no se crea hasta que confirmes/);
 assert.match(handoff,/parseNaraTicketDraft\(raw,userId,now\)/);
 assert.match(handoff,/storage\.getItem\(NARA_TICKET_DRAFT_KEY\)!==raw/);
 assert.match(handoff,/inspectNaraSensitiveDetails\(messages\)/);
 assert.doesNotMatch(handoff,/fetch\(|mutate_support_ticket|createAdminSupabase/);
});
test('Starting a new consultation clears both old ticket lookup and failed handoff state',()=>{
 assert.match(assistant,/setTicketNumber\(''\);setTicketLookupError\(''\);setHandoffError\(null\);setExcludedDetails\(\[\]\)/);
 assert.match(assistant,/setFaqHelpful\(null\)/);
 assert.match(assistant,/clearPendingDraft\(\)/);
});

test('Restricted sessionStorage access cannot crash the support handoff',()=>{
 assert.match(assistant,/try\{\s*result=stageNaraTicketHandoff\(sessionStorage,userId,sharedSummary,Date\.now\(\)\);/);
 assert.match(assistant,/result=\{ok:false,reason:'unavailable'\}/);
});

test('Clients explicitly choose which optional details reach support',()=>{
 const helper=src('lib/nara-shared-summary.mjs');
 assert.match(assistant,/createNaraSharedSummary\(summary,excludedDetails\)/);
 assert.match(assistant,/checked=\{!excludedDetails\.includes\(index-1\)\}/);
 assert.match(assistant,/Incluir este detalle en el ticket/);
 assert.match(assistant,/Vista previa de lo que compartirás con soporte/);
 assert.match(assistant,/stageNaraTicketHandoff\(sessionStorage,userId,sharedSummary,Date\.now\(\)\)/);
 assert.match(assistant,/setExcludedDetails\(\[\]\)/);
 assert.match(helper,/summary\.details\.filter\(\(_,index\)=>!omitted\.has\(index\)\)/);
});
test('Even a manipulated browser draft must pass privacy inspection in the ticket form',()=>{
 const draft=src('lib/nara-ticket-draft.mjs');
 assert.match(draft,/inspectNaraSensitiveDetails\(\[question,\.\.\.record\.details\]\)/);
 assert.match(draft,/inspectNaraSensitiveDetails\(\[question\]\)/);
 assert.match(draftConsumer,/parseNaraTicketDraft\(raw,userId,now\)/);
});

test('Nara blocks potentially sensitive text before it enters the conversation log',()=>{
 const helper=src('lib/nara-input-safety.mjs');
 assert.match(assistant,/inputAssessment=useMemo\(\(\)=>assessNaraInput\(question\),\[question\]\)/);
 assert.match(assistant,/if\(!assessNaraInput\(next\)\.allowed\)\{/);
 assert.match(assistant,/setInputWasBlocked\(true\);\s*return;/);
 assert.match(assistant,/aria-invalid=\{Boolean\(inputAssessment\.warning\)\}/);
 assert.match(assistant,/aria-errormessage=\{inputAssessment\.warning\?'nara-input-warning':undefined\}/);
 assert.match(assistant,/Limpiar solo este mensaje/);
 assert.match(assistant,/No se ha añadido este mensaje a la conversación/);
 assert.match(assistant,/setQuestion\(''\);setInputWasBlocked\(false\);questionInput\.current\?\.focus\(\)/);
 assert.match(helper,/inspectNaraSensitiveDetails\(\[text\]\)/);
 assert.doesNotMatch(helper,/fetch\(|sessionStorage|createAdminSupabase/);
});

test('Verified workflow content has a safe local next action, with no unreviewed FAQ links',()=>{
  const actions=src('lib/nara-article-actions.mjs');
  const copy=src('lib/nara-support-copy.mjs');
  const topics=src('lib/nara-verified-support-topics.mjs');
  assert.match(assistant,/getNaraVerifiedArticleAction\(faq\)/);
  assert.match(assistant,/<NaraVerifiedArticleLink faq=\{faq\} onOpen=\{clearPendingDraft\} \/>/);
  assert.match(assistant,/href=\{action\.href\} onClick=\{onOpen\}/);
  assert.match(assistant,/\{NARA_PREPARE_BUTTON_LABEL\}/);
  assert.match(topics,/\$\{NARA_PREPARE_BUTTON_LABEL\}/);
  assert.match(copy,/NARA_PREPARE_BUTTON_LABEL='Revisar mi ticket antes de enviarlo'/);
  assert.match(actions,/faq\.category!==reviewed\.category\|\|faq\.answer!==reviewed\.answer/);
  assert.match(actions,/Object\.hasOwn\(ACTIONS,faq\.question\)/);
  assert.doesNotMatch(actions,/window\.location|fetch\(|createAdminSupabase|mutate_support_ticket/);
});

test('Verified support links clear any old staged draft before opening the general form',()=>{
  assert.match(assistant,/function NaraVerifiedArticleLink\(\{faq,onOpen\}/);
  assert.match(assistant,/<NaraVerifiedArticleLink faq=\{faq\} onOpen=\{clearPendingDraft\} \/>/);
  assert.match(assistant,/href=\{action\.href\} onClick=\{onOpen\}/);
  assert.match(assistant,/sessionStorage\.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
});

test('Only an explicit Nara handoff may consume a one-time support draft',()=>{
  const intent=src('lib/nara-draft-intent.mjs');
  assert.match(assistant,/router\.push\('\/help\/tickets'\+NARA_TICKET_DRAFT_FRAGMENT\)/);
  assert.match(fields,/takeNaraTicketDraft\(sessionStorage,window\.location\.hash,userId\)/);
  assert.match(draftConsumer,/if\(isNaraDraftHandoff\(hash\)\)raw=storage\.getItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(draftConsumer,/storage\.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
  assert.match(intent,/NARA_TICKET_DRAFT_FRAGMENT='#nara-draft'/);
  assert.match(assistant,/onOpen=\{clearPendingDraft\}/);
  assert.doesNotMatch(intent,/fetch\(|supabase|localStorage/);
});

test('Owner-bound form resets on account changes and consumption occurs exactly once',()=>{
 assert.match(ticketPage,/<NaraTicketFields key=\{user\.id\} userId=\{user\.id\}/);
 assert.match(fields,/takeNaraTicketDraft\(sessionStorage,window\.location\.hash,userId\)/);
 assert.match(draftConsumer,/storage\.removeItem\(NARA_TICKET_DRAFT_KEY\)/);
 assert.match(draftConsumer,/parseNaraTicketDraft\(raw,userId,now\)/);
 assert.doesNotMatch(draftConsumer,/fetch\(|createAdminSupabase|localStorage/);
});

test('Unavailable drafts explain recovery without leaking content; handoff markers are removed',()=>{
 assert.match(fields,/draftUnavailable&&<p role="alert"/);
 assert.match(fields,/No se pudo recuperar el borrador de Nara/);
 assert.match(fields,/no se ha creado ningún ticket/);
 assert.match(fields,/outcome\.status==='unavailable'/);
 assert.match(fields,/window\.history\.replaceState\(window\.history\.state,'',window\.location\.pathname\+window\.location\.search\)/);
 assert.match(fields,/if\(requested\)setDraftUnavailable\(true\)/);
});

test('Unclassified tickets never silently default to technical and require explicit category selection',()=>{
 const selector=src('lib/nara-ticket-classification.mjs');
 assert.match(fields,/const \[category,setCategory\]=useState\(''\)/);
 assert.match(fields,/<select id="ticket-category" name="category" value=\{category\} onChange=\{e=>setCategory\(e\.target\.value\)\} required /);
 assert.match(fields,/<option value="" disabled>Selecciona la categoría del problema<\/option>/);
 assert.match(fields,/getNaraTicketFormClassification\(draft,modules\)/);
 assert.match(fields,/setCategory\(selection\.category\)/);
 assert.match(fields,/setModule\(selection\.module\)/);
 assert.match(selector,/Object\.freeze\(\{category,module\}\)/);
 assert.doesNotMatch(selector,/category\?\?'tecnico'|defaultCategory:'tecnico'/);
});
