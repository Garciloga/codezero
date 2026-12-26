# Zona de despegue — Garciloga 360°
Fecha: 24 octubre 2026
PR de integración: #254 · Rama: `release/zona-de-despegue-20261024-236-237-245-252`

## Código consolidado de origen

| PR fuente | Incremento admitido | Estado |
| --- | --- | --- |
| #236 | Recorrido de seis módulos con paginación, navegación táctil y acceso accesible | Integrado sobre recursos absolutos ya publicados |
| #237 | Menú móvil/rail, contraste, CSS de accesibilidad y smoke preparado | Integrado; QA visual autenticada pendiente |
| #245 | Academia 360°, 10 módulos, APIs, RLS/migraciones y traducciones de 4 idiomas | Integrado con flags apagados; activación/SQL QA pendientes |
| #252 | Legibilidad Inicio PC/Android | Ya contenida en `main` desde #251; conservada, sin duplicar |

## Validación del commit exacto

- SHA integrado: `8828f9ac683f30bb9981891bc32c685cf989140e`.
- Vista previa compilada: `dpl_D2p3zycZNmL2tVzw2oH7MFkdCFdf` **READY**, URL: https://codezero-3rkdq9dtd-codezerov1.vercel.app.
- Next.js + TypeScript: PASS; 38/38 pruebas adicionales en `test:launchpad` incluyendo Academia 360°, menú accesible, legibilidad y recorrido.
- Revisión de recursos HTTP en preview: `/`, `/inicio`, `/login`, `/recorrido`, CSS/JS de recorrido y `/api/health`: **7/7 HTTP 200**.
- `main` se sincronizó como segundo progenitor del commit de conciliación `9725d9973b5d11a3984813965909b094e405e2d3`; animaciones y actualizaciones públicas no se pierden.
- La rama de despegue no debe fusionarse hasta cerrar las puertas siguientes.

## Puertas pendientes antes de producción

1. **Academia 360° / QA Supabase:** validar el historial real de migraciones del entorno de pruebas, completar migraciones pendientes (especialmente `20261026140000` y `20261026150000`) con aprobación y en orden, sin tocar producción.
2. **Aislamiento/roles:** E2E autenticado real con varias empresas y personas; comprobar RLS, planes, permisos, invitaciones de partners y flags.
3. **UI y accesibilidad:** Chromium PC/Android en tamaños 320–412/1280–1920, contraste AA, teclado, lector de pantalla, menú, recorrido y optimización móvil.
4. **Idioma y permisos:** revisión de 331 nuevas traducciones ES/EN/PT/FR; Language Pro pronunciación/micrófono requiere proveedor y permisos explícitos.
5. **Salida comercial:** preparar runbook, backups, rollback, comprobaciones SQL idempotentes y autorización expresa de aplicación de migraciones, activación global y despliegue.

### Protección

`GARCILOGA_ECOSYSTEM` debe seguir desactivado por defecto. **No se aplicó SQL en producción, no se tocó Stripe Live, no se compiló APK ni se fusionó este PR a `main`.**

La Zona de despegue contiene código consolidado, no una certificación E2E completa. Los PR de origen salen del inventario de código pendiente en Sala de espera y se conservan por trazabilidad.
