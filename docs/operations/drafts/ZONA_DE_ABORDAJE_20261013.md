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
