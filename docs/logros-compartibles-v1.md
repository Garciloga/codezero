# Logros compartibles V1 — interfaz privada y publicación voluntaria

La plataforma ya permitía compartir certificados, portafolios, evolución mensual y enlaces SkillProof. Este desarrollo crea un espacio consolidado en `/logros-compartibles` sin duplicar sus servicios ni tocar las políticas de privacidad.

## Funciones
- Tarjetas visuales de competencias realmente demostradas (nivel 3–4 y mínimo tres evidencias válidas independientes del lector canónico).
- Certificados emitidos, diferenciando el estado **privado** del estado **publicado/verificado** de `certificate_publications` (RLS del titular).
- Solo un certificado con `status=verified` y `public_id` UUID puede mostrar enlace público y acceso de compartir a LinkedIn o copiar URL. En ningún caso se publica el certificado al hacer clic en el dashboard.
- El resto remite a `/certificates`, cuyo componente de publicación exige consentimiento expreso. Portafolio, evolución compartible y SkillProof también usan sus flujos existentes de consentimiento, vigencia y revocación.
- Misma página para PC y Android, ES/EN/PT/FR, claro/oscuro, accesibilidad.

## Aislamiento
- `accountNavigation` activo; lecturas `createServerSupabase` de `certificates` y `certificate_publications` filtradas por `account.user.id`.
- Competencias con `trainingPerson(account.user.id,org)`, sin admin client.
- Sin nuevas tablas, migraciones, API de pagos o publicación automática.
- El componente `AchievementShareActions` solo copia una URL cuyo certificado ya está publicado, y abre LinkedIn tras una interacción explícita del usuario.

## Pruebas y release
- `tests/shareable-achievements.test.mjs` en prebuild.
- Vercel Preview + TypeScript requeridos.
- E2E y GitHub Actions omitidos por orden del usuario; no equivalen a aprobación.
- El PR se conserva en Zona de abordaje hasta autorizar fusión/despliegue.
