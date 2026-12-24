/**
 * Conservative semantic-domain barrier for public Garciloga Q&A excerpts.
 *
 * A citation proving that text exists on a page is not proof it answers
 * the user's question. These guards reject only high-specificity collisions
 * observed while auditing the 1,000-question bank; they DO NOT create facts.
 * Rejecting a match always forces "insufficient evidence", never a redirect
 * to a guessed alternative source.
 *
 * Keep rule changes under the 134-case regression, 24-case challenge, 8
 * negative questions, and independently reviewed future question sets.
 */
import {normalizeText} from './site-brain.mjs';
import {knownMismatchedSource} from './known-mismatched-question-sources.mjs';

const documentSlugs=/(?:documento|archivero|carpetas|firmas|comprobante|contrato)/;
const sourceSlug=result=>{
 const url=result?.sources?.[0]?.url;
 return typeof url==='string'&&url.startsWith('https://garciloga.com/guias/')?
  url.split('/').pop():'';
};

/** Return the first unmet strict source/evidence constraint or null. */
export function publicAnswerTopicMismatch(question,result){
 if(result?.status!=='grounded_excerpt'||typeof question!=='string')return null;
 // A narrowly curated observed mismatch is a reason to abstain, never an
 // instruction to answer differently. The exact question and source must match.
 const blockedId=knownMismatchedSource(question,result.sources?.[0]?.url);
 if(blockedId!==null)return 'known_mismatched_source_'+blockedId;
 const q=normalizeText(question),slug=sourceSlug(result);
 const excerpt=normalizeText(result.answer);
 const rules=[
  {
   // Subjects no public Garciloga page covers. Shared everyday words («resultado», «recomendar»)
   // can still reach a guide, so the subject itself forces an abstention.
   id:'subject-outside-garciloga',
   applies:/\b(?:futbol|beisbol|basquetbol|baloncesto|criptomonedas?|bitcoin|horoscopo|loteria|pronostico del tiempo|receta de cocina)\b/.test(q),
   accepts:false
  },
  {
   id:'account-registration-source',
   applies:/(?:\bregistrarme\b|\bregistrarse\b|\bregistrarte\b|\bcuenta nueva\b|\bcreo una cuenta\b|\bcrear una cuenta\b|\bcorreo ya registrado\b|\bmi correo ya esta registrado\b|\bactivar mi cuenta\b)/.test(q),
   accepts:/^(?:crear-cuenta|registro-y-activacion|registro-de-usuario|registro-de-cuenta)$/.test(slug)
  },
  {
   id:'organization-creation-source',
   applies:/\b(?:doy de alta|creo|crear|abro|registrar)\b.{0,30}\b(?:empresa|organizacion)\b/.test(q),
   accepts:/^(?:organizacion-gratuita|crear-organizacion|configuracion-organizacion)$/.test(slug)
  },
  {
   id:'work-schedules-source',
   applies:/\b(?:creo|crear|configuro|configurar|plantillas|establezco)\b.{0,35}\b(?:horario laboral|horarios laborales|turno|turnos)\b/.test(q),
   accepts:/^(?:configurar-asistencia-y-horas-extra|horarios-laborales|turnos-y-horarios)$/.test(slug)||
    (slug==='turnos-rotativos'&&/\brotacion de turnos\b/.test(q)&&/\bnueva rotacion\b/.test(excerpt))
  },
  {
   id:'document-management-source',
   applies:/\b(?:documentos?|archivos?|carpetas?)\b/.test(q)&&
    /\b(?:tipos?|formatos?|subo|subir|cargo|cargar|organizan|guardar|guardo|adjuntar?|descargar?|archivar?)\b/.test(q),
   accepts:documentSlugs.test(slug)
  },
  {
   id:'request-days-off-source',
   applies:/\b(?:donde|opcion)\b.{0,40}\b(?:solicitar dias libres|pedir dias libres)\b/.test(q),
   accepts:slug==='pedir-vacaciones'
  },
  {
   id:'clock-in-at-start-of-workday',
   applies:/\b(?:registro|registrar)\b.{0,25}\b(?:inicio|entrada)\b.{0,20}\b(?:jornada|trabajo)\b/.test(q),
   accepts:slug==='registrar-asistencia'||slug==='panel-principal'
  },
  {
   id:'profile-name-not-public-portfolio',
   applies:/\b(?:cambio|cambiar)\b.{0,22}\bnombre\b.{0,22}\bvisible\b/.test(q),
   accepts:slug==='editar-perfil'
  },
  {
   id:'document-file-limit-needs-number',
   applies:/\b(?:tamano|maximo)\b.{0,50}\b(?:archivo|documento)\b/.test(q),
   accepts:/\b\d+\s?(?:mb|gb|kb|megabytes?|gigabytes?)\b/.test(excerpt)
  },
  {
   // The contracts module (PDF/DOCX, RR. HH. only) is not the general archive.
   id:'general-documents-not-employment-contracts',
   applies:/\bdocumentos?\b/.test(q)&&!/\bcontratos?\b/.test(q),
   accepts:slug!=='administrar-contratos-laborales'
  },
  {
   id:'signed-document-proof-needs-receipt',
   applies:/\b(?:evidencia|constancia|comprobante|acuse)\b/.test(q)&&
    /\b(?:documento|archivo|firma|firmado|firme)\b/.test(q)&&
    /\b(?:firmad[oa]s?|firme|firma)\b/.test(q)&&
    // «¿Cómo pido a un colaborador que firme o acuse…?» is a request flow, not proof of signature.
    !/\b(?:pido|pedir|solicito|solicitar)\b.{0,40}\bque (?:firme|acuse)\b/.test(q),
   accepts:slug==='comprobantes-de-firma'||
    (slug==='firmar-documentos'&&/\bacuse\b/.test(q))
  },
  {
   id:'general-notifications-not-attendance-configuration',
   applies:/\b(?:donde|en que lugar|como veo|encuentro|consulto)\b/.test(q)&&
    /\b(?:alertas|avisos|notificaciones)\b/.test(q)&&
    /\b(?:nuevas|pendientes|de la plataforma|de garciloga)\b/.test(q)&&
    !/\b(?:horas extra|overtime|presencia|fichajes|entrada tardia|asistencia del equipo)\b/.test(q),
   accepts:slug==='notificaciones-y-avisos'
  },
  {
   id:'individual-without-company-proposition',
   applies:/\bsirve\b.{0,30}\bpersona\b.{0,30}\bsin empresa\b/.test(q),
   accepts:slug==='organizacion-gratuita'
  }
 ];
 const failed=rules.find(rule=>rule.applies&&!rule.accepts);
 return failed?.id??null;
}
