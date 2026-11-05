# Garciloga · Plan de Cumplimiento Legal, Privacidad y Confianza
**Fecha de inicio:** 2026-11-05 · **Alcance:** web, desktop, Android, empresas, empleados, Talent, Prisma, Harkat y servicios on demand.
**Estado:** trabajo técnico y editorial; no es dictamen jurídico ni certificación de cumplimiento.
**Regla de entrega:** cambios en rama y PR. No activar cobros ni tratamientos sensibles sin validación operativa y jurídica; E2E generales pueden quedar programadas, pero no se deben ignorar fallos críticos identificados.

## Matriz de 20 controles
| # | Control | Situación inicial | Acción / criterio de aceptación | Prioridad |
| --- | --- | --- | --- | --- |
| 1 | Aviso de privacidad | Existe; incompleto para HCM/Talent | Inventario por módulo, roles, transferencias, finalidades y bases; revisión jurídica | P0 |
| 2 | Términos | Centrados en educación | Reflejar suite real, límites de funcionalidades y condiciones por servicio | P0 |
| 3 | Cancelaciones y reembolsos | Contradicción mensual vs anual | Políticas y checkout coherentes con Stripe y derechos aplicables | P0 |
| 4 | Cookies | Inventario específico pendiente | Clasificación de cookies esenciales, terceros y analíticas | P1 |
| 5 | Consentimiento de cookies | No verificado | Mostrar rechazo/aceptación granular cuando aplique; respetar elección | P1 |
| 6 | Consentimiento en formularios | Registro cuenta con aceptación | Auditar cada alta de empresa, Talent, empleados y marketing; consentimientos separados | P0 |
| 7 | Minimización de datos | Inventario anterior | Revisar campos y propósitos por rol y módulo; datos de salud restringidos | P0 |
| 8 | SDK de terceros | Auditoría integral pendiente | Lista de SDK, datos transferidos, contratos, permisos y países | P1 |
| 9 | Patrones oscuros | Auditoría pendiente | Eliminación de presión engañosa, opt-ins preseleccionados y cancelaciones difíciles | P1 |
| 10 | Cargos ocultos | Checkout parcial | Periodicidad, moneda, impuestos, descuentos, siguiente renovación y cancelación visibles | P0 |
| 11 | Testimonios | Política de no inventar | Registro de autorización y verificación de testimonios | P2 |
| 12 | Promesas comerciales | Reglas editoriales existentes | Repositorio de fuentes de cada afirmación, sin prometer empleo ni certificación | P1 |
| 13 | Texto alternativo | Cobertura parcial | Auditoría de gráficos, imágenes, iconos y visualizaciones de decisiones | P1 |
| 14 | Contraste | Correcciones parciales | Validar contraste light/dark, estados de error y lectura móvil/PC | P1 |
| 15 | Navegación teclado | Sin revisión integral | Foco, orden, overlays, trampas de teclado y lectores de pantalla | P1 |
| 16 | Identidad del proveedor | Datos públicos heterogéneos | Confirmar identidad fiscal/contacto/canales y homologar fuentes | P0 |
| 17 | Personas menores | Declaración no verificable | Decisión de producto, clasificación de edad y consentimiento parental apropiado | P0 |
| 18 | Baja de correos | Preferencias existentes | Validar baja de marketing y distinción de correos transaccionales | P1 |
| 19 | Licencias de recursos | Sin inventario central | Atribución, origen, licencia y uso permitido de cada recurso | P1 |
| 20 | Supresión de datos | Exportación existe; purga parcial | Diseñar solicitud, identidad, bloqueos, anonimización y obligaciones de conservación | P0 |

## Entrega 1 — Este PR (P0, parcialmente)
- [x] Centralizar versión de términos/privacidad/reembolsos y referenciarla en Stripe.
- [x] Explicar renovación mensual o anual en las políticas y en checkout.
- [x] Exigir consentimiento legal explícito en el checkout y validarlo en el servidor.
- [x] Actualizar alcance público de términos: módulos empresariales, Talent, decisiones y límites.
- [x] Ampliar el aviso con categorías de datos laborales, postulantes, asistencia y documentos, sin afirmar cumplimiento no verificado.
- [x] Agregar pruebas de regresión de código para divulgaciones y aceptación.
- [ ] **Revisión legal y fiscal:** confirmar texto y contactos antes de merge a producción.
- [ ] **QA funcional Stripe:** comprobar nueva exigencia en todas las rutas/canales de contratación y metadatos de sesión.
- [ ] **Paridad de idiomas:** revisar traducciones de las secciones legales y del checkout.
- [ ] **Revisión de suscripciones Talent / pagos on demand:** asegurar mensajes y consentimientos en flujos independientes.

## Entrega 2 — Privacidad operativa (pendiente)
- Inventario de tratamiento por módulo y matriz de acceso, incluidas incapacidades/documentos de salud.
- Flujos de derechos de acceso, rectificación, cancelación y oposición (ARCO), retención y respuesta.
- Consentimiento explícito y verificable en reclutamiento y datos especiales, cuando corresponda.
- Inventario de terceros y cookies; implementar CMP solo según evidencia técnica y obligaciones aplicables.
- Probar separación multiempresa y supresión/anonimización parcial sin borrar registros fiscales obligatorios.

## Entrega 3 — Accesibilidad, comunicación y transparencia (pendiente)
- Auditorías WCAG 2.2 AA en web, móvil y Android, contraste, foco y texto alternativo.
- Preferencias y baja de marketing; política de publicidad verificable y banco de licencias.
- UX antipatrones oscuros, demostraciones sin datos de clientes y revisión humana de métricas.

## Evidencias a recabar antes de activar
1. Publicación exacta de versiones legales en producción y canales de pago.
2. Registro de consentimiento versionado por cada operación relevante (sin almacenar datos de tarjeta).
3. Importe, intervalo, impuestos, periodicidad y acceso efectivo a cancelación por plan.
4. Pruebas de cada flujo completo del checkout y de los procesos de datos personales.
5. Validación especializada de la LFPDPPP vigente, consumidor/Profeco y régimen laboral aplicable.

**Fuentes oficiales de referencia (verificar vigencia antes de aprobación legal):**
- https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf
- https://burocomercial.profeco.gob.mx/tiendasvirtuales/
- https://www.w3.org/TR/WCAG22/
