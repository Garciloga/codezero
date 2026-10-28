# Garciloga Experience P0 — Bloque 01 · base de experiencia PC + Android

Issue: #281. Rama: `feat/garciloga-experience-p0-pc-android`.
Origen: HEAD de Zona #267, `6939e3e286bb62291e7452314c95e33ed12957b1`.
No editar directamente `main`, `detroid`, Zona #267, producción ni bases de datos.

## Decisión de producto
Renovación conjunta, no despliegue progresivo por dispositivo. PC ofrece análisis, comparador, rutas y árboles; Android ofrece continuidad, interacción táctil, captura, recordatorios y herramientas nativas. Misma cuenta y fuente autorizada para ambos. Prisma es el nombre comercial; Detroid permanece como ruta y módulos internos.

## Implementación del bloque
- Capa de tokens `--ge-*` con superficie, tipografía, bordes, sombra y color heredados de Vivo y preferencias existentes. No cambia el horario claro 08–19/oscuro.
- Tarjeta funcional reutilizable con un destino real; diferencia módulos sin KPI inventado ni datos secretos.
- Inicio alumno: grupo de tarjetas enfocado en puesto, evidencia revisada, Prisma (únicamente con `detroidEnabled()`) y Centro móvil cuando su feature está disponible.
- Estilo coherente y responsive para Inicio, árbol de Detroid y Centro móvil; estados focus y botones 44px; reduced-motion; hover solo si existe puntero. No se añaden loops de animación.
- Ninguna API, SQL, RLS, certificación o función nativa nueva. No activa el feature flag de Prisma.

## Verificación y límites
El test `node --test tests/garciloga-experience-p0.test.mjs` revisa contratos estáticos del bloque. Ejecutar además en checkout real `npm run typecheck`, `npm run build` y comprobación visual manual en móvil/PC cuando exista entorno. No atribuir resultados que no se hayan ejecutado.
No se construye APK todavía: la versión 1.3.0 aprobada de referencia conserva firma Debug incompatible; la futura candidata debe llevar versión superior y continuidad de firma documentada, sin forzar borrado de datos.

## Próximos cortes
1. Línea base y eliminación gradual de CSS duplicado tras comparar cascada, en cambios controlados.
2. Dashboard responsable/empresa: competencias y decisiones autorizadas con filtros e indicadores honestos.
3. Árbol y gráficos Prisma: profundidad PC, continuidad Android, navegación por teclado, cero bloqueo del hilo.
4. Perfilado de rendimiento con mediciones antes/después (INP/CLS/LCP, scroll, memoria Android), sin declarar mejoras no medidas.
5. APK de revisión firmada y accesible solo tras completar controles técnicos mínimos; aprobación explícita del propietario.

## Reglas
QA y E2E completos no son obligatorios para ingresar a Sala de Abordaje. Seguridad/Auth/RLS, compatibilidad de firma y controles mínimos sí deben evaluarse antes de publicación. **PR DRAFT, sin fusión, despliegue, cambios de Stripe ni Supabase remoto.**
