# Garciloga 360° · Progreso (Prompt 1)

Rama: `ccr-47f73d23-83o9fx` (sobre `main` @ `2532f81`). Sin despliegue, sin producción, sin Stripe.

| # | Módulo | Avance verificado | Restante principal |
|---|---|---|---|
| 1 | Studio | 70 % | Editor visual enriquecido, subida segura de archivos, branding por academia, certificado vinculado |
| 6 | Knowledge Hub | 85 % | Categorías jerárquicas, vínculo con procesos (aviso de revisión vencida ya activo) |
| 8 | Partner Academy | 65 % | Branding por portal, reporte dedicado, invitación desde portal |
| 9 | AI Readiness | 85 % | QA real; recomendación ya calculada por puesto y diagnóstico |
| 11 | Launchpad | 90 % | QA real (autoasignación por puesto ya implementada en `eco.daily`) |
| 12 | Pulse | 85 % | QA real; recordatorio diario ya conectado a `eco.daily` |
| 15 | Academy Live | 80 % | Unificación con `workshops` (recordatorio 24 h ya activo) |
| 26 | Language Pro | 75 % | Voz/pronunciación pendiente (sin servicio comprobado); nivel MCER orientativo ya calculado |
| 27 | Offline | 75 % | QA en dispositivo; copia cifrada AES-GCM ya activa en web y en las WebView de Android/iOS |
| 28 | Guilds | 70 % | Comunidades públicas entre empresas, búsqueda en publicaciones |

Global ponderado: **78 %**. Ningún módulo llega al 100 %: falta QA en Supabase real, E2E autenticado, revisión visual 320–412 px y móvil nativo (ver RELEASE_GATES.md).

Verificado en esta sesión: `tsc --noEmit` ✔ · `next build` ✔ · `npm test` 1173/1173 ✔ · `npm run test:database` ✔ (incluye `learning-ecosystem-db-check`, 15 comprobaciones de aislamiento, permisos y flujos).

Conciliación: no hay PR abiertos que toquen `eco_*`. `workshops`, `organization_playbooks`, `organization_academies` y `/community` siguen intactos; su unificación con la capa `eco_*` queda para los prompts siguientes.

Sesión 2: migración `20261026100000_learning_ecosystem_automation.sql` (trabajo `eco.daily` cada hora: Pulse, Live 24 h, revisiones vencidas, Launchpad automático), `lib/eco/offline-vault.ts` (copia offline cifrada ligada a la organización), nivel MCER orientativo y recomendación de AI Readiness.
