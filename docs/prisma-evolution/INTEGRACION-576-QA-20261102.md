# Prisma Evolution 2.0 — Integración aislada de 576 capítulos

**Fecha:** 2 de noviembre de 2026  
**Destino de revisión:** rama del PR #432, nunca main  
**Rama:** `integration/prisma-evolution-576-qa-20261102`  
**Estado:** DRAFT / OFF, sin acceso público ni despliegue.

## Inventario de origen

| Origen | Roles | Capítulos adicionales | Archivos |
| --- | ---: | ---: | ---: |
| PR #432 | 16 | 96 estructuras base | 3 |
| PR #434 — Clientes y operaciones | 5 | 150 | 12 |
| PR #433 — Comercial y liderazgo | 5 | 150 | 10 |
| PR #435 — Tecnología y proyectos | 6 | 180 | 15 |
| **Total en candidato** | **16** | **576 estructuras** | **37 archivos incorporados de F1/F2/F3, más la base** |

Los 37 archivos de F1/F2/F3 se integraron por sus objetos Git, sin sobrescribir ningún
archivo preexistente. Se mantienen los PR originales abiertos para trazabilidad.
La primera integración no modifica el motor Detroid, los permisos existentes ni
los registros de los usuarios.

## Componentes nuevos de integración

1. `lib/prisma-evolution/position-content/registry.ts`: selección estricta de
   16 trayectorias completas, 36 capítulos por puesto, 12 meses y validación
   de orden, unicidad, pertenencia y estado DRAFT. `positionEditorManifest`
   incluye títulos futuros y es SOLO para procesos editoriales autorizados.
2. `lib/prisma-evolution/position-content/chronology.ts`: revisión retrospectiva
   de 12 meses derivada de `ReplayedChapter` previamente autorizado por el
   servidor. Expone únicamente capítulos completos, las elecciones realmente
   visitadas y las conexiones causales observadas. No acepta datos de decisión
   arbitrarios desde clientes ni confunde escenarios con evidencia laboral.
3. `app/components/prisma-evolution/position-chronology.tsx` y su CSS:
   componente accesible y adaptable a móvil para consultar meses terminados,
   decisiones, recuperaciones y conexiones. No se ha montado en ninguna ruta
   pública y no recibe datos de un endpoint todavía.
4. `tests/prisma-position-integration.test.mjs`: inventario, protección
   contra spoilers y recorridos longitudinales sobre copias aprobadas SOLO
   dentro de los tests.

## Bloqueos de habilitación — requisitos obligatorios

- [ ] Ejecutar e inspeccionar CI/TypeScript y las nuevas pruebas; no atribuir PASS
      hasta disponer de una ejecución verificable sobre esta SHA.
- [ ] Corregir fallos de la suite global; los PR #433/#435 notificaron fallos
      preexistentes, pero requieren triaje independiente en la rama integrada.
- [ ] Revisión profesional de los 576 capítulos y adaptación de idiomas.
- [ ] Diseñar persistencia versionada de `positionKey` vinculada a propietario,
      tenant y permisos reales; RLS multiempresa, idempotencia, historial
      y migración de intentos previos.
- [ ] Adaptar el servicio de temporada para seleccionar un arco **validado por
      el servidor** en lugar del `PRISMA_ARC` fijo; nunca confiar en un
      `positionKey` enviado por cliente sin entitlement y autorización.
- [ ] Crear endpoint privado para `positionChronology` con propietario
      autenticado, limitación de peticiones y separación explícita entre
      datos individuales y analítica empresarial agregada.
- [ ] Montar el componente en el recorrido del participante una vez que ese
      endpoint sea seguro; reutilizar el `CausalGraphView` existente para
      mapa panorámico, con paginación y protección de spoilers.
- [ ] QA/E2E de los 16 puestos (desktop/Android/móvil), recuperación,
      métricas, accesibilidad, rendimiento y privacidad.
- [ ] Certificación por Nara QA cuando su laboratorio esté disponible, sin
      sustituir el master E2E independiente.
- [ ] Prueba en preview/QA, aprobación y posterior plan de publicación.
      Mantener producción intacta mientras no se cumplan las puertas.

## Reglas

Los capítulos continuarán en `status: 'draft'`. No promoverlos a
`approved`/`published` por el simple hecho de crear o pasar pruebas unitarias.
El porcentaje de recorrido **no** es un grado de competencia ni una señal
de desempeño, contratación o promoción. Las empresas reciben solamente
métricas bajo autorización y reglas de supresión de celdas pequeñas.

## Orden de entrega recomendado

1. Verificar construcción conjunta, pruebas, tipo y contratos de contenido.
2. Finalizar persistencia/autoridad y recuperación de intentos históricos.
3. Conectar API de lectura privada al historial y montar la UI.
4. Integrar analítica de Team Leader y empresa con RLS y privacidad.
5. Certificar E2E, revisión editorial y QA; decidir publicación después.

**La rama integrada es un candidato técnico para QA, no un producto listo
para despliegue.**
