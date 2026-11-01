# Mariana Vega · demo de PRISMA y transición CS → AM (QA)

**Estado (2026-11-01):** vista sintética desplegada en preview QA protegido y pendiente de validación de la última versión con portafolio. La identidad Auth y sus intentos persistidos todavía NO están creados. No desplegar a producción.

## Qué se podrá comprobar

- Cuenta **sintética** de laboratorio: mariana.vega.prisma@demo.garciloga.test.
- Perfil inicial customer_support, exploración declarada account_manager; empresa aislada Garciloga · Laboratorio ficticio PRISMA.
- Acceso QA a los 24 capítulos con plan de prueba pro **sin Stripe, sin cargos**. La excepción de navegación no da permisos de administrador ni acceso a otros usuarios.
- **19/24 capítulos finalizados (79.2%, aproximadamente 80%)**, 1 caso en curso y 4 capítulos pendientes. Un segundo intento del capítulo 1 muestra corrección de decisiones, después de un intento donde una promesa prematura desencadena una consecuencia diferida.
- **24 árboles DAG completos**, incluidos los cinco capítulos que aún no están terminados: nodos visitados/no visitados, todas las alternativas, enlaces al siguiente nodo, requisitos y consecuencias diferidas. En la historia sintética solo hay 19 capítulos completos, uno iniciado y cuatro sin empezar.
- Métricas calculadas a partir de eventos de replay, distribución narrativa de siete meses, cuatro ejemplos de portafolio y tarjetas de certificaciones **solo de vista previa**, sin emisión.
- Resultados reales del motor a partir de comandos válidos y versiones del catálogo; no se inserta puntuación derivada ni se inventa evidencia humana.

**Separación obligatoria:** la línea temporal ficticia, trabajos de ejemplo y certificados visuales de /demo-prisma son presentaciones de prueba, NO resultados persistidos, NO revisiones académicas y NO certificados verificables. No deben contaminar BI, indicadores comerciales ni expedientes de clientes.

## Comprobaciones y ejecución

Primero ejecutar la prueba de generación sin cambios:

    node --experimental-strip-types scripts/seed-prisma-cs-am-showcase.mjs
    node --test tests/qa-prisma-cs-am-showcase.test.mjs

Requisitos del entorno QA: Node 22+, dependencias del repositorio instaladas, flags de Detroid habilitados para QA (CODEZERO_DETROID=1, CODEZERO_WORKSPACE_SANDBOX=1, CODEZERO_ENVIRONMENT=sandbox, CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp), conexión QA verificable.

Para provisionar, suministrar **en la máquina segura** estas variables desde un gestor de secretos (nunca en GitHub, capturas, comentarios o chat): GARCILOGA_QA_SUPABASE_URL = https://lfbviwinvgcydgcpfezp.supabase.co, GARCILOGA_QA_SERVICE_ROLE_KEY de ese proyecto y GARCILOGA_QA_DEMO_PASSWORD (mínimo 16 caracteres). Ejecutar:

    node --experimental-strip-types scripts/seed-prisma-cs-am-showcase.mjs --apply

La operación crea o verifica la identidad con Auth Admin, marca app_metadata, da plan pro **solo en QA**, crea organización y objetivo profesional de demostración, y avanza intentos mediante RPC CAS con historial inmutable. Es idempotente para intentos que coincidan; aborta ante diferencias. No se hace escritura directa a Auth SQL, no se toca producción/Stripe.

Después: iniciar sesión en la **aplicación apuntando a QA** y abrir /demo-prisma; comparar /detroid y /analytics/prisma. Confirmar salida del generador SEEDED_IN_QA, leer los 19 capítulos terminados, comprobar dos rutas diferentes en el primer caso y que faltan cinco capítulos por completar. Validar roles y RLS: otra cuenta de QA NO puede acceder a /demo-prisma ni a los intentos de Mariana. Verificar ausencia de certificados emitidos y de registros de producción.

**Advertencia:** el demo no está disponible en el sitio público ni en producción mientras no se autorice su despliegue a un entorno QA con las flags adecuadas. La generación del PR y el dry-run no crean por sí solos el usuario. Se requiere CI/typecheck, despliegue del preview y ejecución restringida del seeder para declarar el demo listo.


## Resultado verificable del 1 de noviembre de 2026

- **Preview read-only desplegado:** https://codezero-oq124henj-codezerov1.vercel.app/demo-prisma
- **Vercel:** deployment dpl_Ar7PEgXWjvy7LizGTQyr19PLppeD, estado READY, commit 3f919c0423ab99ba8533d81a2f1f2bb7b580d766.
- **Build:** las tres pruebas de tests/qa-prisma-cs-am-showcase.test.mjs pasaron, 0 fallos; compilación y TypeScript sin errores en Vercel.
- **Vista sintética:** ahora muestra los árboles de 19 capítulos calculados en servidor, las alternativas y consecuencias, sin necesidad de crear datos personales.
- **Aislamiento:** variables Vercel limitadas a la rama de demostración y a Supabase QA. La clave administrativa queda sustituida por un valor inerte para impedir que el preview use el secreto productivo compartido. Por ello, el preview funciona en **modo visual read-only**, no como una cuenta con datos persistidos.
- **Supabase QA:** lectura posterior constató 0 cuentas con el email de Mariana y 0 intentos qa_demo_cs_am_. No se afirma que el usuario exista o que haya completado capítulos realmente.
- **Protección:** el proyecto tiene Vercel Deployment Protection habilitado. La visualización puede requerir autenticación en Vercel.
- **Pendiente:** provisionar la identidad por el API oficial Auth Admin usando una clave QA dentro de un runner seguro y ejecutar el seeder con acceso de administración QA; reconfigurar el secreto de esta rama para lectura de casos y completar E2E autenticado. No se modificó producción ni Stripe.

## Ampliación visual sin escrituras QA

- Vista nueva: `app/demo-prisma/showcase-chapters.tsx` — los 24 DAG, 19 caminos finalizados, capítulo 20 parcial y cuatro capítulos intactos; analítica con conteo real de comandos, opciones y consecuencias del motor.
- Portafolio visual: `app/demo-prisma/showcase-portfolio.tsx` — cuatro entregables ficticios no evaluados y cuatro tarjetas explícitamente sin emisión.
- Se ocultaron los enlaces a módulos autenticados en el modo de observación sin cuenta; el progreso se representa como **79.2%**.
- `tests/qa-prisma-cs-am-showcase.test.mjs` pasó de tres a **seis pruebas**, incluida la ejecución real de los 24 escenarios y validación de que el capítulo 20 esté activo y los cuatro últimos sin empezar.
- `scripts/seed-prisma-cs-am-showcase.mjs` compara campos semánticos de comandos sin depender del orden interno JSONB de PostgreSQL.
- **Importante:** no se permite completar el Auth admin desde la interfaz conectada si el proveedor bloquea la operación. Solo usar el generador dentro de un runner de QA con secretos autorizados y controlados, nunca mediante SQL directo a `auth.users` ni funciones públicas temporales.

### Prueba de motor independiente (6/6 PASS)

Se extrajo `lib/detroid/qa-showcase-traces.ts` como motor puro para que la compilación de Vercel ejecute la reconstrucción de los 24 DAG con `node --experimental-strip-types`. La prueba confirma 24 escenarios disponibles, 19 cierres, 1 intento parcial y 4 sin decisiones. No basta con inspeccionar el JSX.
