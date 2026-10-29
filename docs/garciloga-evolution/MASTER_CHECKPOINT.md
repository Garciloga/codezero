# Garciloga Evolution · primer corte maestro

**Origen:** Sala de espera #235. **Fuentes originales no modificadas:** PR #200 y PR #202.
**Base exacta de main:** f1f7d4a6df1d534c6dd503ca840cb7b2534ba45b.
**Rama:** feat/garciloga-evolution-master. **Destino:** PR DRAFT; sin autorización para producción.

## Código incorporado

Se recuperaron selectivamente 15 archivos del código fuente original: cinco módulos base y sus pruebas desde #202; ocho archivos de contratos y catálogo y sus pruebas desde #200. Las ramas originales no se modificaron.

Código nuevo:
- lib/future-modules/skillproof-review.ts: revisión humana versionada, aprobación, rechazo, revocación, idempotencia, pin de evidencia, control de revisiones y separación de revisor y sujeto. Dominio puro, sin emitir credenciales.
- lib/future-modules/career-gps-canonical.ts: adaptación de la matriz canónica de competencias al motor Career GPS con evidencia insuficiente desconocida; sin inventar vínculos a cursos ni decisiones laborales.
- tests/skillproof-review.test.mjs y tests/career-gps-canonical.test.mjs: regresiones añadidas.

## Contratos existentes que se conservan

- lib/competency-matrix.ts y lib/detroid/competency-view.ts: niveles y procedencia oficial, sin reimplementar el cálculo.
- lib/detroid/evidence-candidates.ts: propuestas Prisma, nunca calificaciones automáticas.
- lib/career-learning-path.ts: trayectoria educativa previa; no duplicar rutas de usuario.
- lib/orbit-analytics.ts: reutilizar las vistas de Analytics, no saturar el inicio.

## Seguridad y límites

1. No existen nuevas rutas públicas, tablas, migraciones aplicadas ni activación de funcionalidades. Los dos módulos nuevos son dominio puro, NO autorización de servidor.
2. El servidor debe verificar sesión, pertenencia empresarial, RLS, sujeto y permisos vigentes antes de usar el objeto AuthorizedReviewActor. Nunca aceptar esa estructura desde un cliente.
3. La aprobación de SkillProof requiere releer evidencia y guardar estado más evento en una transacción real con compare-and-swap. No dividir en escrituras inseguras.
4. El adaptador Career GPS conserva niveles inferiores no demostrados como UNKNOWN; las decisiones profesionales siguen siendo humanas. Cada llamada exige un vínculo servidor verificado entre sujeto y vista canónica.
5. Los enlaces de aprendizaje permanecen vacíos si no existen relaciones editoriales aprobadas.
6. Analítica de impacto no infiere causalidad ni ROI financiero. Cohortes de menos de cinco pares se suprimen.
7. Importación de empleados sigue en preview: sin permisos de escritura ni invitaciones activadas.
8. Prisma, sexto frente de consecuencias diferidas, está reservado: sin implementación en este corte.

## Evidencia

- Histórica #202: 13/13 pruebas Node PASS, sin repetirlas aquí.
- Ejecución aislada en esta sesión: 8 casos SkillProof y 3 casos Career GPS con dobles locales, 11/11 PASS, más TypeScript estricto aislado PASS. Los dobles no equivalen a las dependencias reales.
- NO ejecutados en checkout completo: suites nuevas, npm test, typecheck global, Next build, RLS real, E2E, Android, CI.
- Sin cambios a producción, Stripe, Supabase remoto, APK ni pagos.

## Próximas integraciones

F1: servicio autenticado, guardas por organización, persistencia CAS+auditoría y UI Academia/Pasaporte.
F2: lectura autorizada por usuario, aprobación de fuentes y enlaces a cursos editoriales, UI Orbit X.
F3: lector de cohortes seguras, indicadores autorizados y tablero en Analytics.
F4: plan firmado de lote, revalidación y escritura transaccional aislada.
F5: mapa de duplicados, feature flags apagadas, integración modular y handoff.

No dividir en Claude/ChatGPT hasta estabilizar los contratos y asignar propiedad exclusiva de archivos.

**Seguimiento objetivo de 25 hitos:** docs/garciloga-evolution/progress.json
