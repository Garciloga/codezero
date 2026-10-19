# GRC avanzado · Matriz de verificación y criterios de aceptación
Fecha: 2026-10-12. Solo borrador. Evidencia requerida antes de declarar 100%.

| ID | Frente | Caso verificable | Aprobación | Evidencia |
|---|---|---|---|---|
| GRC-01 | Calificación | 15 umbrales y frontera exacta | 80 (1–3), 85 (4–7), 90 (8–15); cinco criterios 0–4, puntuación en múltiplos de 5 | Resultado de npm test |
| GRC-02 | Calificación | NaN, fracciones, 5/4, nivel 0/16 | Denegado | Unit test |
| GRC-03 | Calificación | Revisor = alumno, sin fecha, evidencia duplicada | Denegado | Unit test |
| GRC-04 | Progreso | Usuario envía texto 'terminé' | No aprueba | E2E |
| GRC-05 | Progreso | Reenvío simultáneo de decisión | Sin doble progreso | Test transaccional |
| GRC-06 | Seguridad | Token alumno intenta leer rúbrica privada | 403 / sin filtración | E2E |
| GRC-07 | Tenancy | Tenant A lee entrega tenant B | 403 / cero filas | Test RLS |
| GRC-08 | Tenancy | Manager A asigna curso a learner B | Denegado | Test RLS |
| GRC-09 | Tenancy | Reviewer ajeno o revocado revisa | Denegado | Test SQL |
| GRC-10 | Tenancy | Revisor se califica a sí mismo | Trigger rechaza | Test SQL |
| GRC-11 | Academia | Revisión de todas las unidades, cálculos, fuentes | Acta firmada | Matriz editorial |
| GRC-12 | Fuentes | ISO 27701:2025, NIST SP 1308, CSF 2.0 | URL oficial + fecha + alcance | Inventario |
| GRC-13 | Idiomas | ES/EN/PT/FR por lección y examen | Revisión humana | Checklist localización |
| GRC-14 | Móvil | Android, tamaños estrechos, teclado, lectores | Sin bloqueos P0/P1 | Reporte QA |
| GRC-15 | Despliegue | Rollback y flags OFF hasta aprobación | Ensayo en sandbox | Registro CI |
| GRC-16 | Gobierno | Owner aprueba merge, deploy, activación | Tres decisiones explícitas | Acta |

## Decisión D01 — 12/oct/2026 · solo borrador
El propietario seleccionó A: umbrales alcanzables con puntuaciones 0–4 en cinco criterios. Se mantienen bloqueo por error crítico, evidencia distinta y revisión humana independiente. No cambiar avance real, matrícula ni emisión de constancias. La nueva verificación de la política debe pasar CI y QA aislada.

## Evidencia real al 12/oct/2026
- **Guardado en GitHub:** currículo revisado, política prototipo endurecida, pruebas unitarias adicionales y migración aislada deny-by-default.
- **NO verificado:** ejecución de pruebas unitarias y CI, aplicación de migración en sandbox, integración de API, aislamiento cross-tenant, traducciones, revisión académica, revisión de derechos, QA Android y aprobación humana.
- **Bloqueo de salida:** cualquiera de GRC-04 a GRC-16 sin evidencia, o defectos críticos abiertos.
- **No afirmar 100%:** el porcentaje requiere pruebas ejecutadas y actas, no cantidad de código escrito.

## Siguiente bloque técnico
1. Probar la migración contra dos tenants sintéticos y usuarios con distintos roles.
2. Crear rutas servidor autenticadas, sin exponer soluciones ni aceptar notas calculadas en cliente.
3. Aplicar política de revisión solo desde servicio autorizado y guardar progreso con transacción idempotente.
4. Conectar evaluaciones y asignaciones a UI detrás de flag OFF.
5. Ejecutar pruebas CI, QA móvil, revisión académica y traducciones antes de pedir autorización.

## GRC-12 · Comprobación de referencias oficiales (12/oct/2026)

Referencias verificadas solo en metadatos y alcances públicos; no se presupone acceso o licencia al texto completo de las normas ISO:

- **ISO 19011:2026**: edición 4 publicada en mayo de 2026; describe directrices para auditorías de sistemas de gestión, programación de auditorías y competencia de auditores. Fuente oficial: https://www.iso.org/es/norma/19011.
- **ISO/IEC 27701:2025**: edición 2 publicada en octubre de 2025; requisitos y guía para sistemas de gestión de información de privacidad (PIMS), para responsables y encargados de datos personales. Fuente oficial: https://www.iso.org/es/norma/27701. No presentar como certificación de alumnos ni equivalencia con derecho local.
- **NIST SP 1308 Final**: publicado 23 de marzo de 2026; guía rápida del CSF 2.0 para coordinar riesgo cibernético, riesgo empresarial y planificación de personal. Fuente oficial: https://csrc.nist.gov/pubs/sp/1308/final. **No** es una norma de auditoría ISO, guía legal mexicana ni certificación.

**Evidencia cerrada parcialmente:** existencia, ediciones, fechas y descripción pública de las tres fuentes oficiales. **Pendientes GRC-11/GRC-12:** cotejo pedagógico unidad por unidad, cálculos y casos, trazabilidad de cada afirmación frente a texto accesible y licencias, revisión de citas, antiplagio, dictamen humano de expertos y revisión de traducciones ES/EN/PT/FR. No elevar grado a «100 %» ni publicar.
