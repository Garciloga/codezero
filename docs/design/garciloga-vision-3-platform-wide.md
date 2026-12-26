# Garciloga Vision 3.0 — Fase 3 / Sistema visual de alcance transversal

Rama: `feat/garciloga-vision3-platform-wide-20261105` (basada en #599, que depende de #597).

## Alcance de esta entrega
Se actualizaron **30 hojas de estilo existentes**. No se creó una capa global nueva, no se tocaron permisos, lógica, modelos de datos, pagos, elementos de marca ni rutas.

### Familias
1. Suite 360°, Academia empresarial e Inteligencia empresarial.
2. BI y Business Operations.
3. PRISMA: árbol de decisiones, reportes, analítica, mapa de decisiones de equipos. Se conserva SVG, nodos, geometría y semántica.
4. Talent: operaciones, búsqueda empresa, portal de candidatos, On Demand, Workforce Intelligence.
5. Asistencia/Time Tracking, Desempeño, desarrollo profesional y Mi Evolución.
6. Nara, Pocket móvil, expediente empleado 360, misiones empresariales, dossier desempeño y expediente individual.
7. Harkat CRM y Headhunting, Finanzas, Ajustes, web pública y paridad Android.

### Módulos sin hoja local en este lote
Las rutas basadas en tarjetas y layout compartidos (por ejemplo flujos documentales, algunas pantallas de cursos y páginas de administración) siguen recibiendo Vision 3.0 a través del shell y Visual 2.2 / Foundation. No se afirma que absolutamente cada una de las miles de rutas privadas haya sido inspeccionada en navegador.

## Invariantes
- `--user-text`, `--user-surface`, `--user-accent`: los componentes siguen Apariencia sin imponer nuevos logos, marcas o colores.
- No se cambian los colores semánticos, estados de alerta, gráficos, nodos PRISMA o controles de autorización por empresa.
- No se modifica código de aplicación TSX/JS, base de datos, Supabase, Stripe o arquitectura de planes.
- CSS Modules siguen locales; los CSS globales se limitan a `.vivo-content`, `.public-site` y sus subárboles.
- Reducción de movimiento, contraste forzado, teclado, móvil de 360px y tablas desplazables.

## Validación
- `node --test tests/garciloga-vision-3-platform-wide.test.mjs`
- `npm run test:visual`
- `npm run build` en Vercel Preview, commit exacto.
- Después: QA visual autenticado por rol en PC 1280/1440/1920 y Android 360/390/430, claro/oscuro/tema personalizado; verificar prioridad, tarjetas, facturas, asistencia, reportes y estado de riesgo.
- E2E no bloquea automáticamente pero las pruebas no realizadas se reportan como NOT RUN.

## Cadena de PR
- #597 foundation
- #599 pantallas maestras, basado sobre #597
- Fase 3 (este PR) sobre #599

## Qué sigue
- Capturas y comparación visual de rutas por roles, refactor incremental de CSS histórico redundante, contraste efectivo y correcciones específicas detectadas en QA.
- Fusionar en orden únicamente después de revisar estado del build y cambios concurrentes de `main`.
