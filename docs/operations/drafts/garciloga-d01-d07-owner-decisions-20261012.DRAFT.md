# Garciloga · Decisiones D01–D07 · desarrollo privado en borrador
Fecha: 2026-10-12. Autorización **limitada a documentación, código aislado, ejemplos ficticios y pruebas**. Las siete decisiones fueron expresadas por el propietario. No autoriza merge a main, deploy, activación de flags, migraciones SQL de producción, Stripe Live, compras, correos ni acceso a datos de clientes.

## Matriz de decisiones verificable
| ID | Opción | Alcance aprobado | Entregado en este lote | Gate restante |
|---|---|---|---|---|
| D01 | A | Umbrales GRC 80/85/90/90 para niveles 1–3/4–7/8–11/12–15 | Ajuste de política, test de fronteras y matriz en rama `draft/grc-consistency-20261012` | CI del último SHA, DB/API/RLS, QA y validación humana |
| D02 | A | Nueve proyectos finales con casos, evidencia y criterios específicos | 9 expedientes con 27 pruebas sintéticas (fuerte, faltante, error crítico) y test estructural | 9 calibraciones de respuestas por revisor humano; 0/9 cerradas |
| D03 | A | Career Guidance opt-in, privado, explicable | Motor puro de preview sintética de señales voluntarias; requiere dos evidencias distintas, no emite juicio laboral | Consentimiento real, privacidad y evaluación de sesgos con pilotos |
| D04 | A | Plantillas y asignaciones exclusivamente ficticias | Preview sin side effects, 3 planes ficticios y validaciones de IDs SYN-ORG/SYN-TEAM | RLS, identidades reales sólo tras nuevas autorizaciones; UI empresarial |
| D05 | A | Continuar beta privada Android y preparar firmado tras QA | Matriz de QA y condiciones de salida; **no se firmó ni distribuyó APK** | Autenticación, navegación, permisos, accesibilidad, idiomas, Android nativo, release signing |
| D06 | B | Propuesta anual según costo y margen, no activación | Calculadora pura de sensibilidad y validaciones; no propone tarifas aprobadas | Costos reales, tarifas y régimen fiscal/CFDI, Stripe Test E2E y decisión comercial |
| D07 | C | Priorizar protecciones gratuitas sin aumentar plan | Inventario/checklist de controles y riesgos; no se cambiaron ajustes productivos | Evidencia de configuración vigente, Auth QA y prueba de recuperación |

## D05 · Beta Android: criterios de release
**Confirmación conservada:** el propietario reportó que Android físico funciona y que el defecto visual Avisos/Idioma fue corregido; es una evidencia puntual, no un certificado de QA integral.
- [ ] Verificar instalación limpia y actualización del APK beta, navegador interno y retorno de sesión.
- [ ] Acceso y recuperación con usuario normal/owner, caducidad y revocación de sesión; no usar cuentas ajenas.
- [ ] Validar no filtración entre empresas ni en WebView; descargas, selección de archivos y gestión de enlaces externos.
- [ ] Verificar Android 14/15/16 cuando haya dispositivos, teclado, orientación y controles de accesibilidad/TalkBack.
- [ ] Confirmar ES, EN, PT, FR en las pantallas efectivamente disponibles; no inferir revisión nativa.
- [ ] Preparar firma de release en almacén seguro fuera del repositorio (nunca escribir llaves/keystore en GitHub).
- [ ] Verificar versionCode/versionName, permiso INTERNET, cleartext deshabilitado, WebView debugging OFF en release, compilación reproducible y políticas de privacidad.
- [ ] Smoke sobre APK firmado por propietario, verificación de checksum y distribución privada autorizada.
- [ ] No Play Store ni publicación comercial sin QA y aprobación aparte.

## D06 · Modelo de sensibilidad de precio anual (no es una tarifa)
Costos por plaza/año: infraestructura + soporte + número de evaluaciones × costo unitario + costos fijos de cobro.
**Piso económico calculado** = costo anual total / (1 – porcentaje variable de procesamiento – margen deseado). Comparar sólo en borrador contra 12 × precio mensual aprobado.
- El costo por evaluación se recibe como parámetro. El valor de **5 MXN** se usa únicamente como hipótesis de trabajo heredada, nunca como tarifa comercial automática.
- No hay aprobación de descuento, precio anual, facturación Stripe, impuestos ni condiciones de renovación; modelar impuestos y CFDI requiere revisión fiscal externa.
- Nunca convertir una simulación de costo en precio de suscripción sin decisión expresa.

## D07 · Controles sin incremento de plan
- [ ] Inventariar (solo lectura) rate limiting de Auth, recuperación de contraseña, expiración de tokens, 2FA/MFA habilitable, alertas y auditoría sin secretos.
- [ ] Revisar protección de recuperación contra enumeración, expiración/reutilización de enlaces, intentos repetidos y sesiones revocadas.
- [ ] Probar UX ante contraseñas débiles sin registrar contraseñas, hashes o tokens en logs.
- [ ] Hacer matriz de amenazas para owner, manager, usuario, soporte y credenciales de integraciones.
- [ ] Mantener Leaked Password Protection de pago **On Hold**; no subir plan sin nuevo presupuesto y consentimiento.
- [ ] No enviar contraseñas ni hashes a APIs de terceros como sustituto improvisado.

## Fuente y alcance
- [Expedientes de rúbricas A01–A09](../academy/garciloga4-A01-A09-individual-review.DRAFT.json).
- [27 sondas sintéticas D02](../academy/garciloga-D02-A01-A09-synthetic-calibration.DRAFT.json).
- [PR #64 Draft](https://github.com/Garciloga/codezero/pull/64).
- [GRC avanzado: matriz y tests en rama aislada](https://github.com/Garciloga/codezero/tree/draft/grc-consistency-20261012).
- No declarar cualquiera de estos frentes como 100%, listo para despliegue o validado en producción sin prueba real y gates.

## Regla de estimación de avance
No incrementar porcentajes por aprobaciones de decisión, código sin ejecutar o casos de prueba sintéticos. Usar conteos observables por separado: **7/7 decisiones registradas; 9/9 rúbricas aprobadas; 27 casos de prueba sintéticos diseñados; 0/9 calibraciones humanas cerradas**. GRC mantiene como referencia documental **46%** hasta que CI y pruebas integradas permitan un recálculo. El resto conserva porcentajes de planificación previamente estimados, no métricas auditadas.
