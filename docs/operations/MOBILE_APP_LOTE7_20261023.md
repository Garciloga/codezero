# Lote 7 (7.1–7.3) · Aplicación móvil instalable · 23 de octubre de 2026

Esta entrega hace que Garciloga se pueda instalar en Android, iPhone y computadora desde el navegador, sin tienda de aplicaciones y sin pagos. Los subpaquetes 7.4 (Android en Google Play), 7.5 (iOS en App Store) y 7.6 (pruebas en dispositivos y publicación) quedan pendientes hasta que se aprueben las compras de Google Play Console ($25 USD, pago único) y Apple Developer Program ($99 USD al año).

No hay cambios de base de datos.

## 7.1 · Aplicación web instalable

**Service worker propio (`public/sw.js`)**

- **Primero la privacidad:** nunca guarda páginas ni respuestas de `/api`, porque pueden contener datos de la persona.
- **Qué sí guarda:**
  - archivos estáticos con hash (`/_next/static/`);
  - los íconos;
  - una página `/offline` descargada sin cookies, para que siempre sea la versión sin sesión.
- **Sin conexión**, cualquier navegación muestra «Sin conexión» y nunca datos viejos.
- Al activarse una versión nueva, borra solo las cachés `garciloga-*` anteriores.

**Encabezados de `/sw.js`**

- `Cache-Control: no-cache, no-store, must-revalidate`.
- CSP estricta: `default-src 'self'; script-src 'self'`. La regla va después de la global para que esta CSP sea la que se aplique.

**Registro e interruptor de reversión**

- El service worker solo se registra en producción.
- Con `GARCILOGA_PWA=0`, las instalaciones existentes lo desregistran.

**Manifiesto e instrucciones**

- Al manifiesto se le agregaron `id`, `scope` y accesos directos a Formación por puesto, Desarrollo profesional y Laboratorios.
- La página `/install` explica cómo instalar en Android, iPhone y computadora. Se enlaza desde Desarrollo profesional.

## 7.2 · Sesión y navegación móviles

- La sesión ya se renovaba en el proxy (`refreshSession`), así que no cambió.
- Las rutas autenticadas que faltaban ahora usan los encabezados privados `no-store`:
  - las de los Lotes 4 a 6: laboratorios, formación por puesto y desarrollo;
  - casos semanales, competencias, puestos, centro interno, BI y avisos.
- Así un teléfono compartido no muestra páginas de otra persona desde la caché del navegador.
- En la barra móvil, «Aprendizaje» y «Certificados» se marcan activas también en las páginas nuevas.

## 7.3 · Archivos y descargas

- `lib/download.ts` arma el encabezado `Content-Disposition` con un nombre ASCII de respaldo y el nombre en UTF-8 (RFC 6266/5987). Además quita saltos de línea, comillas y barras, para que los teléfonos guarden el archivo con un nombre legible.
- Nueva ruta `/api/diplomas/[level]/pdf`: genera el PDF de un diploma ya guardado en la cuenta, leyendo solo el diploma de la persona con sesión (RLS). Sirve en teléfonos donde imprimir no está disponible.
- La página del diploma muestra el botón «Descargar PDF» cuando el diploma está guardado.

## Validación

- TypeScript y `next build` correctos.
- `tests/mobile-app.test.mjs`: 6 pruebas. Ejecutan el service worker en un entorno aislado y comprueban qué guarda, el respaldo sin conexión y la limpieza de cachés.
- Prueba en Chromium con vista móvil de 390 px contra un build de producción local:
  - el service worker queda activo y controla la página;
  - la caché solo contiene `/offline`, los íconos y los archivos estáticos;
  - con el servidor detenido, `/growth` muestra «Sin conexión»;
  - no hay desbordamiento horizontal.
- Suite completa: 794/799. Las 5 fallas ya existían en `main`.

## Reversión

Poner `GARCILOGA_PWA=0` en Vercel desregistra el service worker en los dispositivos. Después se puede revertir el commit.
