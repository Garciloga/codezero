# Prisma · árboles longitudinales independientes por puesto (candidato OFF)

Fecha: 2026-11-02 · Rama: `feat/position-specific-causal-trees-20261102`.

## Decisión de producto
Cada uno de los 16 `CareerPositionKey` canónicos recibe seis episodios de
simulación **propios** (96 expedientes autorales iniciales), conservando la
narrativa anual general de Prisma (36 capítulos). Estos episodios NO sustituyen
ni alteran la progresión original, competencias canónicas, las 12 temporadas,
las rúbricas o los intentos existentes.

La perspectiva de acceso `employee | team_leader | admin` **no es un puesto**:
el puesto determina los dilemas y KPI ficticios; el permiso de acceso se
determina en el servidor con Auth + pertenencia real + alcance de equipos.
Nunca se debe confiar en el puesto, empresa, nivel o puntuación enviada por el cliente.

## Reglas editoriales

1. Seis etapas: diagnóstico; tensiones; dependencias; consecuencias;
   crisis combinada; integración/recuperación. La exposición de información,
   los intercambios y las restricciones aumentan; hay varias estrategias
   defendibles, no una opción universalmente «buena».
2. Cada puesto tiene seis problemas distintos, un KPI del caso simulado,
   una presión operativa y tres acciones específicas. Esto cambia contexto,
   ramificación, métrica y deuda causal: no son 16 etiquetas para un solo árbol.
3. Una vía acelerada crea una deuda identificable y un `FutureHook`.
   Dos capítulos después, la deuda **cambia las alternativas disponibles**.
   El usuario puede reconocerla y reparar una consecuencia, o seguir con ella.
   `projectCausalGraph` atribuye conexiones solo a decisiones observadas.
4. Los eventos pasados son inmutables: una decisión posterior puede corregir
   sus **consecuencias**, no reescribir el pasado ni inventar una historia.
5. Dificultad no es castigo automático: la asistencia y la recuperación
   documentadas son oportunidades de aprendizaje. No bloquear todo el curso
   por un error ni forzar una opción ética ficticia como única vía.
6. Un intento completado = 100% del recorrido asignado, **no** 100% de dominio.
   `weightedExposurePercent` muestra exposición a etapas de mayor complejidad,
   no capacidad ni productividad laboral. Ningún KPI de simulación genera
   evidencia de competencia o títulos automáticamente.

## Ejemplo longitudinal — Atención al cliente
- Etapa 1: pedido duplicado. La persona promete cierre sin verificar;
  se registra deuda de esa etapa.
- Etapa 2: otra incidencia exige un nuevo criterio; la deuda anterior persiste
  sin divulgar al usuario problemas que aún no se han presentado.
- Etapa 3: resurge un reclamo. Si la deuda y el hook existen, aparece una
  **opción adicional** para reabrir la primera decisión. Corregirla consume
  capacidad, mejora trazabilidad y resuelve el incidente pendiente.
- Etapas 4–6: otras decisiones crean consecuencias independientes y
  conflictos de capacidad, privacidad, reputación y recursos.
- Contraste: soporte L3 enfrenta colas distribuidas y riesgos de integridad;
  Key Account Management enfrenta contratos multirregionales y patrocinadores;
  Project Manager enfrenta caminos críticos y dependencias. No comparten
  el mismo escenario, objetivo ni indicador.

## Medición
| Público | Qué debe ver | Qué NO debe ver |
| --- | --- | --- |
| Persona | 6 etapas, % completado, exposición a etapas avanzadas, decisiones, recuperaciones, conexiones históricas y pendientes propios | Futuros no descubiertos, rúbrica de otras personas |
| Team leader | Sólo tras autorización y consentimiento apropiado: participación y finalización por puesto en su equipo, evidencia académica *separada* y siguientes actividades | Texto de decisiones de subordinados, estado causal privado, ranking |
| Admin empresarial | Agregados por puesto/unidad, cohortes y evolución temporal, sólo grupos con al menos 5 participantes y control de alcance | Identificadores de casos, decisiones individuales, datos de otras organizaciones |

`personalPositionProgress` se calcula sobre capítulos reconstruidos desde
comandos del servidor. `aggregatePositionProgress` exige un único
`organizationId`, omite grupos 1–4 y nunca devuelve eventos individuales,
pero **no es** un endpoint ni un verificador de permisos: debe conectarse
exclusivamente después de Auth/RLS, autorización por jerarquía, y consentimiento
de visibilidad. No debe mezclar varias organizaciones ni unir segmentos
pequeños indirectamente a través de filtros repetidos.

### QA mínimo de liberación
- [x] El código fuente de los 16 perfiles y seis etapas está en una rama aislada.
- [x] Se añadieron pruebas automáticas de cobertura, compilación, completitud,
      recuperación de consecuencias, replay y privacidad de agregados.
- [ ] Confirmar resultado de CI/TypeScript en el SHA final del PR.
- [ ] Revisión profesional humana de **cada uno de los 96 episodios** y su rúbrica,
      eliminando decisiones irreales, riesgos éticos y sesgos.
- [ ] Adaptar versiones e historial al almacenamiento de intentos en Supabase:
      ligar `positionKey` al perfil autorizado desde servidor, fijar versión
      de contenido, sin invalidar los intentos anteriores.
- [ ] Diseño final de pantalla móvil/PC: mapa por puesto, filtros por etapa,
      historial observado con explicaciones y sin spoilers.
- [ ] Integración con los paneles existentes de líderes/admins y selección
      de cohortes autorizadas; pruebas RLS multiempresa y supresión complementaria.
- [ ] Revisar localización ES/EN/PT/FR (no simular traducciones).
- [ ] E2E con sesión real en QA, pruebas de Android y desempeño con cientos
      de nodos; el laboratorio Nara QA podrá certificar el módulo cuando
      esté operativo, sin hacerlo prerrequisito de las pruebas independientes.
- [ ] Liberación explícita una vez certificado; **sin merge ni deploy** en este PR.

## Alcance intencional de esta PR

Motor autoral + proyecciones puras + pruebas + documentación. Es un
**candidato de integración OFF**; no hay nuevas rutas públicas, migraciones,
permisos, facturación, certificados, promociones ni activaciones de flags.
No se debe presentar como terminado o desplegado.
