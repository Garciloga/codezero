# Lote 7.4–7.6 · Publicación en tiendas · preparado el 23 de octubre de 2026

Todo lo que no requiere pago ya está en el repositorio. Para publicar faltan dos compras, que esperan aprobación:

| Cuenta | Costo | A nombre de |
|---|---|---|
| Google Play Console | $25 USD, pago único | La empresa |
| Apple Developer Program | $99 USD al año | La empresa |

## Ya preparado

- **Verificación de dominio para Android:** `/.well-known/assetlinks.json`, generado por `lib/app-store-links.ts`. Responde 404 hasta que exista la huella de firma, así nunca se publica información incorrecta.
- **Universal links para iOS:** `/.well-known/apple-app-site-association`. Abre en la app solo las rutas de aprendizaje y nunca `/internal`, `/admin` ni `/api`. También responde 404 hasta que exista el Team ID.
- **Empaquetado Android:** `mobile/android/twa-manifest.json`, una configuración de Bubblewrap (Trusted Web Activity) con los mismos colores, íconos, inicio y accesos directos que la aplicación web instalable.
- **Lo que heredan las apps de la web (Lote 7.1–7.3):** el service worker que no guarda datos personales, la página sin conexión, los encabezados privados y las descargas en PDF.
- **Pruebas:** `tests/app-store-links.test.mjs`. Comprueban que no se publica nada antes de tener las cuentas, que la huella y el paquete son correctos y que iOS excluye las rutas internas.

## 7.4 · Android, después de comprar Google Play Console

1. Crear la app `com.garciloga.app` en Play Console.
2. Generar el paquete: `npx @bubblewrap/cli build --manifest mobile/android/twa-manifest.json`. Esto produce un `.aab` y una llave de subida que debe guardarse fuera del repositorio.
3. Subir el `.aab` a «Prueba interna» con la firma de apps de Google Play activada.
4. Copiar la huella SHA-256 de «Firma de apps» a Vercel como `GARCILOGA_ANDROID_SHA256`, en producción, y volver a desplegar.
5. Comprobar que `/.well-known/assetlinks.json` responde 200 y que la app abre sin barra del navegador.

## 7.5 · iOS, después de comprar Apple Developer Program

1. Envolver la web en una app nativa mínima con Capacitor o WKWebView, con el bundle `com.garciloga.app`, y activar Associated Domains (`applinks:` y `webcredentials:` del dominio).
2. Configurar en Vercel `GARCILOGA_APPLE_TEAM_ID` (10 caracteres). Si el bundle es distinto, configurar también `GARCILOGA_IOS_BUNDLE_ID`. Volver a desplegar.
3. Distribuir con TestFlight a un grupo interno.
4. Considerar la guía 4.2 de Apple (funcionalidad mínima). La app debe aportar algo además del sitio, por ejemplo avisos, el escritorio de práctica y descargas. Si no, Apple puede rechazarla.

## 7.6 · QA en dispositivos y publicación

- **Checklist en un Android y un iPhone reales:**
  - inicio de sesión que persiste;
  - navegación con las pestañas móviles;
  - funcionamiento sin conexión;
  - descarga del PDF de un diploma;
  - enlaces que abren la app;
  - cierre de sesión en un equipo compartido.
- **Ficha de la tienda:**
  - **Nombre:** Garciloga.
  - **Descripción corta:** Formación por puesto con práctica real: procesos, herramientas y decisiones.
  - **Descripción:** Garciloga te prepara para tu puesto con casos de la cuenta Faro, laboratorios de herramientas calificados al momento y un mapa de habilidades según tu rol. Tu avance se guarda en tu cuenta y tu equipo puede acompañar tu onboarding 30-60-90.
  - **Categoría:** Educación.
- **Seguridad de los datos y etiqueta de privacidad:**
  - Se recopila correo, nombre, avance de aprendizaje e intentos de práctica, y se usa para dar el servicio.
  - No se venden datos ni hay rastreo publicitario.
  - Los datos viajan cifrados.
  - La persona puede pedir que se eliminen; ya existe la exportación en `/api/profile/export`.
- **Requisito:** una política de privacidad pública. Ya existe `/privacy`; hay que revisarla antes de enviar.

## Reversión

Quitar `GARCILOGA_ANDROID_SHA256` y `GARCILOGA_APPLE_TEAM_ID` hace que los archivos de verificación respondan 404 y desliga las apps del dominio.
