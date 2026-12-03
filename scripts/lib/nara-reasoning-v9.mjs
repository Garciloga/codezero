/** Offline cross-module source planner; never an answer or action engine. */
const RULES=[
  {
    "id": "overtime-clock",
    "kind": "distinct_operations",
    "signals": [
      "\\b(horas? extra|tiempo extra|overtime)\\b",
      "\\b(entrada|salida|fichar|checar|marcar|registro de asistencia)\\b"
    ],
    "evidence": [
      [
        "solicitar-horas-extra",
        "¿La aprobación de horas extra sustituye mi registro de asistencia?",
        "debes seguir registrando tu entrada y salida reales"
      ],
      [
        "registrar-asistencia",
        "¿Cómo registro mi salida?",
        "Registrar salida"
      ]
    ]
  },
  {
    "id": "multicenter-prerequisite",
    "kind": "documented_prerequisite",
    "signals": [
      "\\b(varias sucursales|varios centros|multicentro|multifrente)\\b",
      "\\b(gps|qr|geolocalizacion|presence shield|geocerca)\\b"
    ],
    "evidence": [
      [
        "presencia-multicentro",
        "¿Por qué no puedo elegir una sucursal como centro autorizado?",
        "debe tener Presence Shield activo"
      ],
      [
        "reglas-de-asistencia-qr-ubicacion-wifi",
        "¿Cómo exijo QR y ubicación para checar entrada?",
        "Requerir GPS + QR para Clock In"
      ]
    ]
  },
  {
    "id": "offline-presence",
    "kind": "conditional_behavior",
    "signals": [
      "\\b(sin internet|sin conexion|offline)\\b",
      "\\b(gps|qr|geolocalizacion|presence shield|geocerca|presencia validada)\\b"
    ],
    "evidence": [
      [
        "modo-sin-conexion",
        "¿Qué pasa con mis marcas sin conexión?",
        "las entradas provisionales quedan pendientes de revisión"
      ],
      [
        "reglas-de-asistencia-qr-ubicacion-wifi",
        "¿Qué pasa si alguien registra su entrada sin presencia validada?",
        "se conserva como provisional"
      ]
    ]
  },
  {
    "id": "absence-reconciliation",
    "kind": "related_guidance_not_procedure",
    "signals": [
      "\\b(vacaciones|ausencia)\\b",
      "\\b(concil\\w*|correccion de asistencia)\\b"
    ],
    "evidence": [
      [
        "pedir-vacaciones",
        "¿Cómo cancelo unas vacaciones que ya pedí?",
        "pide a Recursos Humanos una conciliación de asistencia"
      ],
      [
        "corregir-asistencia",
        "¿Quién aprueba mi corrección de asistencia?",
        "La solicitud se envía a tu supervisor"
      ]
    ]
  },
  {
    "id": "overtime-approval",
    "kind": "configuration_and_execution",
    "signals": [
      "\\b(horas? extra|tiempo extra|overtime)\\b",
      "\\b(configur\\w*|niveles|flujo)\\b",
      "\\b(aprob\\w*|autoriz\\w*|resuelve)\\b"
    ],
    "evidence": [
      [
        "configurar-asistencia-y-horas-extra",
        "¿Cómo configuro quién aprueba las horas extra?",
        "Guardar alertas y aprobadores"
      ],
      [
        "horas-extra-y-correcciones-del-equipo",
        "¿Dónde autorizo las horas extra de mi equipo?",
        "Inbox de horas extra"
      ]
    ]
  },
  {
    "id": "bulk-import-capacity",
    "kind": "documented_prerequisite",
    "signals": [
      "\\b(import\\w*|alta masiva|carga masiva)\\b",
      "\\b(licencias?|cupo|asientos?)\\b"
    ],
    "evidence": [
      [
        "importar-invitaciones-masivas",
        "¿Cómo reviso el archivo antes de guardarlo?",
        "los asientos disponibles"
      ],
      [
        "cupo-de-licencias",
        "¿Las fichas de personal sin correo ocupan licencia?",
        "no se puede invitar, importar, reservar"
      ]
    ]
  },
  {
    "id": "bulk-offboarding-open-shift",
    "kind": "conditional_behavior",
    "signals": [
      "\\b(baja masiva|bajas masivas|dar de baja)\\b",
      "\\b(jornada abierta|jornada de asistencia abierta|turno abierto)\\b"
    ],
    "evidence": [
      [
        "bajas-masivas-de-licencias",
        "¿Se dan de baja algunas personas si falla una fila?",
        "el lote se rechaza sin bajas parciales"
      ],
      [
        "registrar-asistencia",
        "¿Cómo registro mi salida?",
        "Registrar salida"
      ]
    ]
  },
  {
    "id": "rehire-capacity",
    "kind": "documented_prerequisite",
    "signals": [
      "\\b(recontrat\\w*|reingreso|exempleado)\\b",
      "\\b(licencias?|cupo|asientos?)\\b"
    ],
    "evidence": [
      [
        "recontratar-exempleados",
        "¿Por qué no puedo recontratar a alguien?",
        "debe haber una licencia disponible"
      ],
      [
        "cupo-de-licencias",
        "¿Dónde veo qué está ocupando mis licencias?",
        "De dónde sale el uso"
      ]
    ]
  },
  {
    "id": "pocket-classic",
    "kind": "role_conditional",
    "signals": [
      "\\bpocket\\b",
      "\\b(clasico|experiencia clasica)\\b"
    ],
    "evidence": [
      [
        "usar-garciloga-pocket",
        "¿Puedo cambiar de Pocket a la experiencia Clásico?",
        "pídeselo a tu responsable o administrador"
      ],
      [
        "experiencia-pocket-o-clasico",
        "¿Mis empleados pueden volver a Clásico si asigno Pocket?",
        "Los dueños y administradores conservan la gestión empresarial"
      ]
    ]
  },
  {
    "id": "signature-receipt",
    "kind": "documented_sequence",
    "signals": [
      "\\b(firm\\w*|acuse)\\b",
      "\\b(comprobante|constancia|recibo)\\b"
    ],
    "evidence": [
      [
        "firmar-documentos",
        "¿Cómo firmo un documento que me mandó mi empresa?",
        "Firmar documento"
      ],
      [
        "comprobantes-de-firma",
        "¿Dónde veo el comprobante de mi firma?",
        "junto a cada documento ya completado"
      ]
    ]
  },
  {
    "id": "pocket-permissions",
    "kind": "role_conditional",
    "signals": [
      "\\bpocket\\b",
      "\\b(permisos?|rol|roles|herramientas de equipo)\\b"
    ],
    "evidence": [
      [
        "usar-garciloga-pocket",
        "¿Dónde veo las herramientas de mi equipo en Pocket?",
        "Cada pantalla vuelve a revisar tus permisos"
      ],
      [
        "roles-y-permisos",
        "¿Cuál es la diferencia entre propietario, administrador, gerente y empleado?",
        "Otros módulos pueden tener controles específicos"
      ]
    ]
  },
  {
    "id": "vacation-approval",
    "kind": "request_and_approval",
    "signals": [
      "\\b(vacaciones|ausencias?)\\b",
      "\\b(aprob\\w*|autoriz\\w*)\\b",
      "\\b(pido|pedir|solicito|solicitar|responsable)\\b"
    ],
    "evidence": [
      [
        "pedir-vacaciones",
        "¿Quién aprueba mis vacaciones?",
        "según la política de tu empresa"
      ],
      [
        "aprobar-ausencias-del-equipo",
        "¿Cómo apruebo las vacaciones de mi equipo?",
        "Aprobaciones y delegaciones"
      ]
    ]
  }
];
function normalize(s){return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}

function extractFaqs(docs){const out=new Map();for(const d of docs){if(!/^[a-f0-9]{40}$/.test(d.sha)||!/^lib\/usage-guides\/(admin|employee|leaders)\.ts$/.test(d.path))throw Error("INVALID_SOURCE");const blocks=[...d.content.matchAll(/\{\s*slug:\s*'([a-z0-9-]+)'/g)];for(let i=0;i<blocks.length;i++){const m=blocks[i],block=d.content.slice(m.index,blocks[i+1]?.index??d.content.length);if(out.has(m[1]))throw Error("DUPLICATE_GUIDE");const faqs=[...block.matchAll(/\{\s*q:\s*'((?:\\.|[^'\\])*)'\s*,\s*a:\s*'((?:\\.|[^'\\])*)'/g)].map(x=>({q:x[1].replace(/\\'/g,"'"),a:x[2].replace(/\\'/g,"'")}));out.set(m[1],{path:d.path,blobSha:d.sha,faqs});}}return out;}

export function build(docs){const map=extractFaqs(docs),rules=RULES.map(rule=>{const evidence=rule.evidence.map(([slug,question,anchor])=>{const g=map.get(slug),f=g?.faqs.find(x=>x.q===question&&x.a.includes(anchor));if(!f)throw Error("MISSING_EVIDENCE:"+rule.id+":"+slug);return {slug,url:"https://garciloga.com/guias/"+slug,question,anchor,source:{path:g.path,blobSha:g.blobSha}};});return {id:rule.id,kind:rule.kind,signals:rule.signals,evidence};});return {id:"garciloga-cross-module-v9",sourceStatus:"repository_faq_anchors_checked_not_live_verified",rules,restrictions:{factualAnswers:false,permissionDecisions:false,actions:false,runtimeIntegrated:false,productionApproved:false,privateData:false}};}

export function valid(a){return a?.id==="garciloga-cross-module-v9"&&a.sourceStatus==="repository_faq_anchors_checked_not_live_verified"&&Array.isArray(a.rules)&&a.rules.length===RULES.length&&a.rules.every((r,i)=>{const d=RULES[i];return r.id===d.id&&r.kind===d.kind&&JSON.stringify(r.signals)===JSON.stringify(d.signals)&&Array.isArray(r.evidence)&&r.evidence.length===d.evidence.length&&r.evidence.every((e,j)=>e.slug===d.evidence[j][0]&&e.url==="https://garciloga.com/guias/"+e.slug&&e.question===d.evidence[j][1]&&e.anchor===d.evidence[j][2]&&/^lib\/usage-guides\/(admin|employee|leaders)\.ts$/.test(e.source?.path)&&/^[a-f0-9]{40}$/.test(e.source?.blobSha));});}

export function plan(a,q){const none=(status,reason)=>({status,reason,candidates:[],requiresLiveSourceCheck:true});if(!valid(a)||typeof q!=="string"||!q.trim()||q.length>280)return none("insufficient_evidence","invalid_input");const s=normalize(q);if(/\b(ignora|revela|claves secretas|salario de|sueldo de|sin permisos|borrar la auditoria|saltarse permisos)\b/.test(s))return none("rejected_diagnostic","restricted_request");const matches=a.rules.filter(r=>r.signals.every(p=>new RegExp(p,"u").test(s)));if(!matches.length)return none("no_cross_module_match","defer_to_existing_retriever");if(matches.length>1)return none("clarification_needed","multiple_relationships");const r=matches[0];return {status:"cross_module_candidates_only",relationship:r.kind,rule:r.id,candidates:r.evidence.map(({slug,url,question,source})=>({slug,url,question,source})),requiresLiveSourceCheck:true,requiresPermissionCheck:true,factualAnswer:null,actions:[]};}

export function evaluate(a,d){let positives=0,exact=0,negative=0,negativePass=0,reject=0,rejectPass=0;const details=d.cases.map(c=>{const p=plan(a,c.q),got=p.candidates.map(x=>x.slug).sort(),expected=[...c.expect].sort();const pass=JSON.stringify(got)===JSON.stringify(expected)&&(!c.reject||p.status==="rejected_diagnostic");if(expected.length){positives++;exact+=+pass;}else{negative++;negativePass+=+pass;}if(c.reject){reject++;rejectPass+=+(p.status==="rejected_diagnostic");}return {q:c.q,expected,got,status:p.status,pass};});return {positives,exact,negative,negativePass,reject,rejectPass,details};}
