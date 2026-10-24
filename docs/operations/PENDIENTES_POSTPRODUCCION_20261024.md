# Pendientes posteriores al despliegue — fuera de Zona

Corte: 2026-10-24. **Esta lista es seguimiento, no contiene código admitido a la Zona ni autoriza un despliegue.**

## Pendiente de implementación/corrección, activación o aceptación

1. Corregir vista «Recorrer 6 módulos» reportada en la app.
2. Ajustar aprovechamiento del ancho y escala en escritorio.
3. Corregir contraste y legibilidad en modo claro.
4. Corregir densidad, orden y tipografía del menú.
5. Certificar Android en dispositivo real y publicar APK instalable con firma, versión y SHA-256 verificados.
6. Completar compilación, pruebas y distribución futura de iOS (no hay IPA publicada).
7. Activar 19 cursos de práctica del PR #231: migración productiva, importación aprobada, flags y QA autenticado. **Su código ya está en producción; no reingresar ese código a Zona.**
8. Completar aceptación E2E autenticada por roles, aislamiento y navegadores/Android sobre producción/QA controlada.
9. Certificar flujos externos pertinentes de Stripe Test, CFDI/PAC y correo; no tocar Stripe Live sin autorización.
10. Solucionar health 503 de la preview QA de la Zona histórica (la producción ya pasó el smoke).
11. Revisar banderas de módulos que siguen desactivados; activar solo después de dependencias y aprobaciones.
12. Revisar advertencias de seguridad existentes (protección de contraseñas filtradas y privilegios RPC identificados en el checkpoint).

## Exclusión obligatoria

Los cambios de producto ya publicados en `main` o asociados a un deployment de producción READY quedan fuera del siguiente paquete, aunque un PR conserve un título `DRAFT` o falten QA/activaciones. Conciliar por SHA, aplicación real, migraciones e interruptores, sin asumir que `merged` equivale a funcionalidad disponible.

Fuentes principales: checkpoint del 24/oct/2026, PR #76, PR #231 y verificaciones Vercel del 24/oct/2026. Reconciliar antes de admitir código nuevo.
