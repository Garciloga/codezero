# QA Garciloga · Primer acceso al dashboard local y corrección de estado vacío

Fecha de observación: 13/oct/2026, entorno Windows Lenovo en `http://127.0.0.1:3000/dashboard`. Evidencia: captura proporcionada por propietario, no reproducida con datos de producción.

## Evidencia visible

- Ruta `/dashboard` renderizada en navegador local, navegación lateral y acciones de perfil/salida visibles, plan `free`, progreso `0%`, competencias «Aún no hay resultados».
- El dashboard servidor `app/dashboard/page.tsx` verifica `getServerUser()` y redirige a `/login` cuando no hay usuario. La pantalla es evidencia fuerte de **sesión Supabase autenticada para esta solicitud**, pero no verifica persistencia tras reinicio, correo confirmado, perfil completo o aislamiento RLS.
- Mensaje contradictorio: «Tu ruta está completada» con 0% de avance y sin competencias; botón Empezar apuntaba por defecto a `/certificates`. `app/components/next-step.tsx` usaba el texto de finalización siempre que `nextLearningStep` devolvía `null`, incluso si el catálogo local aún está vacío. No equivale a ruta finalizada.
- Nombre de saludo «estudiante» aunque se usó un nombre ficticio en signup: **perfil/metadata aún pendientes de comprobar**, no concluir que hay una causa única.
- Catálogo MVP 15/15 en DB local y Auth/signup HTTP 200 ya se habían observado; no declarar E2E aprobado sin verificar las relaciones reales y confirmación.

## Corrección únicamente en rama QA Draft

- `lib/next-step-empty.mjs` y tipado: estado sin actividades informa «Aún no hay actividades disponibles» y no ofrece enlace inventado; **solo cuando existe evidencia de certificado** se muestra «Tu ruta está completada» y enlace correcto `/certificate`.
- `app/dashboard/page.tsx` transfiere `completionVerified={Boolean(certificate)}` al componente.
- `app/components/next-step.tsx` evita fallback `/certificates` y usa el estado vacío basado en evidencia.
- `tests/garciloga-local-empty-dashboard.test.mjs` protege los comportamientos vacío/certificado y la exigencia de guard de usuario.
- CI `.github/workflows/garciloga-local-qa.yml` ejecuta test offline y build Next.js en borrador.

## Próxima validación en Lenovo

1. **Sin cerrar la sesión**, visitar `http://127.0.0.1:3000/profile` (Perfil) y comprobar que la sección Datos muestra plan free, estado active y nombre de usuario de prueba. Compartir solo indicadores y ocultar email/IDs.
2. Si saludo genérico o perfil incompleto, ejecutar SQL de **solo lectura**, filtrado al correo ficticio en Studio CLI local, que devuelva solo existencia de `auth.users`, `profiles`, `usage_monthly`, confirmación y `full_name IS NOT NULL AND length(trim(full_name))>0`; no mostrar correo ni ID.
3. Comprobar bandeja `http://127.0.0.1:54324` sin compartir enlaces/tokens de confirmación; probar logout/login y sesión persistente después.
4. Una vez guardada la evidencia, actualizar rama mediante `git pull --ff-only` después de detener Next.js con Ctrl+C, verificar test y reiniciar dev en 127.0.0.1; no tocar Docker/DB/producción.

**Estados sin certificar:** piloto 0/8 E2E, comercial 0/17 E2E. Producción, pagos, usuarios reales y cloud inalterados.
