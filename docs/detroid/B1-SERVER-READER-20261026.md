# B1 · integración del lector en servidor · 26 octubre 2026

## Entregado

`trainingPerson` conserva sesión/flags y delega la lectura en `readTrainingPerson`. El resultado mantiene `session`, `evidence`, `profile`, `summary`, `profiles` y `position`; agrega `competencyView`. No cambia las firmas de los consumidores existentes. La vista canónica y el resumen usan la misma fecha de lectura, perfil versionado y conjunto de evidencias del sujeto/contexto. No se crean tablas ni otro cálculo de competencias.

Se comprueba membresía activa del actor, organización activa y membresía activa del sujeto para contexto corporativo. Un perfil personal ajeno se deniega antes de consultar. Se conserva cliente de sesión y RLS; no se usa cliente administrador. Los fallos de consultas y de páginas posteriores rechazan la lectura en lugar de mostrarse como cero progreso. Se deduplican IDs y excluyen registros futuros o con fecha inválida también en el resultado legacy, evitando discrepancias con la nueva vista.

La comprobación de membresía no concede acceso a otra persona: la política existente `training_history_read` sigue limitando filas por `auth.uid()` y `codezero_private.organization_access`. Los tests del transporte no verifican esta política. No hay caché ni se reutiliza membresía de otra petición. La lectura paginada no es una transacción MVCC única; una revisión concurrente entre páginas requiere una futura lectura transaccional si se necesita esa garantía.

## Inventario y reconciliación focal B0

Base de este bloque: detroid `0a8b552438a390421552f8ba8c96286e464b042e`. Al inspeccionar `detroid...main`, main tiene 8 commits exclusivos y detroid 13. No se fusionan automáticamente ramas.

Comparación directa con main: `lib/role-training-server.ts`, `lib/competency-matrix.ts`, `lib/workspace-pages.ts` y `lib/professional-passport.ts` idénticos a la base detroid antes de editar. El diff de main incluye Academia/equipos, scripts QA y dos migraciones nuevas; no se trasladan ni se duplican en este bloque. Esta comprobación es focal, no una reconciliación completa de B0.

| Fuente existente | Uso en B1 | Pendiente |
| --- | --- | --- |
| COMPETENCIES / competencyProfile | Diez claves y cálculo conservados | Registro editorial/traducciones/rúbricas versionadas |
| learning_evidence_history | Historial paginado con filtros de sujeto/contexto | Adaptadores adicionales y procedencia de Detroid |
| learning_job_profiles | Última versión del puesto seleccionado | Inventario de objetivos/versiones por superficie |
| trainingPerson | Entrada autenticada/flag existente + nueva vista | Migrar consumidores explícitos gradualmente |
| /competencies, /pasaporte | Continúan usando summary/evidence sin cambio de firma | Adoptar campos canónicos de procedencia/estado en interfaz |
| Detroid attempts / debrief | No emiten competencias por una decisión | Adaptador provisional y revisión humana B2 |

## Validación ejecutada

Node v24.19.0, fuentes reales recuperadas por conector GitHub. `node --experimental-strip-types tests/detroid-training-reader.test.mjs`: **12/12 PASS**. `node --experimental-strip-types tests/detroid-competency-view.test.mjs`: **9/9 PASS**. Total focal de ambos archivos: **21/21**, no suite global.

El nuevo test ejecuta el lector de producción con transporte de consultas en memoria, no una copia del algoritmo. Cubre contratos/paridad, versiones, contexto personal/corporativo, sujeto ajeno, retirada de membresía, organización inactiva, fallos de proveedor, 501 filas, fallo de segunda página, duplicados y fechas futuras. No simula de forma certificable las políticas SQL.

Typecheck/build completos, navegador y sesiones/RLS remotos: **NO RUN**. No hay checkout completo ni TypeScript instalado en este entorno; Git/curl por shell fallan al conectar al proxy. La documentación de Supabase se consultó mediante search_docs; changelog por curl inaccesible. No se añadieron APIs nuevas del SDK.

## Avance y siguiente bloque

**Detroid base D1–D14: 20% estimado según checkpoint concurrente 3467546; alcance ampliado: N/D.** Durante este bloque la rama recibió sala de análisis y comparación temporal de ramas; se preserva íntegro ese código y su documentación. El 16% usado al iniciar este trabajo queda como corte anterior. Este lector de servidor no añade puntos estimados ni atribuye implementación completa de un epic. B1 tiene lector canónico e integración del servidor con evidencia focal, pero aún no completa registro/adaptadores/consumidores y revisión transversal. Ninguno de los cinco epics incrementales se declara completo. Aprobaciones de QA, contenido y formación del propietario vigentes; no se presentan como pruebas técnicas ejecutadas.

Siguiente: adaptar procedencia/rúbrica e identidad de evidencia Detroid, después consumo canónico en Academia/pasaporte y ciclo B2 con revisión. Completar reconciliación de main y validación de permisos reales antes de una release. Sin cambios en producción, SQL remoto, flags, Stripe o APK durante este bloque.
