# Garciloga · Preparación para recibir alumnos, clientes y personal interno

Fecha: 2026-10-12 · Estado: BORRADOR / sin despliegue, sin migraciones y sin cambios en Stripe Live.

## Alcance y evidencia de línea base

- Producción existente: Vercel `codezero` READY sobre `main`; el paquete 4.0 continúa separado en la PR #64 Draft. Esta rama nace de `main`, no fusiona #64 ni otras PR.
- Supabase productivo: 4 usuarios Auth confirmados en una consulta agregada (no equivale a 4 clientes activos), 214 ejercicios de la ruta base, 75 preguntas de exámenes, 35 FAQs, 0 intentos de ejercicios/exámenes/proyectos y 0 tickets en el corte.
- Stripe Live: precios mensuales Starter y Pro activos, pero 0 suscripciones. La presencia de checkout, portal y webhooks no acredita un pago ni una renovación.
- Auth: un 429 de correo en invitación de administración fue confirmado; se requiere SMTP verificado antes de adquisición comercial sostenida. El advisor indica protección de contraseñas filtradas desactivada.
- Estado de QA de Notion al corte anterior: 0/5 frentes validados integralmente. No convertir ensayos sintéticos en E2E con personas.

## Cambios incluidos en esta PR

1. Mensajes no enumerativos para recuperación: un resultado sin error no promete recepción del correo.
2. Tratamiento del 429 de Supabase Auth para registro y recuperación, sin sugerir reintentos repetidos.
3. Pantalla de nueva contraseña condicionada a enlace de recuperación PKCE / evento PASSWORD_RECOVERY y usuario autenticado: sin estos requisitos no permite actualizar contraseña.
4. Pruebas unitarias de clasificación y reglas estáticas sobre los flujos existentes de login, acceso y Stripe.
5. Matriz de aceptación operativa para posterior QA en entorno separado.

**Limitación deliberada:** no se habilita SMTP, no se cambian la configuración de Auth ni las URL permitidas, no se cambia el webhook de cobro, no se crea ningún usuario, no se ejecuta SQL, no se distribuye APK y no se concede acceso a módulos Coming soon.

## Recorrido de aceptación — todas las evidencias son obligatorias

| ID | Flujo | Esperado y evidencia | Estado |
| --- | --- | --- | --- |
| ACC-01 | Registro Free único | Cuenta creada, correo confirmado, perfil propio, sin duplicado | Pendiente E2E |
| ACC-02 | Confirmación | Correo entregado y enlace no reutilizable; no exceder cupo SMTP | Pendiente proveedor |
| ACC-03 | Acceso y sesión | Login, logout, cookie SSR, recuperación en tres navegadores | Pendiente E2E |
| ACC-04 | Contraseña | Enlace válido, inválido, expirado y reutilizado; usuario ajeno no afectado | Pendiente E2E |
| ACC-05 | Correos limitados | 429 accesible, sin retry loop ni exposición del estado del correo | Cobertura unitaria nueva; E2E pendiente |
| ACA-01 | Academia | Selección de puesto, lección, ejercicio, examen, proyecto y progreso tras reiniciar sesión | Pendiente E2E |
| ACA-02 | Aislamiento | Pruebas con dos organizaciones, múltiples roles y sesiones reales; ninguna lectura/escritura cruzada | Pendiente ambiente aislado |
| SUP-01 | Soporte | Abrir ticket, respuesta agente, cierre y reapertura, permisos y trazas | Pendiente E2E |
| BILL-01 | Checkout Test | Compra Starter/Pro, factura pagada, grant por webhook confirmado, duplicado idempotente | Pendiente Stripe Test |
| BILL-02 | Renovación mensual Test | Reloj de prueba avanza al siguiente ciclo, factura pagada, cuota correcta y acceso intacto | Pendiente Stripe Test |
| BILL-03 | Fallo y recuperación | past_due / unpaid, pago recuperado, cancelación, prorrateo y eventos desordenados | Pendiente Stripe Test |
| BILL-04 | Portal | Cambio de método de pago, cancelación a fin de periodo y retorno seguro | Pendiente Stripe Test |
| TEAM-01 | Contratación por asientos | Mínimo 5, activación tras pago, membresía e invitaciones sin duplicados | Pendiente Stripe Test y SMTP |
| STAFF-01 | Personal administrativo | Owner, soporte y finanzas solo con mínimos privilegios; bitácora y aislamiento de clientes | Pendiente esquema privado / RLS |
| OPS-01 | Recuperación | Restaurar Auth + DB + Storage en entorno aislado y verificar propiedad de fotos/archivos | Pendiente DR |
| MOB-01 | Android | Sesión, email deep link, recuperación, aprendizaje y firma release en dispositivo real | Pendiente QA/firma |
| L10N-01 | Idiomas | ES/EN/PT/FR con revisión humana en lo que se habilite | Pendiente editorial |

No usar correos de terceros, tarjetas reales ni migraciones productivas para completar estas pruebas. Registrar esperado, observado, ambiente, SHA, revisor y fecha. Las pruebas estáticas nuevas NO cierran por sí solas ACC-04/05.

## Puertas de lanzamiento

**Nivel A (interno):** entorno existente con propietarios y cuentas de prueba, sin clientes externos ni pagos nuevos.

**Nivel B (piloto privado de alumnos sin cargo):** ACC-01 a ACC-05, ACA-01/02, SUP-01, SEC-Auth y rollback aprobados; solo módulos publicados. Para empleados como usuarios especiales exigir también STAFF-01 y no habilitar permisos sensibles por defecto.

**Nivel C (clientes de pago):** nivel B + BILL-01 a BILL-04, impuestos/contratos revisados y soporte operativo; equipos requieren además TEAM-01. Facturación de la suscripción base se mantiene sin cambios hasta aprobación de release.

**Nivel D (alcance definido al 100%):** todos los IDs, traducciones y calibraciones obligatorias de los módulos que se anuncien, Android release si se comercializa, recuperación cloud integral y aprobación humana. Este 100% NO equivale al roadmap futuro ilimitado.

## Método de avance y criterios para % verificable

Contar **17 flujos de aceptación**, no líneas de código ni archivos. Cada flujo vale 1 aprobado solo cuando hay evidencia E2E idónea (excepción: revisión jurídica/documental, que exige dictamen correspondiente). Progreso = aprobados / 17; reportar aparte "código preparado" y "E2E aprobado". No subir porcentajes por crear este documento o superar pruebas unitarias. Hasta el corte actual: **ninguno de los 17 flujos está cerrado con evidencia integral**; los porcentajes predictivos son orientativos, no verificados.

## Secuencia acordada para el próximo lote

1. Fusionar solamente después de CI/Security del SHA exacto; integrar este branch a la PR #64 mediante revisión explícita, sin llevar código arriesgado directamente a `main`.
2. Cerrar primero Auth/correos con dominio verificado y una única prueba controlada, luego progreso y soporte con cuentas aisladas.
3. Habilitar Stripe Test fuera de Live; ejecutar nueve escenarios del documento vigente `docs/stripe-test-checkout-validation.md` y esta matriz. Sin cobros reales.
4. Ejecutar roles cross-tenant y recuperación real, revisión académica e idiomas; determinar subgrupo mínimo apto para piloto.
5. Solo después de firma de aceptación y autorización del propietario considerar publicación.

Fuentes: PR #64 (integración Draft), PR #65 (GRC Draft), `docs/stripe-test-checkout-validation.md`, Notion Garciloga HQ / Operación y control / QA real, y evidencias de Vercel, Supabase y Stripe consultadas el 2026-10-12.
