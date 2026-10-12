# Evaluación de liberabilidad — contenidos Garciloga 4.0 (12/oct/2026)

**Estado actual:** CANDIDATO DE CÓDIGO INERTE EN DRAFT, no aptitud productiva demostrada. No reetiquetar una prueba unitaria verde como QA real con clientes. PR #63 abierta como Draft, encadenada a #62→#60; no merge a `main`.

## Novedades académicas desarrolladas
- **Siete rutas de laboratorio Faro × cinco etapas = 35 prácticas específicas**: Escalación a ingeniería, implementación de alto riesgo, integración de datos sin programar, brechas de producto, adopción/cambio, ROI/renovación y servicio multipaís.
- Cada etapa define escenario, reto profesional, **3 decisiones (105 alternativas en total)**, mínimo 3 evidencias concretas, error crítico, pregunta del revisor, 320 caracteres mínimos de justificación propuesta, contraste de hechos/hipótesis, alternativas y próxima acción; **no hay clave automática ni certificados**.
- **7 desafíos integradores × 3 estrategias = 21 alternativas adicionales defendibles**, con costo/riesgo/beneficio, cálculos y preguntas de revisión. La respuesta se compara por compensaciones verificables, no por adivinar una opción obvia.
- [Fuente de 35 etapas y 7 desafíos](../../academy/faro-seven-intensive-programs.DRAFT.json) validada mediante pruebas de estructura. No incorpora automáticamente 35 lecciones al catálogo de alumnos existente.
- **9 casos finales** A01–A09: se añadieron [sondas de calibración](../../academy/garciloga4-A01-A09-calibration-probes.DRAFT.json) sobre errores adversariales, cálculos, evidencia y supuestos. Se conservan [9 propuestas de rúbrica](../../academy/garciloga4-A01-A09-individual-review.DRAFT.json), **0/9 dictámenes humanos finales**.
- [Política de cierre de etapa](../../../lib/garciloga4-intensive-draft-policy.ts) exige evidencia corroborada por servidor y revisión humana independiente para completar privadamente; por diseño NO otorga certificados ni desbloquea progreso. En producción debe recibir resultados desde API autenticada y DB/RLS, no desde el navegador.

## Candidatos exactos para INCLUIR EN EL CÓDIGO del próximo paquete, con flag OFF y tras CI integrada

| Capacidad | Qué puede entrar sin exposición a alumnos | Prueba / restricción |
| --- | --- | --- |
| Contenidos de siete laboratorios | JSON de 35 etapas y 7 desafíos de razonamiento | Datos enteramente ficticios; no activar matrículas, progresión o botones de certificación |
| Motor de evaluación avanzada | Función pura de gate de evidencia + revisión independiente | No conectar a calificaciones o permisos sin verificar Auth/RLS |
| Vista demo Faro owner-only | `/internal/faro-lab-preview`, no indexable, **`GARCILOGA_FARO_INTERNAL_PREVIEW` OFF** | Requiere QA de acceso realmente autenticado, no basta con regex del archivo |
| Soportes académicos A01–A09 | Materiales de calibración y rúbricas en Draft | Solo para revisores; **0/9 aprobadas**, no habilitar en oferta pública |
| Herramientas sintéticas P/R previas | Desk/KB, CRM/KAM, matriz riesgo, roleplay, Git simulado, postmortems y retos de equipo de PR #63 | Políticas offline, sin operaciones reales; reusar lo que ya existe en `main` |

**Interpretación de «listo»:** estos componentes son **candidatos a integración protegida**, NO funcionalidades comerciales comprobadas. El salto a estado «listo para desplegar» exige los gates de abajo, nueva SHA integrada, y autorización posterior.

## Bloqueado para publicación o ejecución real
1. **Cursos completos en la UI del alumno:** las 35 etapas aún no están conectadas a matrícula, progreso persistente, niveles, tableros y reintentos; no hay QA de 4 idiomas.
2. **Nueve capstones y certificados:** sin 9 dictámenes firmados por revisor; exportaciones y Open Badges públicos siguen apagados.
3. **Gemelo empresarial multiusuario / WFM real / managers:** faltan endpoints, escritura transaccional, Auth real y Supabase aislado con pruebas cross-tenant, membresía, grants revocados, auditoría y restore.
4. **Stripe / planes / seats:** PR #59 independiente; falta Stripe Test conectado y aislamiento DB; nunca Stripe Live, sin nueva tarifa anual.
5. **Android APK / iOS PWA:** Android físico, firma segura y revisión de permisos; iOS solo especificación, no app publicada.
6. **Retos por equipos, peer review, portafolios, soporte y finanzas operativas:** lógica offline y permisos propuestos; no activar sin RLS, auditoría, revisión humana, privacidad y tests de reversión.
7. **Marketing de noviembre:** únicamente materiales escritos en borrador y días hábiles; nada publicado ni programado externamente.

## Calidad técnica y gates verificados
- [GitHub Actions #38221862865](https://github.com/Garciloga/codezero/actions/runs/38221862865): **45 pruebas aisladas SUCCESS / 0 fallos**, TypeScript correcto sobre commit `b36bee0d2f8c01ac95bb6dfe8c65f4930df8b301`; seguridad GitGuardian requiere lectura del HEAD vigente si hay cambios posteriores.
- La rama integra posteriormente un **job adicional de suite completa y build Next**. Consultar el **último SHA** y no heredar el resultado anterior. No hay QA de browsers finales sobre una rama integrada.
- [PR #61](https://github.com/Garciloga/codezero/pull/61) es manifiesto documental; PR #51/#55/#58/#56 son otras ramas que pueden entrar al paquete solo al resolver conflictos y pasar tests de su SHA combinada.

## Criterios de salida de un release futuro
1. Definir **alcance activado vs fuente oculta**: Q02 A manda excluir lo no verificado.
2. Crear rama integradora exclusiva desde `main`, deduplicar solapamientos y verificar que no incorpora Stripe Live ni migración productiva de otra PR.
3. Pasar `npm test`, TypeScript, Next build, Security/GitGuardian, Chromium/Firefox/WebKit, accesibilidad e inspección de flags sobre la SHA final.
4. Completar evaluación académica con revisor humano independiente, idiomas ES/EN primero (PT/FR solo tras aprobación) y QA real de propietario/alumno/manager/empresa.
5. Si se busca publicar persistencia/roles/pagos, ejecutar aparte Auth/RLS/RPC en **Supabase aislado** y Stripe **Test**.
6. Obtener **autorización expresa posterior** para fusionar y desplegar y plan de reversión probado.

**No se ha desplegado nada, ni cambiado cuotas/precios, ni usado proveedores nuevos.**
