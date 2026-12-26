# Garciloga Experience Center · Kit de difusión (BORRADOR)
Fecha: 15 de octubre de 2026. Estado: código en rama aislada, **no publicado al público ni validado como funcionalidad comercial**.

## Ruta técnica
- Demo autónoma: `public/experience-center/index.html`
- Ruta potencial tras una compilación de preview: `/experience-center/index.html`
- 4 experiencias: Garciloga 360°, simulador de licencias, centro de mando, recorrido comercial.
- Información 100% ficticia en el navegador, sin autenticación, sin envíos reales de correo, sin conexión a Supabase, Stripe o CRM de producción.
- Solo el administrador ficticio puede simular bajas; usuarios y roles son ilustrativos.
- CSV de nombres importable localmente para la demo; Excel XLSX real **no** está integrado.

## Difusión (en espera de aprobación)
1. Revisar la vista previa y QA, accesibilidad móvil, privacidad y exactitud de afirmaciones.
2. Compartir enlace de vista previa para revisión interna; las previews pueden requerir autenticación de Vercel.
3. Cuando se apruebe una URL pública separada, generar un QR que apunte a esa URL y verificarlo en Android.
4. Crear video vertical 9:16: portada (0–4s), selector de rol (4–11s), baja + licencias (11–21s), Centro de mando (21–27s), CTA a demo (27–30s).
5. Crear deck de 6 diapositivas: problema, experiencia 360°, simulador, control de calidad, beneficio comercial y CTA.
6. Publicar manualmente en los canales ya definidos en Notion, solo después de las verificaciones y autorización.

## Seguridad y límites
- No utilizar nombres de empleados reales ni archivos CSV con datos personales.
- No incorporar credenciales, backend, webhooks ni analítica invasiva.
- No afirmar que CRM, CFDI, Stripe Live o todas las funcionalidades están disponibles para compra.
- Mantener la Zona de abordaje como único punto de integración autorizado; este PR no debe fusionarse directamente a producción.
- La demostración no recoge información personal, ni lleva a un checkout o registro real.
