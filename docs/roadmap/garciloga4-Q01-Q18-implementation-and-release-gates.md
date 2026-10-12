# Garciloga · 18 decisiones aprobadas Q01–Q18 — entregables y puertas
Fecha de registro: 2026-10-12. **Todo en borrador; no merge a main, no producción, no compra, no cargo, no post público.**

Esta rama nace **de PR #60**. Se reutilizan motores Faro/Cross-course/WFM y la validación de eventos RLS en PGlite. No se copia billing de PR #59; el estado de F/T no cambia. Tampoco se suplantan aprobaciones P/O.

## Implementaciones revisables (no aplicación pública)
| Q | Opción exacta | Estado del trabajo en esta rama | Bloqueo antes de liberar |
|---|---|---|---|
| 01 | A individual seis etapas | Motor Faro original en PR #60, pruebas longitudinales | Servidor Auth, UI y persistencia |
| 02 | A solo verificado | `selectVerifiedReleaseModules` deniega activación sin cinco checks y nueva autorización | Integración a pipeline de release |
| 03 | B APK beta después de QA físico y firma | Checklist Android abajo | Prueba Android 15/16, firma segura, distribución y autorización |
| 04 | A seguridad, finalización, evidencia y feedback | Resumen de métricas agregadas con datos sintéticos | Telemetría legítima/consentimiento sin PII y permisos |
| 05 | C individual; equipo después | Modelo Faro de ejecución individual; colaboración fuera | Modelo de consenso/multirol después |
| 06 | B manager con permisos explícitos | `managerMayReadAssigned`: deny-by-default | DB real con grants activos + Auth/RLS |
| 07 | C manager aprueba cada reinicio | Aprobación temporal por corrida, invalida si grant revocado y genera recibo | RPC transaccional + auditoría append-only |
| 08 | B WFM comparativo con costos/backlog/explicación | Reusa `simulateWfmQueue`, comparación seis etapas | UI con hipótesis del modelo; no prometer SLA |
| 09 | A CS/Onboarding/Soporte | Foco en `FOCUS_SPECIALIZATIONS`; contenidos existentes se reutilizan | Completar y revisar lecciones especializadas |
| 10 | A matriz común y anexos por puesto | `RUBRIC_WEIGHTS` 5 dimensiones + 9 criterios diferenciadores | Nueve rúbricas/evidencias aprobadas **individualmente** |
| 11 | B objetivo servidor + escrito/crítico humano | Motor de política sin resultados afirmados de alumno | Integración al calificador seguro; revisiones humanas reales |
| 12 | A indicador privado, no certificado | `certificateIssued=false`; nunca emite badge | Certificados firmados/revocación fuera de alcance |
| 13 | C prioridad ES+EN, PT/FR hasta revisión | `draftAcademicLocaleGate` con flag de revisión humana por curso | Aprobar traducciones con especialista antes de mostrar |
| 14 | C rápido y completo | Contratos de diagnóstico sintético 10 y 25 min; no empleabilidad | Banco de preguntas calibrado; permisos; UX |
| 15 | A plantillas ficticias | 5 paquetes (SaaS/fintech/logística/retail/RR.HH.) | Verificar catálogo, UI y licencias sin datos de cliente |
| 16 | A LinkedIn y Facebook escritos | Copys de muestra abajo, SOLO borradores | Fecha piloto, características reales y publicación autorizada |
| 17 | A ayuda e incidencias internas | Contrato de intake QA privado/no persistente | Persistencia privada, cola de soporte y permisos en servidor |
| 18 | A proyecciones internas, no impuestos personalizados | Función de margen sintético sin IVA/ISR/SAT | Datos contables, gastos reales/privacidad, roles financieros |

## Dependencias y secuencia sin duplicados
**D0 Gobierno y seguridad:** Q02 → Q06 → Q07 → Q05, con simulaciones ya existentes de Q01/Q08. El reinicio requiere que un manager autorizado apruebe cada intento nuevo; no reset a través de privilegios de cliente ni se reutiliza recibo.

**D1 Academia:** Q09 → Q10 → Q11 → Q12/Q13/Q14. Se reutilizan nueve briefs A1–A9 con conformidad editorial del propietario; no son nueve rúbricas certificadas. **Ningún certificado nuevo público**.

**D2 Producto/experiencia:** Q03 Android QA y firma, Q04 métricas sintéticas, Q15 plantilla empresarial y Q17 ayuda privada. Evitar UI comercial de simulaciones hasta que RLS real y permiso individual estén verificados.

**D3 Negocio:** Q16 materiales escritos, Q18 estimación de margen operativo interno. Se mantiene marketing programado **para noviembre, días hábiles**, pero el piloto es privado, no lanzamiento automático. No utilizar proyección como consejo fiscal; no publicar mensajes antes de verificar las funcionalidades.

## Piloto mínimo de demostración
1. Crear escenario Faro ficticio para una sola persona, sin datos reales ni conexiones remotas.
2. Completar seis etapas Onboarding → Soporte → WFM → War Room → KAM → GRC. Persistir versiones de hechos **solo en sandbox**; cada siguiente etapa depende del evento confiable anterior.
3. Comparar dos ejecuciones con diferente elección, sin asumir SLA real. Exponer backlog, contactos y costo como simulaciones, no resultados del cliente.
4. Antes de reiniciar: alumno solicita, manager con grant activo y relación vigente autoriza, RPC en DB da nuevo epoch, conserva recibo histórico sin editar evidencias anteriores.
5. Simular alumno/manager de dos empresas y uno sin permisos. Denegar lectura cruzada de reportes, evidencia privada y mutación directa.
6. Finalizar: objetivos verificados en servidor, escritos y casos críticos revisados por humano; progreso privado sin badge/empleabilidad.
7. Mostrar ES e inglés **solo si tienen revisión individual**; PT/FR no se habilitan por tener traducciones generadas.
8. Reportar métricas agregadas: runs completados / runs iniciados, comprobaciones de seguridad correctas, evidencias revisadas y valoración voluntaria. No usar datos de alumnos reales.

## Checklist APK beta (Q03)
- [ ] Fuente WebView/Android disponible, sin publicarlo en tienda.
- [ ] Probar instalación y navegación real Android 15 y 16: modo oscuro, teclado/edge-to-edge, rotación, sesión y botón Atrás.
- [ ] HTTPS/certificado correcto; no permitir URL de terceros ni bridge JS peligroso; tokens y contraseñas nunca en logs.
- [ ] Comparar roles y flags con web; rutas Coming soon no accesibles.
- [ ] Firmar APK de prueba fuera del repositorio, con llave privada guardada localmente y separada.
- [ ] Confirmar actualización, downgrade/rollback e instrucciones de distribución privada.
- [ ] Nueva autorización del propietario antes de difundir.

## Borradores de publicaciones (Q16) — NO PUBLICAR
**LinkedIn, teaser para noviembre (fecha por confirmar)**
> En Garciloga estamos preparando una forma distinta de entrenar decisiones profesionales: casos que se conectan, consecuencias que evolucionan y evidencias revisables. Estamos validando la experiencia con escenarios ficticios y seguridad por rol, antes de abrir nuevos módulos. Compartiremos avances comprobados cuando concluya el piloto privado.

**Facebook, teaser para noviembre (fecha por confirmar)**
> ¿Qué pasa cuando una decisión de Onboarding afecta a Soporte y después cambia el trabajo de todo un equipo? Esa es una de las experiencias que estamos preparando para Garciloga. Por ahora estamos probando los escenarios y revisando cada contenido. ¡Pronto compartiremos lo que quede validado!

No afirmar que funciones no liberadas ya están disponibles. Sin envío, publicación ni programación automática de ambos textos.

## Pendiente de validación externa/humana
- **Supabase local** Auth/RLS real, grants activos por persona/equipo y RPC de reinicio transaccional; no hay dev branches en Supabase cloud y no se creó servicio de pago.
- **9 dictámenes individuales**, rúbricas por puesto y lectura nativa ES/EN/PT/FR (se prioriza ES/EN).
- **Progreso real y retorno del server**, ingreso de objetivos legítimos y revisión humana escrita/crítica.
- **Android físico + firma segura** y accesibilidad.
- **Integración de PR #62 con #60, #56, #51, #58** en una nueva SHA, pruebas build/security/Chromium/Firefox/WebKit, rollback, revisión de dependencias.
- **Lanzamiento**: solo un owner-approved merge/deploy después de las pruebas; sin Stripe Live, impuestos reales, migraciones de producción, anuncios externos, correos o nuevos gastos.

## Pruebas locales que corre CI
`tests/garciloga4-manager-reset-policy.test.mjs`
`tests/garciloga4-draft-academic-policy.test.mjs`
`tests/garciloga4-draft-operations.test.mjs`
y pruebas previas de seis etapas, WFM y PostgreSQL desechable de PR #60.

**La aprobación de Q01–Q18 no certifica módulos ni da permiso para publicarlos.**
