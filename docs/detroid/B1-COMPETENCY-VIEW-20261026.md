# B1 · lector canónico de competencias · 26 octubre 2026

Continuación autorizada por Isaac: desarrollo, QA, formación y contenido aprobados. La aprobación administrativa no se presenta como ejecución de pruebas técnicas.

Base inspeccionada: rama detroid, f367b7f037f8a37cb63c9b2cc553a1830c21c9a6, PR #262. Reutiliza las diez claves COMPETENCIES y competencyProfile; no crea otra rúbrica ni modifica learning_evidence_history. Primer componente de B1, no B1 completo. La reconciliación integral B0 con main sigue pendiente.

Nuevo módulo lib/detroid/competency-view.ts: contrato versionado, contexto individual/organización, filtro estricto de sujeto/contexto, deduplicación por ID y rechazo de colisiones, fecha de lectura explícita, niveles desconocidos como null, fuentes y última revisión humana. Conserva puntuación histórica y diversidad por independent_key. No incorpora preferencias de carrera como competencias. No adapta todavía eventos de Detroid a evidencia académica.

Límite de seguridad: función pura sobre un snapshot autorizado. No es endpoint ni RLS; el futuro caller debe resolver sesión, membresía y permisos vivos por petición. No usar para filtrar una respuesta después de exponerla. sourceRefs solo contiene IDs del contexto seleccionado, nunca narrativas. Ninguna escritura en base, flag, migración o despliegue.

Validación real: Node v24.19.0; node --experimental-strip-types tests/detroid-competency-view.test.mjs: 9/9 PASS. Comprueba paridad con cálculo existente, diez claves, contexto cruzado, ausencia de evidencia, pendientes, duplicados/colisiones, fechas futuras, errores críticos, inmutabilidad y versión de perfil. Dependencias exactas recuperadas del SHA base. No ejecutados typecheck, build completo, navegador, login remoto o SQL. El entorno no tiene checkout completo ni TypeScript instalado; Git por shell falla al conectar al proxy. Recuperación de fuentes por conector GitHub.

Avance Detroid: 16% estimado histórico conservado. Nuevo trabajo incremental verificable: un lector y nueve pruebas; no hay denominador acordado que justifique aumentar el porcentaje global. Ningún epic nuevo completo. QA y contenido aceptados por el propietario; disponibilidad técnica no verificada por esa aceptación.

Siguiente: completar inventario/reconciliación B0, adaptar evidencia existente con procedencia y permisos, conectar lector a servidor existente, comparar contextos y versiones en Academia/pasaporte/Detroid. Después continuar B2–B7 del roadmap sin duplicar migraciones o superficies existentes.
