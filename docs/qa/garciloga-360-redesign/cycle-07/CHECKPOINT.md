> SUPERADO EN ACEPTACIÓN VISUAL: el propietario rechazó la fidelidad de esta versión. El 80% no acredita aprobación del diseño. Véase [corrección](reference-revision/CHECKPOINT.md).

# Garciloga 360° · ciclo 7 de 8 · Glass Enterprise

Se prioriza Glass Enterprise por instrucción explícita del propietario, corrigiendo la desviación del orden inicial. Incremento implementado y validado localmente, pendiente de aceptación integral. **Queda 1 ciclo planificado (8)**; no es garantía de terminar toda la aceptación al octavo ciclo.

## Trabajo implementado

Sistema visual compartido en `app/glass-enterprise.css`: tokens de superficies, bordes, reflejos, sombras, radios, espaciado, densidad, movimiento y acentos. Hereda la identidad y paletas existentes. Material adaptable claro/oscuro, fondo ambiental estático, relieve moderado y tipografía Inter local en la aplicación. No se incorpora Söhne sin licencia disponible ni se cambia el logotipo aprobado.

`GlassPanel` se integra en tarjetas de personas, Command y tabla de competencias; los adaptadores cubren tarjetas/paneles/widgets existentes sin sustituir su contenido o interacciones. El tono crítico conserva fondo opaco y legible. No se hace blur del texto ni de cada nodo de escenas.

Política automática: opaco con reducción de transparencia/alto contraste/colores forzados/save-data; moderado sin blur con hardware desconocido, limitado o puntero táctil; completo con tintado controlado y navegación con blur limitado. Móvil sin blur adicional. Paletas personales opacas y exactas. Cleanup de observadores sin almacenar o transmitir características del dispositivo.

Tema antes del primer pintado corregido cuando localStorage está bloqueado: usa la preferencia del dispositivo y actualiza theme-color. Respeta modo explícito del servidor, selección manual y horario local 08:00–19:00. Sin transiciones de color que produzcan contrastes intermedios. Las medidas permanecen estables al alternar temas.

Se detectó en la revisión que el CSS compilado conservaba únicamente la propiedad prefijada de un reset, dejando un filtro estándar heredado. Se corrigió el orden de declaraciones y se prueba el filtro calculado en los presets reducidos, sin sustituir la comprobación por inspección del archivo fuente.

Arquitectura, tokens, decisiones y cobertura en [GLASS-ENTERPRISE.md](../../../design/GLASS-ENTERPRISE.md).

## Verificación

- Suite general: **1.207 PASS / 0 FAIL / 0 SKIP**. Tres pruebas nuevas de política de efectos, horario/selección antes del primer pintado y almacenamiento bloqueado; se conservan pruebas críticas heredadas.
- Build completo/TypeScript y **216 páginas** aprobados. Lint del repositorio es alias de TypeScript, no ESLint independiente.
- Navegador: **10/10 comprobaciones PASS**, resultados en `evidence/browser.json`. Cinco anchos 320/360/390/412/1280, selección funcional de personas y ausencia de escrituras al explorar. Claro/oscuro en vistas principales y sitio público, tabla de competencias opaca, efectos completos/reducidos/save-data/alto contraste, paleta exacta, soporte por teclado y horario local con selección manual.
- Muestra de contraste principal/secundario ≥4,5:1 contra superficie compuesta con extremos conservadores; no es auditoría WCAG completa de todos los elementos. Sin desbordamiento horizontal en los recorridos comprobados.
- Capturas locales de claro/oscuro y móvil/escritorio revisadas; datos de Auth/organización sintéticos. Sin Supabase remoto, lectores de pantalla o dispositivos físicos certificados.
- Revisión React: componente semántico compartido sin negocio, efectos únicos con cleanup, ninguna consulta adicional ni lógica de pago/evaluación modificada. Sin dependencias o migraciones nuevas.

## Matriz local Glass Enterprise

Diez entregables con igual peso:

1. Tokens centralizados, enlazados al sistema aprobado.
2. Superficies reutilizables y adaptadores de componentes funcionales.
3. Cristal, profundidad e iluminación discreta con presupuesto de efectos.
4. Tipografía, espaciado y densidad adaptable.
5. Claro/oscuro/horario y primer pintado, preservando selección/paletas.
6. Alternativas por accesibilidad, dispositivo y rendimiento, con áreas críticas opacas.
7. Navegación y soporte compatibles con móvil/teclado del ciclo 6.
8. Pruebas locales de dominio, compilación, navegador/contraste y documentación.
9. Revisión exhaustiva de roles/estados/módulos restantes —incluidos administración, finanzas, reportes y pagos con datos autorizados— y aceptación visual del propietario.
10. QA remota, asistiva/física, rendimiento representativo e integración final con Zona #76.

Los primeros ocho corresponden a este incremento: **80% local (8/10), 20% restante**. No equivale a 80% de aceptación productiva ni a terminar todas las pantallas del prompt maestro.

## Tabla de cierre · ciclo 7 de 8 previstos · resta 1

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | 80% (8/10) | 20% | Implementado y validado localmente | Revisión exhaustiva/visual, física y QA final |
| Dashboard 360° | 80% (8/10) | 20% | Incremento conservado con Glass | Conciliación global, escala y QA externa |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento conservado | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento conservado | Hitos/certificaciones y QA |
| Command 3D | 80% (8/10) | 20% | Validado localmente con Glass | Escala y QA externa |
| Simuladores | 70% (7/10) | 30% | Incremento conservado | Más escenarios, entregables revisados y QA externa |
| Android | 60% (6/10) | 40% | Web compartida; nativo bloqueado | Wrapper/SDK, build/lint y teléfono |
| iOS | 50% (5/10) | 50% | Preparación y web compartida | macOS/Xcode, build/tests/firma e iPhone |
| Soporte flotante | 80% (8/10) | 20% | Integrado | QA asistiva y física |
| Integración y QA | N/D | N/D | Pruebas locales aprobadas | Zona #76 y aceptación final |

Porcentajes sobre matrices locales; N/D no significa cero. Siete ciclos no representan 87,5% del producto terminado.

## Colaboración, continuación y reversión

Rama `work/garciloga-360-support-20261024`; main `2532f81d` ya incorporado, fetch sin nuevos commits pendientes. PR #220 fusionado. Zona #76 abierta/Draft, HEAD `c88bb9ea`, no fusionable según GitHub; intacta. Sin push, PR duplicado, merge remoto o despliegue. Sin cambios de Stripe Live, CFDI/IVA, renovaciones, facturación o datos persistentes.

Siguiente: ciclo 8, conciliación de integración y regresión. Los gestos/relaciones respaldadas, hitos/certificaciones y otros escenarios del alcance original de ciclo 7 siguen pendientes; no se dan por completados por implementar Glass. Si requieren ciclos adicionales, se revisará la previsión en lugar de declarar aceptación inexistente. No hay ejecución futura autónoma programada.

Reproducción: fixture descartable `PM4_COMMAND_QA=1 PM5_IMMERSIVE_QA=1 node scripts/qa/academy-browser-fixture.mjs`, luego `node scripts/qa/garciloga-360-cycle7-browser.mjs`. No publicar el fixture.

Revertir el commit de ciclo 7 retira Glass, sus envolturas y el ajuste de primer pintado; restaura el diseño anterior sin tocar datos o migraciones. Los ciclos 1–6 permanecen.
