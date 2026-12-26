# Radar de Futuro Profesional — Garciloga V1

## Propósito
Visualizar la trayectoria individual y comparar habilidades verificadas con un perfil educativo de una posición, **sin producir decisiones de recursos humanos ni porcentajes de empleabilidad o ascenso**.

## Fuentes existentes
- Puesto real, objetivo profesional y ruta asignada: `organization_memberships` filtrada a la organización activa y el `auth.uid()` del titular.
- Historial de evidencias: `trainingPerson(account.user.id, org)` + `readTrainingPerson` con sesión Supabase y RLS.
- Perfiles educativos: versiones vigentes de `learning_job_profiles`, a través del mismo lector.
- Niveles demostrados: `competencyProfile(evidence,target)`. No se usa el progreso de lecciones como competencia.
- Posiciones publicadas: `ROLE_WORKFLOWS`.

## Lógica de comparación
1. Si el usuario selecciona una posición de exploración, se usa únicamente como benchmark educativo; no se guarda.
2. En ausencia de exploración, si el objetivo profesional coincide exactamente (normalizando acentos) con un puesto del catálogo, se compara ese perfil.
3. En caso contrario se muestra la ruta formativa asignada, con una etiqueta explícita que impide confundirla con el objetivo profesional.
4. Una competencia tiene medida comparable solo con al menos tres evidencias y nivel demostrado 1–4. Falta de evidencia, incluido 0/4, aparece en **por evaluar**, nunca como brecha comprobada.
5. Las competencias medidas se separan en **al nivel esperado** o **por fortalecer** respecto a la versión seleccionada del perfil.
6. Cobertura de medición se expresa como conteo, jamás como 'probabilidad de promoción' o una nota personal.
7. Fallos en lectura de datos no se convierten en ceros ni en valores estimados.

## Privacidad y despliegue
- Solo lectura, sin nuevas migraciones, IA con costo ni escrituras.
- Aislamiento por cuenta autenticada y organización elegida; cliente no puede aportar `user_id` ni `organization_id` libremente.
- Inicio individual y pantalla `/radar-profesional`; ES/EN/PT/FR; CSS responsive claro/oscuro.
- Pruebas E2E y GitHub Actions no requeridas, por autorización previa del titular. No deben presentarse como aprobadas.
- Gate disponible: `npm run build` (prebuild incluye `tests/future-radar.test.mjs`) y Vercel READY, y comprobación de las políticas RLS existentes.
