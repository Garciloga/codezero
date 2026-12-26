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

## Desarrollo adicional en el mismo PR DRAFT (29-oct)
- **Modo Focus**: /positions y /learn con control visible de salida en móvil; no altera borradores, progreso ni permisos.
- **Onboarding gamificado**: wizard opcional y reabrible, persistencia local por usuario, selección de objetivo, enlaces a rutas y preferencias. No activa notificaciones ni biometría sin consentimiento. Configuración nativa Android permanece en sus controles existentes.
- **Microinteracciones**: confirmaciones para saved, passed y diploma en flujos reales; celebración por botón, vibración opcional y reducción de movimiento, sin inventar puntos ni rachas.
- **Reconocimientos**: UI privada de equipo, API, tags fijos, opt-in expreso, revocación y eliminación, rate limit, validación de empresa activa y pertenencia al equipo, prohibición de auto-respaldo y duplicación. La migración supabase/migrations/20261029030000_orbit_x_peer_endorsements.sql NO se ha aplicado. Revisar RLS, auditoría y concurrencia.
- **Notificaciones Android**: abrir reto offline con comprobación de cuenta y biometría, responder, recordar 20 min mediante alarma inexacta y acceso rápido seguro. Conserva isotipo G aprobado 1.3.1. El código de futura APK 1.3.2 aún NO se ha compilado ni instalado.
- **Pruebas**: npm run test:orbit-x-3 se ejecuta en prebuild.
- **Despliegue**: solo vistas previas Vercel; PR #302 sigue DRAFT. Ninguna fusión a main. La APK 1.3.1 aprobada permanece intacta en Biblioteca.

### Puertas de integración FINAL, aún no ejecutadas
1. Compilar y verificar APK Android 1.3.2 con JDK 17/21 en Windows e instalar sin borrar datos.
2. Validar migración con PostgreSQL desechable y dos sesiones de empresas distintas; demostrar aislamiento y límites de concurrencia.
3. Revisar experiencia visual responsive y permisos con roles alumno, team leader, empresa y owner en tema claro/oscuro.
4. Reconciliar PR #299 con #302 y preservar APK aprobada 1.3.1 como punto de retorno.
5. Solo integrar, fusionar y desplegar cuando se dé la orden final.
