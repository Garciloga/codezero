# Garciloga Talent — empresas primero; bolsa de empleo retirada

## Objetivo autorizado (2026-11-03)

Las **empresas** buscan talento por las posiciones del catálogo oficial
`lib/position-curricula/published.json`, y solicitan a Garciloga la evaluación,
selección y presentación privada de candidatos consentidos. Talent **no** es un portal
de vacantes públicas ni una plataforma de autoproposición.

## Flujo de extremo a extremo

1. Empresa con sesión verificada y permiso Talent `vacancies.read` accede a
   `/talent/empresa` y selecciona exclusivamente su organización autorizada.
2. En `/talent/empresa/[organizationId]` busca por las nueve posiciones oficiales
   (el listado crece con el JSON publicado). No ve datos personales, CV, puntuaciones,
   evidencia educativa ni número de personas de otros tenants.
3. Owner/recruiter habilitado y con permiso **CRM `can_operate`** elige su cliente
   activo, alcance (evaluación, presentación o ambos), número requerido y criterios
   observables. La solicitud se guarda en la operación existente `talent02_vacancy_v1`
   como **draft** con `program_key` oficial, nunca se publica al candidato.
4. El equipo responsable revisa requisitos y autoriza el proceso privado desde
   `/talent/operaciones/[organizationId]`. La búsqueda de personas la hace Garciloga
   por fuentes legítimas y opt-in, respetando exclusiones y base legal.
5. Antes del contacto, consentimiento `contact` activo de Talent Network. Invitación
   privada con token individual, empresa/vacante/cliente vinculados y consentimiento
   de tratamiento/compartir para el proceso. El candidato acepta o rechaza.
6. Evaluaciones e Interview OS usan el caso y rúbrica aprobados; material formativo
   de la Academia, árbol decisional, documentos y resultados **no se transfieren**
   sin permiso granular por dato, destinatario, finalidad y vigencia.
7. El profesional autorizado de Garciloga genera shortlist / Hiring Room. El
   hiring manager solo ve expedientes de su vacante asignada y evidencia permitida.
   Revocar permiso bloquea nuevas lecturas. Toda decisión es humana.
8. Ofertas/colocación y CRM/finanzas existentes permanecen conectados; ningún
   cargo ni publicación es una consecuencia de registrar la solicitud.

## Cambio de producto y compatibilidad

- Eliminados de la UI del candidato: pestaña **Oportunidades**, búsqueda de vacantes,
  formulario **Postularme** y lenguaje de bolsa de empleo.
- `POST /api/talent/candidate/[organizationId]` con operación `apply` responde
  **410**. El portal muestra únicamente títulos de procesos ya iniciados, nunca un
  catálogo general de vacantes. Se conservan procesos históricos, retirada, ofertas,
  entrevistas, archivos y derechos de privacidad.
- La SQL `supabase/manual/20261103_talent_job_board_shutdown.sql` revoca el RPC
  público, rechaza inserción directa y limita la lectura de proyecciones a procesos
  del propio candidato. **Debe aplicarse y probarse en QA real primero**; crear el
  archivo NO modifica producción.
- `talent_pool` en el portal es un consentimiento voluntario; NO se equipara a permiso
  universal de compartir. Las autorizaciones de `sharing_with_client` de procesos
  anteriores pueden revocarse; el permiso específico para cada nueva presentación
  se sigue gestionando por invitación y Hiring Room.
- Las herramientas para procesar invitaciones no se borran; la etapa `sourced`
  representa el proceso privado, no una postulación abierta.
- No eliminar registros antiguos ni tablas financieras. Mantener auditoría y garantías.

## Matriz de permisos

| Actor | Catálogo oficial | Crear solicitud | Buscar fuentes internas | Ver identidad/evidencia | Presentar |
|---|---|---|---|---|---|
| Visitante | Marketing público | No | No | No | No |
| Empresa owner/recruiter habilitado | Sí | Sí, CRM can_operate | No directamente | Solo autorizado por proceso | Mediante revisión y Hiring Room |
| Hiring manager empresarial | Sí | No sin rol elevado | No | Solo vacantes asignadas y consentidas | Participa en revisión |
| Operador Garciloga autorizado | Sí | Según permisos | Solo fuentes con base legal | Bajo alcance y auditoría | Sí, con permisos |
| Persona candidata | Sus propias invitaciones | No | No | Sus datos propios | Consiente o revoca |

## QA y gates de salida

- Typecheck y build completo Next.js.
- Caso sin sesión, tenant ajeno, empresa sin CRM `can_operate`, HM, owner y recruiter.
- Posición inexistente o no publicada rechazada; formulario completo genera solicitud
  en draft, sin `talent_candidate_vacancies` publicada ni consentimiento implícito.
- Filtros de catálogo ES/móvil, sin desbordamiento.
- `apply` devuelve 410; DB RPC directo denegado; INSERT candidato denegado.
- Un candidato no puede enumerar proyecciones ajenas ni leer evidencia sin concesión
  granular; una revocación bloquea nuevas lecturas; permisos de dos empresas aislados.
- Invitación, evaluación, autorización shortlist y oferta siguen operativos sin bolsa.
- E2E alojadas son distintas de pruebas unitarias/fixtures; no afirmar PASS sin run.
- No se despliega el cambio de autorización SQL sin ensayo sobre baseline QA real y
  checkpoint/rollback comprobados. No activar flags adicionales para sortear bloqueos.

## Estado de esta entrega

Código de interfaz/API + propuesta SQL de seguridad, pendientes de verificación final
remota y adopción controlada del SQL. La existencia de PR o build local no acredita
que SQL productiva haya cambiado.
