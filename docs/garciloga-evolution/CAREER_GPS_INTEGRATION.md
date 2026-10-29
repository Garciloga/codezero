# Garciloga Evolution · Career GPS · entrega F2

Rama aislada: feat/garciloga-evolution-master (PR #293). No producción, migraciones ni feature flags activados.

## Funcionamiento

1. El lector server-only lib/future-modules/career-gps-server.ts devuelve DISABLED salvo sandbox válido y GARCILOGA_EVOLUTION_CAREER_GPS=1. Depende además del flag histórico de role-training.
2. roleTrainingSession() establece sesión; cada consulta usa el propio session.user.id, nunca un sujeto enviado por el navegador.
3. readTrainingPerson() consulta con RLS y membresía activa. El alcance individual usa organizationId=null, siempre sobre el propio usuario.
4. proposeCareerGPSFromCanonical() conserva la vista canónica de competencias. Evidencia insuficiente no se traduce en nivel 0 ni en autorización de empleo.
5. Los perfiles solo pueden proceder de los puestos autorizados que proporciona learning_job_profiles. Se elige la versión más reciente y se rechazan puestos arbitrarios.
6. readCompetencyCatalogPort() resuelve actividades publicadas y habilitadas con revisiones coherentes. Las sugerencias no son evidencia ni modifican asignaciones.
7. app/evolution/career-gps/page.tsx es una página SSR Orbit X, noindex, responsive, enlazada al mapa de carrera solo cuando el sandbox está habilitado.

## Accesos

- Personal: /evolution/career-gps — sin otro ID de sujeto.
- Organización: /evolution/career-gps?organization_id=UUID — membresía viva + RLS.
- Puesto: position=clave-editorial — debe existir en los perfiles autorizados para la lectura.
- La ruta retorna 404 fuera del sandbox o ante una vista no autorizada; sin API pública, escritura ni exportación.

## Bloqueadores antes de liberar

- positionLockEnabled y entitlements del usuario pueden impedir abrir algunas actividades aunque el catálogo general las haya publicado. Las prácticas se presentan como sugerencias, no como enlaces profundos garantizados; F2-03 sigue parcial.
- No hay comprobación contra RLS real, interfaz física Android ni build completo. F2-05 sigue parcial.
- La pantalla nueva está en español; localización EN/PT/FR pendiente.
- Ninguna sugerencia concede empleabilidad, ascenso, competencias ni certificados.

## Evidencia

- readOwnCareerGPS: 6/6 pruebas focales Node PASS y TypeScript estricto focal PASS con módulos locales de prueba, NO con el checkout completo del repo.
- 12/12 comprobaciones estáticas de seguridad de alcance y UI del código leído desde GitHub PASS.
- Tests añadidos al repositorio: tests/career-gps-service.test.mjs y tests/career-gps-ui.test.mjs; no ejecutados aún desde checkout real.
- npm test, Next build, Supabase RLS y Android real: NOT RUN; no GitHub Actions de pago.

## Continuación

1. Contrato de actividades accesibles por plan/puesto/organización y enlaces directos solo cuando estén permitidos.
2. QA visual PC/Android, localización y validación de rutas.
3. SkillProof: SQL transaccional en Postgres descartable con RLS y autorización real antes de habilitar endpoints.

Seguimiento por hitos: docs/garciloga-evolution/progress.json.
