# Garciloga · Orbit X 3.0 · Vista integral de Inicio (PC + Android)

Fecha: 2026-10-29
Rama: feat/orbit-x-3-integral-home-20261029
Alcance: experiencia compartida en /inicio; no altera backend, RLS, Stripe, base de datos ni APK nativa.

## Elementos conectados a datos reales
- **Action Hub:** acceso a la siguiente actividad real de la ruta seleccionada, casos publicados y notificaciones (incluido estado de lectura fallida).
- **Competencias radiales:** se muestran como nivel 0–4 *solo* con al menos tres evidencias revisadas. El anillo representa nivel observado; no es un porcentaje de certificación.
- **Mi ruta actual:** total y avance de lecciones, conservando "—" si falla la lectura.
- **Accesos rápidos:** rutas existentes de portafolio, competencias, cursos, Prisma (condicional), analítica y rutas.
- **Continuar leyendo:** únicamente cursos publicados en progreso según las lecturas registradas. No se atribuyen certificados ni competencias.
- **Actividad reciente:** entregas registradas, sin presentarlas como aprobadas; en ausencia de ellas, avisos de la cuenta.
- **Team leader / empresa:** Action Hub de progreso promedio medible, pendientes y acceso a progreso personal, respetando la autorización obtenida por el servidor.
- **Administrador de plataforma:** Action Hub de organizaciones, métricas operativas y ruta personal; sin lecturas de contenido ajeno.

## Componentes implementados
- app/inicio/orbit-home.tsx: portada del usuario alumno.
- app/inicio/orbit-team-home.tsx: portada del líder/empresa.
- app/inicio/orbit-platform-home.tsx: portada del administrador global.
- app/inicio/orbit-action-hub.module.css: tarjetas, anillos, cuadrículas y estados, con breakpoints de 1180, 900, 620 y 360px.
- tests/orbit-x-3-integral-home.test.mjs: contrato de datos autorizados, accesibilidad y diseño responsive.

## Salvaguardas
- Sin datos de demostración, puntuaciones inventadas o rachas supuestas.
- Sin consultas nuevas ni mutaciones a entidades protegidas: reutiliza las vistas de Inicio y las verificaciones de rol existentes.
- Los enlaces privados usan prefetch=false.
- Los modos claro/oscuro comparten tokens Orbit X y los efectos se desactivan con prefers-reduced-motion.
- El navegador móvil y Android WebView consumen el mismo Inicio: no se requiere nueva APK para estos cambios web.

## Pendiente para alcanzar todo el boceto de la propuesta 3.0
- Animaciones hápticas y rachas reales cuando exista un contrato de datos específico.
- Acciones enriquecidas en notificaciones desde pantalla de bloqueo: cambio **nativo** que sí requerirá nueva APK y permisos verificados.
- Respaldos de competencias entre compañeros: definir consentimiento, antispam, auditoría y aislamiento RLS antes de incluirla.
- Modo Focus: extender el toggle ya existente a los editores relevantes sin perder borradores.
- Onboarding gamificado por pasos, con configuración opcional.
- Revisión de accesibilidad, navegación por teclado, traducciones y calidad visual en PC/Android reales.

## Puertas de lanzamiento
1. Ejecutar tests/orbit-x-3-integral-home.test.mjs y regresiones existentes.
2. Ejecutar TypeScript/Next.js build en ambiente con dependencias.
3. Verificar visualmente Inicio como alumno, team leader, empresa y administrador en tema claro/oscuro, móvil y PC.
4. Validar vínculos autorizados, progresos ausentes, listas vacías y protección de datos multiempresa.
5. Revisar Vercel preview antes de fusionar; ningún despliegue a producción se ha autorizado en este PR.

Estado: **desarrollado en rama, no desplegado ni certificado en dispositivos**.
