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

## Propuesta de comercialización (18 nov 2026; no aprobada ni activa)

Enlaces oficiales de autoservicio para la persona candidata (no scraping, no API):
- Constancia de antecedentes penales federales: https://constancias.oadprs.gob.mx/ — **sólo puestos y causas legalmente justificadas** conforme al artículo 27 de la Ley Nacional de Ejecución Penal; no exigir como regla general.
- CURP: https://www.gob.mx/curp/
- Semanas cotizadas IMSS: https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/
- SEP: https://siurp.sep.gob.mx/mvc/cedulaElectronica

### SKUs propuestos
- `people_evaluations`: licencia por **persona evaluada**; evaluadores peers/managers y externos no añaden seats sólo por contestar.
- `screening_background`: licencia por **operador autorizado** (reclutador/RH); candidatos y verificadores externos por invitación no consumen seats.
- El contrato de cada empresa lleva `included_seats`, `purchased_seats`, `granted_capabilities`, `valid_until`, `source` y `billing_interval`; un mismo sujeto no se factura dos veces por capacidades incluidas.
- No existe acceso incluido en Free; para compra de módulos se requiere organización con plan pago válido.

### Inclusión por plan (propuesta, no derechos activos)
| Plan actual | People Evaluations | Screening Background |
| --- | --- | --- |
| Free | Excluido | Excluido |
| Starter / Essential empresarial | 90° y reportes sencillos | Expediente + identidad/CURP y referencias aportadas |
| Pro / Growth empresarial | 180° y feedback interno, ciclos | Checklist ampliado, documentos y seguimiento |
| Enterprise Base | 360° interno, reportes y planes | Flujo completo de verificación manual |
| Enterprise bundles People & Growth / Business 360 / Complete | 360° con externos + informes avanzados | Flujo completo con permisos, auditoría y conexiones oficiales de autoservicio |

Starter/Pro individuales no adquieren gestión empresarial sin org y asiento empresarial habilitado.
La inclusión de cada plan debe estar ligada a licencias de sujetos/revisores, nunca a un `entitlement` global e ilimitado.
Módulos avanzados disponibles por separado para ampliar seats o funciones sin subir de plan; cotizar sólo el diferencial de capacidad no incluida.

### Estructura comercial revisada · 19 noviembre 2026 (borrador, sin aprobación ni cobros)
**Distinguir entre licencias de software y servicio profesional administrado.**

Licencias de software propuestas para empresas con plan pagado, sin duplicar derechos ya incluidos:
- `people_evaluations` avanzado: $29 MXN / seat elegible / mes equivalente.
- `screening_background` avanzado: $39 MXN / seat operador autorizado / mes equivalente.
- `people_trust_bundle`: $59 MXN / seat elegible a ambos / mes equivalente.
- Incluir funcionalidades según el plan pagado del cliente; sólo cobrar un diferencial por capacidad o seats no cubiertos. El límite comercial de $80 MXN/seat/mes equivalente anual del catálogo Enterprise Modular no aplica a servicios profesionales por evento.
- En ningún caso crear o aumentar cobros, alterar catálogo Stripe, licencias, contratos, descuentos, ni precios Live sin aprobación y validación.

**Evaluación 360° administrada: exclusivamente por paquetes de ciclo completo.**
No vender evaluaciones individuales ni facturar por cuestionario o por evaluador. Un ciclo 360° es una sola evaluación integral por empleado (autoevaluación, líder, peers, reportes e invitados externos autorizados según configuración). Cada persona evaluadora responde por separado para conservar confidencialidad, pero el cliente recibe un resultado 360° consolidado con umbral mínimo de privacidad. El paquete incluye configuración, coordinación, seguimiento, informe y revisión humana, sujeto a capacidad de entrega profesional.

| Paquete administrado | Colaboradores evaluados por un ciclo | Precio total propuesto MXN |
| --- | ---: | ---: |
| 360° Team | 5 | $4,900 |
| 360° Business | 15 | $12,900 |
| 360° Corporate | 30 | $23,900 |
| 360° Enterprise | 60 | $39,900 |

Precios antes de impuestos y sujetos a aprobación. No existe SKU para compra individual de 360° ni cargo por invitar evaluadores externos. Reportes de cohortes pequeñas no revelan valoraciones individuales, aplicando umbral de anonimato.

**Screening Background profesional por candidato** (distinto del software): Esencial $1,490; Integral $2,490; Ejecutivo $3,990 MXN por candidato, antes de impuestos, sólo si existe capacidad real del servicio y fundamento legal y consentimiento para cada verificación. Screening puede venderse como servicio o volumen contractual separado; no confundir con seats del operador.

- Contratación empresarial mínimo 5 seats cuando aplique al plan y anualidad de software; paquetes administrados son por ciclo.
- No alterar contratos heredados, condiciones ni descuentos sin aprobación explícita del propietario.
- Antes de activar Stripe: certificar funcionalidad, entitlements por seat, términos, límites de uso, proveedor humano y costes externos.

## Ampliación de paquete completo · 19 noviembre 2026 (PROPUESTA, no activo)

**Garciloga People & Operations Complete** debe incluir en el mismo contrato empresarial de pago:
1. **Time Off**: políticas de vacaciones, permisos/ausencias, gestión de incapacidades, saldos y aprobaciones según políticas existentes (no altera derechos laborales ni módulos Gratis básicos).
2. **Time Tracking**: Clock In/Out, horarios, horas extra, reglas y alertas, Presence Shield GPS + QR dinámico cuando está configurado y permitido.
3. **Prisma**: escenarios, simulaciones, decisiones, evidencia y desarrollo de competencias conforme a las funciones realmente habilitadas.
4. **People Intelligence 90/180/270/360**: campañas, rúbricas, invitados externos autorizados, reportes agregados y planes de desarrollo, con reserva de confidencialidad.
5. **Screening Background**: expediente, consentimientos, comprobaciones manuales y referencias; verificaciones profesionalizadas por candidato facturadas como servicio aparte.

### Precio y modelo comercial propuesto (NO APROBADO)
- Nueva categoría de software empresarial `people_operations_complete`: **$149 MXN por seat al mes equivalente, con cobro anual**, mínimo **5 seats**, antes de impuestos. 5 seats = $8,940 MXN/año; 10 seats = $17,880 MXN/año.
- Esta categoría supera expresamente la referencia anterior de $80 MXN/seat/mes del catálogo Enterprise Modular. **No** incorporar a los SKUs existentes ni eludir ese techo sin aprobación explícita del propietario y revisión de contratos.
- Evitar facturación duplicada si el cliente ya paga módulos de Time Off, Time Tracking, Prisma o People/Screening. El nuevo paquete sustituye o acredita acceso ya contratado según las reglas aprobadas.
- Licencias empresariales con separación por organización y aplicación de permisos por rol. Free **no** incluye el paquete avanzado; preservar cualquier Clock In/Time Off básico previamente concedido sin retirar derechos ni cobro retroactivo.
- **Evaluaciones 360°:** el software habilita la creación de ciclos para grupos; la modalidad profesional administrada se comercializa **exclusivamente por paquete de ciclo completo** (Team 5, Business 15, Corporate 30, Enterprise 60), **nunca** evaluaciones individuales, ni por formulario de evaluador externo. Si un contrato dice que incluye ciclos administrados, especificar cantidad por año y colaboradores cubiertos.
- **Screening profesional**: Esencial / Integral / Ejecutivo se factura por candidato sólo si se ejecutan servicios reales, con consentimiento y condiciones legales; nunca afirmar que la suscripción de software incluye verificaciones oficiales externas automáticas o gratuitas.
- Integración analítica: competencias de Prisma → plan de desarrollo 360° cuando el empleado y empleador tienen permisos. Datos de Time Off/Time Tracking **no** se traducen automáticamente a una puntuación de desempeño ni se revelan a evaluadores externos.
- Propuesta por aprobar: arquitectura y empaquetado, no precio Live, ni aplicación de SQL ni activación.

> **Actualización comercial 19-nov-2026:** las propuestas previas de $149/seat de People & Operations, $29/$39/$59 de módulos y las tarifas anteriores de ciclos 360° quedan **superadas** por el rediseño de toda la suite en [docs/commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md](../commercial/GARCILOGA_360_PLANES_INTEGRALES_PROPUESTA_20261119.md). Este enlace es solo un borrador comercial, no altera precios Live, entitlements ni clientes. La política permanente es: 360° nunca individual, solo ciclo de equipo en paquete; servicios externos profesionales se cobran aparte y se habilitan solo cuando sea posible entregarlos.
