# Zona de abordaje · próximo despliegue de Garciloga

**Apertura:** 13 de octubre de 2026  
**Estado inicial:** DRAFT · SOLO CONTROL / INVENTARIO. **CERO funcionalidades transferidas a esta rama al abrirla.**  
**Rama de salida:** `release/zona-de-abordaje-20261013` → `main`.  
**Regla de oro:** para el próximo despliegue SOLO esta PR puede proponerse como lote final, y SOLO después de consolidación efectiva, QA de su SHA exacta y autorización expresa del propietario. Crear o aprobar esta PR documental no autoriza merge ni despliegue.

## Contrato operativo

1. Revisar todos los PR y ramas relacionados con el siguiente despliegue, incluyendo PR abiertos, PR ya fusionados **solo en ramas intermedias**, cambios con PR anteriores y nuevas propuestas posteriores. No excluir trabajo por pertenecer a otro PR.
2. Mantener cada PR fuente como evidencia. **No basta enlazarlo ni listar su alcance:** trasladar sus cambios aprobados a la rama Zona de abordaje (mediante integración controlada/cherry-pick o resolución manual), detectar contenido ya incorporado y conflictos, y comparar el diff real contra `main`.
3. Cada incorporación tendrá: fuente PR/commit, módulo, archivos/cambio real, estado de integración, pruebas de SHA exacta, riesgos, flags y decisiones. No sumar dos veces la misma funcionalidad.
4. Un cambio puede estar **Detectado → En revisión → Validado para integración → Integrado en Zona → QA integrado aprobado → Listo para propuesta de despliegue → Desplegado y verificado**. Ninguna etiqueta de «listo» heredada de su PR fuente salta pasos.
5. Los cambios de alto riesgo se mantienen fuera del lote hasta superar sus controles. No activar Stripe Live, SQL remoto/productivo, emails reales, usuarios reales ni banderas públicas mientras solo hay un borrador.
6. Antes de presentar «abordaje listo» verificar compilación, tests, Security, RLS/roles con dos tenants, Auth, academia, soporte, Stripe Test si corresponde, navegadores/Android, traducciones, pruebas E2E requeridas, plan de reversión, diff contra `main` y estado de Vercel. Evidencias de otro HEAD no valen para la SHA del lote.
7. Reportar **dos números separados**: alcance planificado y alcance realmente integrado/validado. Cambios solo documentados no cuentan como integrados.
8. Solo con validaciones y aprobación expresa del propietario se prepara el merge a `main` y un único despliegue coordinado. No cerrar, fusionar ni modificar PR fuente por el solo hecho de inventariarlo.
9. Al cerrar y verificar el despliegue, conservar la PR y el acta de esa salida; abrir una Zona de abordaje nueva para el siguiente lote. Así nunca se reutiliza incorrectamente un PR ya fusionado.

## Inventario de origen detectado al abrir la zona

**TODOS los elementos siguientes están PENDIENTES DE REVISIÓN Y COMPROBACIÓN DE PRESENCIA REAL EN ESTA RAMA.** Este inventario no acredita integración de código ni que sean aptos para producir.

| Fuentes | Situación observada | Qué verificar |
| --- | --- | --- |
| #49, #51, #55, #56, #58 | PR abiertos Draft hacia `main` | Código base / UI / accesibilidad / académico; deduplicar con #64 y #67 |
| #59, #60, #62, #63 | Draft abiertos; algunos PR apilados sobre otros PR/ramas | Desarrollo Garciloga 4.0 y dependencias, sin publicar contenido inerte |
| #61 | PR abierto solo documental del próximo paquete | Reutilizar inventario, **no** contarlo como código integrado |
| #64, #65, #66 | PR abiertos Draft de integración anterior/GRC/comercial | Contrastar cambios ya contenidos en #67 |
| #67 | PR abierto Draft B0 integrado parcial | **No** asumir que los frentes nuevos listados en su cuerpo están integrados: comprobar archivos y SHA |
| #68, #69, #70, #71, #73, #75 | PR abiertos Draft hacia rama intermedia `integration/garciloga-unificado-20261013` | Código y QA individual vs integración real en la Zona |
| #52, #72, #74 | PR cerrados y fusionados solo a ramas NO `main` | Recuperar cambios si faltan; nunca confundir merge intermedio con despliegue final |

Inventario inicial: **20 PR abiertos y 3 PR cerrados fusionados en ramas intermedias relacionados**, sin certificación individual de inclusión. Revisar también commits sin PR, dependencias, branches, y PR futuros durante la fase de revisión.

## Lista de verificación de cierre (inicialmente abierta)

- [ ] Inventario global revisado frente a `main`, ramas apiladas y cambios duplicados.
- [ ] Alcance aprobado y exclusiones justificadas por el propietario.
- [ ] Código del alcance aprobado integrado de verdad en esta rama, con registro de SHA y diff.
- [ ] Revisión de conflictos y no-regresiones terminada.
- [ ] CI, tests, build, seguridad y verificaciones externas aptas para esta SHA.
- [ ] E2E/roles/tenants/pagos-test/correos-test/Android/idiomas según alcance, con evidencia identificable.
- [ ] Banderas, secretos, migraciones, impactos a clientes y rollback verificados.
- [ ] Aprobación explícita de release/merge/producción registrada.
- [ ] Un único despliegue coordinado ejecutado y verificado.

**Nota:** este primer commit crea la fuente de verdad del abordaje, sin «subir» funcionalidades automáticamente. La incorporación de código empezará tras revisar su procedencia, evitando arrastrar trabajo no validado.


---

## Corte de migración efectiva · 13/oct/2026

**Esta sección prevalece sobre la fotografía de apertura**: ahora SÍ hay archivos de funcionalidades realmente incorporados a la rama, pero todavía no están certificados ni autorizados para producción.

### Baseline de producción / main que NO debe volver a migrarse
- PR #57 está **merged** en `main`, commit `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`. Incluye el paquete protegido de bajo riesgo de #51 y el diseño táctil / fuente Android de #55. #51 y #55 siguen Draft como fuentes históricas; no tratarlos como ausentes en `main`.
- Para esa SHA, la comprobación Vercel `codezero` reportó SUCCESS, pero `codezero-practice-engine` reportó FAILURE por límite de compilaciones. No confundir merge con entrega confirmada en todos los proyectos/alias; verificar entorno y dominio reales separadamente.
- PR #52 ya quedó incluido en la rama de #51 antes del merge de #57. No volver a incorporarlo.

### Transferencias de código realizadas (no solo documentación)

| Transferencia | Fuente | Commit en Zona | Alcance |
| --- | --- | --- | --- |
| Inicio por rol / nuevo menú y dashboard | PR #58, origen `665fc6ad0bfd0612b66e03f59a68d4e2522b058a` | `a207a15e1f2c0a2eac76efcd95c352a8a204aaa7` | 20 archivos de la aplicación, estilos, locales EN/PT/FR, rutas y test de home |
| Protección de activación | PR #64 | `6c296df663f297b87f699e592100995cb3a7588b` | Sobre `app/inicio/page.tsx`: requiere `GARCILOGA_ROLE_HOME=1`, o devuelve al dashboard actual |
| Motores académicos inertes y QA seguro | Lista blanca K01-K16 de PR #64 | `70d3078653392c1e3422ef363755b12adf5bdd7a` | 21 archivos adicionales seleccionados: simulación Faro, conexión de cursos, WFM, laboratorio sintético, políticas de gobernanza/feedback/rúbrica en Draft, decisiones de 9 rúbricas, y comprobador QA de dos tenants de solo lectura; con tests seleccionados |

**Comparación verificada con `main` en commit `70d3078653392c1e3422ef363755b12adf5bdd7a`: 42 archivos distintos, 4 commits por delante y 0 por detrás.** Incluye manifiesto, 20 archivos del origen #58 y 21 del origen #64. Esta comparación es prueba de presencia en Git, no prueba de compatibilidad o de funcionamiento end-to-end.

**Desglose de whitelist:** K01–K11: motores/fixtures y políticas sintetizadas transferidos como código protegido (K04 fixture-isolation test diferido por su dependencia de K14); K12: solo política académica de borrador y prueba propia (debrief UI/rutas NO transferidos), NO considerar completado; K13: Inicio por rol transferido y protegido OFF; K14: NO migrado, preview privada y test requieren integración específica; K15: documentos de rúbricas migrados sin certificación automática de pruebas documentales dependientes; K16: comprobador QA read-only y su test migrados. Las 9 calibraciones siguen pendientes.

### Estado técnico de corte
- `INTEGRADO_EN_GIT = verdadero` para los archivos anteriores.
- `QA_DE_SHA_FINAL = pendiente`; la ejecución CI/Security de `70d307...` estaba iniciándose al consultar (PENDING). Los resultados de #58/#64 en otras SHA NO certifican esta integración.
- `DEPLOYABLE_PUBLICO = falso`; `MERGE_MAIN_AUTORIZADO = falso`; `PRODUCCION_AUTORIZADA = falso`.
- El check Vercel de la Zona reporta límite gratuito `build-rate-limit`, **no** evidencia de build válida de la Zona; evitar reintentos que consuman cuota.
- No se han hecho merges de Zona a `main`, cambios de variables, bases remotas, envíos, Stripe Live, APK firmado ni activación de módulos.

### Próximos paquetes de revisión, NO despliegues automáticos

1. **Candidato D1 — Zona actual / cambios protegidos:** Inicio por rol apagado + simulaciones/QA inertes + documentación de rúbricas, una sola revisión de CI/seguridad, idiomas, vistas por rol, rollback y flags. Se publica solo mediante autorización posterior.
2. **Candidato D2 — operaciones esenciales / clientes:** PR #68/#69/#70/#73/#74/#75 con Auth, RLS multiempresa, base QA, persistencia, empresas, asignaciones y soporte. Aunque hay desarrollo y QA por ramas, falta SHA conjunta y E2E con roles reales. Integrar aquí tras resolver dependencias, o posponer la salida sin alterar el lote D1.
3. **Candidato D3 — monetización, mensajería y nueva academia pública:** PR #59/#71/#72 y debrief/contenido #56/#60/#62/#63/#65/#66/#67, con Stripe Test, correo QA, fiscal, rúbricas y Android físico. No activar ni anunciar sin pruebas y autorizaciones correspondientes.

Estos candidatos son **orden sugerido de habilitación y revisión**; el propietario mantiene su decisión de hacer una única publicación coordinada. Si decide esperar a todas las validaciones, D1–D3 formarán **un solo despliegue final**, no tres merges independientes. Se podrán abrir Zonas nuevas únicamente después de una salida completada.

### Gates aún abiertos para D1
- [ ] CI unitarias / typecheck / build / Security / browser en HEAD exacto de Zona.
- [ ] Revisar nueva navegación de login y menú con roles, flag OFF y ON en preview seguro.
- [ ] Revisar QA de locales ES/EN/PT/FR y accesibilidad / Android aplicable.
- [ ] Confirmar que no hay funcionalidades públicas o datos sintéticos habilitados accidentalmente.
- [ ] Verificar despliegue único, target Vercel, rollback y autorización humana de publicación.

**No confundir esta incorporación de código al PR con estar listo para operar con clientes.**
