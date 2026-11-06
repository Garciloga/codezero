# Garciloga Time Off — núcleo sin nómina (rama candidata)

**No fusionado ni desplegado a clientes.** Base: `main` `a9029c84cc6f58cb5bd69de1054a06a1a9619fb6`. Origen: PR [#584](https://github.com/Garciloga/codezero/pull/584). Complemento QA: PR [#600](https://github.com/Garciloga/codezero/pull/600).

## Incluido

- 28 migraciones de la serie `20261109090000`–`20261109092700`, sin las migraciones 928–939 de traspasos de nómina.
- 7 módulos TypeScript del motor Time Off y conciliación.
- 18 endpoints de solicitudes, saldos, políticas, aprobaciones y conciliación; sin endpoints `payroll` ni rutas que dependan de 928–951.
- 6 pruebas de dominio/contratos de este subconjunto.

## Límites y condiciones antes de fusionar

1. Esta candidata no incluye aún interfaz de cliente completa. No exponerla como módulo comercial.
2. NO se aplicaron migraciones a producción. Probar la secuencia elegida en un entorno de esquema limpio equivalente a main; QA ya tiene otras migraciones que pueden ocultar dependencias.
3. Revisar cambios concurrentes de `main`, roles, RLS, idempotencia, turnos nocturnos y controles de saldo. No ofrecer nómina.
4. Integrar más adelante festivos regionales, delegaciones, revisión de turnos y expedientes sin traspasos de nómina desde el #600.
5. Correr `npm test`, `npm run typecheck`, `npm run build`, SQL sobre base descartable y verificaciones autenticadas. E2E pendiente y no bloqueante automáticamente.
6. Mantener este PR como **DRAFT** hasta cerrar migraciones, compilación y permisos.

**Alcance:** desarrollo de núcleo aislado, no validación comercial ni fusión automática.
