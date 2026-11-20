# Garciloga People Intelligence · Evaluaciones 90/180/270/360 + Screening Background

Estado: diseño e implementación de cimientos en rama de trabajo; no está integrado en navegación ni desplegado. No activar importaciones, envíos ni sincronización de datos personales por defecto.

## Principios de producto

- Reutilizar `perf_review_cycles`, `perf_reviews`, Skills Gap y planes de desarrollo. No duplicar la evaluación interna existente.
- Nuevas evaluaciones: 90° (manager), 180° (manager + autoevaluación), 270° (anteriores + peers), 360° (anteriores + reportes directos e invitados externos), y ad hoc. Son presets configurables, no categorías cerradas.
- Evaluaciones por empleados, team leaders, managers, pares, subordinados, clientes, proveedores y consultores externos. Invitado externo **no es** miembro de `organization_memberships`; no se le crea un seat ni se le muestra el directorio interno.
- El admin/owner configura campañas, destinatarios, fechas, rúbrica, ponderaciones y permisos delegados futuros. Los evaluadores sólo ven su propio formulario. Los resultados individuales de peers/invitados no se hacen públicos; sólo agregados con umbral mínimo y protección contra reidentificación.
- Las evaluaciones externas deben usar enlaces únicos aleatorios, expirar, ser revocables, permitir envío único y registrar su procedencia. No registrar IP/GPS del invitado por defecto.
- No utilizar puntajes opacos para decisiones automáticas de contratación, despido o compensación.

## Screening Background — etapa de candidato a informe

1. Apertura por owner/admin o RR. HH. delegado, con puesto, finalidad y periodo de retención.
2. Aviso de privacidad específico; enlace único para que la persona autorice o retire consentimiento antes de ejecutar comprobaciones.
3. Checklist por puesto/país: identidad, CURP, NSS, referencias, experiencia, constancia IMSS, educación, cédula, certificaciones, habilitaciones requeridas y dirección declarada.
4. Solicitud de evidencias a la persona candidata. Guardar adjuntos en almacenamiento privado con permisos y caducidad; **nunca** CURP/NSS/INE/domicilio en logs, enlaces de rastreo, notificaciones o URL.
5. Revisión humana: fuente, fecha, responsable, resultado (confirmado / no concluyente / aclaración / no aplica), sin calificación moral de la persona.
6. Portal de aclaraciones y rectificaciones. Toda inconsistencia debe poder resolverse antes del cierre.
7. Expediente con historial, resumen y cierre firmado por responsable. Resultado = «revisión finalizada», no decisión automática de contratar.
8. Borrado/retención conforme a aviso, finalidad y obligaciones legales; acceso mínimo según organización/puesto.

## Integraciones México (oficiales, sin simulación de API)

- Consulta CURP: https://www.gob.mx/curp/
- Semanas cotizadas IMSS: https://www.imss.gob.mx/faq/cuantas-semanas-cotizadas-tengo
- Servicio de semanas cotizadas: https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/
- Cédula profesional SEP: https://siurp.sep.gob.mx/mvc/cedulaElectronica
- Google Maps: `https://www.google.com/maps/search/?api=1&query=<encodeURIComponent(direccion_autodeclarada)>`, construido **solamente** desde dirección que el candidato proporcione explícitamente y cuando sea necesario para el puesto.

**Límite crucial:** enlace externo = facilitar que la persona realice el trámite o aporte su constancia; no equivale a API oficial, scraping, conexión de gobierno, validación automática ni autorización para consultar datos de otra persona. Las semanas cotizadas pueden revelar empleadores y salarios, por lo que exigir la constancia íntegra para cualquier puesto sería desproporcionado.

## Controles jurídicos y de equidad

- Aplicar LFPDPPP mexicana (ley publicada 20 marzo 2025), aviso, finalidad, minimización, plazos, derechos ARCO y tratamiento reforzado de datos sensibles.
- Los antecedentes penales **no** se agregan como control estándar: las autoridades mexicanas restringen la constancia para fines de contratación privada (con excepciones legales específicas, como seguridad privada). No usar búsquedas de bases filtradas.
- No investigar familiares, embarazo, salud, religión, orientación sexual, opinión política, redes personales, domicilio por satélite ni situación socioeconómica.
- No deducir estabilidad laboral, fiabilidad o aptitud profesional únicamente por semanas cotizadas, cambios de empleo o zona de residencia.
- Separación por tenant (RLS + checks en cada RPC); participantes externos sólo mediante token de corta duración. Validar también que el recurso y la acción están autorizados al empleado que los solicita.
- Las consultas y resultados de background requieren autorización para uso limitado al rol; no transferir automáticamente un expediente a otro empleador.

## Bloques de entrega

1. **Base segura (este PR):** ampliación compatible de ciclo de desempeño, invitaciones externas sin seats, envíos y agregados privados; casos de screening con consentimiento explícito, checks y auditoría.
2. **UI y navegación:** pantallas de Evaluaciones y Screening Background, diseño Garciloga, permisos RBAC, interfaz responsive PC/Android.
3. **Portales de invitación:** páginas con tokens seguros, invitaciones por correo, autoservicio de consentimiento, revocación, aclaraciones, traducciones.
4. **Fuentes y evidencia:** enlaces oficiales, carga privada, verificación documental con revisión humana, referencias y vencimientos.
5. **Informes + integración:** comparativo de competencias, comparaciones sin revelar identidades, expediente de candidato, Talent/Harkat/Perfil, guías públicas de Nara.
6. **Pruebas y producción:** SQL contra entorno de prueba, RLS cross-tenant, abuso de token, revocación, informes umbral >= 3, accesibilidad y QA; desplegar únicamente con autorización expresa.

## Acceptance criteria principales

- Invitado externo sin cuenta puede responder solo su invitación válida y una sola vez; token no revela datos de otros empleados.
- Dueño de otra organización no puede leer ni modificar invitaciones, respuestas, casos o checks ajenos.
- Evaluaciones existentes siguen operando igual; no cambia su facturación ni planes vigentes.
- Una invitación revocada, caducada o enviada deja de aceptar respuestas.
- Sin consentimiento del candidato no se pueden marcar comprobaciones como verificadas.
- Tras retirar consentimiento se cierran accesos y se suspende el tratamiento; el borrado legal es un flujo separado.
- El admin puede conocer el estado de participación pero no identificar la puntuación de un invitado; los agregados requieren al menos tres respuestas.
- Sin servicios de pago, sin recopilar pruebas personales automáticamente, sin autenticar organismos con credenciales de los usuarios.

## Política comercial vigente en BORRADOR · 19 noviembre 2026

La fuente de verdad de **esta propuesta no aprobada** es [Garciloga 360° — Planes Integrales](../commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md); no otorga entitlements, no crea precios de Stripe ni realiza cambios de contratos.

### Servicios de evaluaciones 360°: paquetes de ciclo completo, mínimo 12

| Paquete | Evaluados por ciclo | Autoservicio (MXN) | Administrado estándar (MXN) |
| --- | ---: | ---: | ---: |
| Team 12 | 12 | $2,990 | $4,790 |
| Business 21 | 21 | $4,790 | $6,290 |
| Corporate 45 | 45 | $8,990 | $11,990 |
| Enterprise 100 | 100 | $15,990 | $22,990 |

- **12 evaluados es el mínimo obligatorio para cualquier ciclo 360°**, incluido uno otorgado por Growth/Complete.
- El tamaño del paquete es un máximo de cobertura y se selecciona según el número de colaboradores a evaluar: 12 → Team; 13–21 → Business; 22–45 → Corporate; 46–100 → Enterprise; más de 100 → paquetes/ciclos múltiples o cotización grupal, nunca compra suelta.
- Aunque otros módulos empresariales se ofrezcan desde cinco seats, no se podrá iniciar un 360° con menos de 12. Mostrar esa condición antes de contratar; no consumir ciclo incluido si no puede ejecutarse.
- Los evaluadores internos y los invitados externos **no pagan seats adicionales por contestar**. Se venden **ciclos completos de equipo**, sin SKU de evaluación individual ni cargo por cuestionario.
- Autoservicio: configuración digital, cuestionarios y reportes agrupados; Administrado: coordinación y lectura grupal estándar sujeto a capacidad operativa. No atribuir consultoría humana ilimitada ni coaching individual.
- Resultado privado y agregado sin revelar puntuaciones individuales de compañeros/invitados; respetar umbral estadístico y separar organizaciones.

### Cinco módulos conectados y planes
El paquete empresarial integral contempla Time Off, Time Tracking, Prisma, Evaluaciones 90/180/270/360 y Screening Background, con Academia y analítica según el plan. Free no incluye el conjunto avanzado. Planes de pago Core/Workforce/Growth/Complete con derechos crecientes según la propuesta citada; el precio de **$149/seat** de la hipótesis anterior se retira a favor del borrador de **Complete $59/seat/mes equivalente anual** (mínimo cinco seats empresariales, pero 12 para abrir ciclos 360°). No revocar derechos de contratos anteriores automáticamente.

### Screening Background: software vs servicios profesionales
Los operadores autorizados usan licencias, los candidatos no consumen seats por dar consentimientos o cargar archivos. Los paquetes profesionales de verificación se cotizan aparte, condicionados a capacidad real y fundamentos legales; no equivalen a búsquedas automáticas de antecedentes.

Enlaces oficiales de autoservicio, sin scraping ni credenciales compartidas:
- CURP: https://www.gob.mx/curp/
- Semanas cotizadas IMSS: https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/
- Cédula profesional SEP: https://siurp.sep.gob.mx/mvc/cedulaElectronica
- Constancia de antecedentes penales federales (solo en supuestos legalmente justificados): https://constancias.oadprs.gob.mx/
- Domicilio declarado: acceso a enlace de Google Maps generado a partir de ubicación facilitada voluntariamente; no usar cartografía para inferir confiabilidad del candidato.

### Reglas operativas de comercialización
- Propuesta aún no certificada: no cambiar Stripe Live/Test, precios, descuentos, entitlements, SQL remoto ni contratos por modificar esta documentación.
- No duplicar cobros por funcionalidades ya incluidas en plan o por ciclos completos ya contemplados en un contrato.
- Revisar costos y capacidad humana antes de publicar servicios profesionales; requerir aprobación explícita del propietario para venta.
