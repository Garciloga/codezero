# Corte de preparación del siguiente despliegue — 12 octubre 2026

**Estado global: Draft, SIN AUTORIZACIÓN DE MERGE O PRODUCCIÓN.** La etiqueta «candidato» se refiere exclusivamente a código interno, inerte y desactivado. No implica permiso de activar flags.

## Clasificación verificada
| ID | Artefacto | Resultado |
|---|---|---|
| P01/P02/P03/P06/P07/P09/P11 | Datos y simulaciones puras, 3 postmortems y guiones | CANDIDATO TÉCNICO INERTE: puede acompañar un paquete si revisión integrada, TypeScript y escaneo final pasan; sin rutas públicas ni uso de datos reales |
| R01 | Siete escenarios editoriales de nivel introductorio/progresivo | CONTENIDO EN BORRADOR, NO CURSOS PUBLICABLES |
| P04/P05/R04/O07 | Políticas puras de portafolio, moderación y retos | CANDIDATO TÉCNICO INERTE; habilitación funcional BLOQUEADA hasta Auth/RLS y pruebas multiempresa |
| A01–A09 | Nueve expedientes individuales de revisión | PREPARADOS PARA REVISIÓN HUMANA, 0/9 certificados |
| Vista Faro owner-only | Ruta interna con bandera OFF por defecto | CANDIDATO A QA DE RELEASE, NO ACTIVABLE sin validar autenticación en sandbox |
| P08/P10/O01/O02/O06/O08/O09/O12 | Historial, mentorías, recuperación, reset, tickets, pagos y QA física | BLOQUEADO PARA ACTIVACIÓN; dependencia de integraciones/validación externa |
| D01/D02/D03/R02/R03/R05/R06/R07/R08/R09/R10 | Precios, piloto, normas, currículo, 1:1, CV, PWA, hojas, plantillas, matching | BORRADOR/PLANIFICACIÓN; R10 fuera del lanzamiento |

## Evidencia de pruebas
SHA anterior a esta ampliación documental: `c38b8a93dc71a364b04a749796d1a57430f76471` — [37/37 pruebas y typecheck](https://github.com/Garciloga/codezero/actions/runs/38219615531), GitGuardian éxito. La presente revisión editorial requiere revalidar SHA más reciente. Ningún test unitario equivale a E2E, aprobación legal ni RLS real.

## Puertas sin dispensar
1. Integrar PR #63 sobre PR #62→#60 con otras PR sin duplicación ni colisiones.
2. Ejecutar suite completa y Security en SHA integrada.
3. Autenticación y RLS en Supabase aislado; roles owner/manager/revisor/finanzas/soporte y alumnos de dos organizaciones.
4. Rúbricas individuales con aprobación humana; traducción y revisión legal para normas y contratos.
5. Tres navegadores, accesibilidad, Android físico y PWA iOS cuando aplique.
6. Stripe Test para seats, cancelaciones y márgenes; nunca Stripe Live.
7. Revisión de rollback y autorización nueva antes de fusionar o desplegar.

**No se declara ninguna de las 45 funcionalidades «lista para despliegue público».** Solo componentes offline internos pueden prepararse como parte de un lote futuro con flags OFF.
