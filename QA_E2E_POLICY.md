# Política de pruebas E2E · decisión del 21 de octubre de 2026

Decisión de Isaac López García (propietario): las pruebas E2E de navegador dejan de ser obligatorias y la prioridad pasa a los tickets de clientes.

## Qué cambia

- El job `browsers` de `.github/workflows/ci.yml` (Chromium, Firefox y WebKit) sigue ejecutándose, pero sus pasos de prueba usan `continue-on-error`. Un fallo genera una advertencia (`E2E advisory`) y una nota en el resumen del job; no bloquea merges ni despliegues.
- La matriz empresarial autenticada (#130) deja de ser una compuerta de lanzamiento.
- Los tickets y sugerencias de clientes, incluidos los reportes «Vista previa ·» del simulador y los laboratorios, se atienden antes que la cobertura E2E.

## Qué sigue siendo obligatorio

- `npm test`, `tsc --noEmit` y `npm run build`.
- Comprobaciones de base de datos en PostgreSQL desechable, auditoría de traducciones y auditoría de marca (job `build`).
- La instalación del navegador y los builds de fixtures dentro del job `browsers`: si fallan, el job falla, porque eso indica un problema de entorno y no de pruebas.
- Evidencia por SHA. Si GitHub Actions no corre (#85), no se declara CI PASS.

## Cómo se atiende un fallo E2E

1. Se registra como ticket con el motor, el paso y el SHA.
2. Se prioriza junto con los tickets de clientes según el impacto real en usuarios.
3. Nunca se borra ni se desactiva una prueba E2E para ocultar un fallo; se corrige o se documenta.

Registro en Notion: «Atención de Isaac · Intervenciones y aprobaciones» (decisión vigente del 21/oct/2026).
