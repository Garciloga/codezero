# Garciloga Glass Enterprise

Sistema visual integrado en la aplicación existente; no es una maqueta ni cambia la lógica de datos/permisos. Incorporación local del ciclo 7, pendiente de integración final y publicación. Conserva el posicionamiento Workforce Development & Skills Intelligence Suite.

## Decisión vigente: recuperar colores originales

El propietario rechazó los colores de la revisión. Se retiran la paleta carbón/azulada impuesta, los acentos cian/violeta/ámbar de las superficies y la iluminación ambiental coloreada. El material usa la paleta original y la preferencia personal existentes; relieves, bordes, sombras, densidad, accesibilidad e integraciones permanecen. Los nombres internos de acentos del material resuelven ahora al color principal vigente. Se corrige también el texto claro fijo de la cabecera en modo claro.

## Corrección del ciclo 7 · referencia del propietario (historial)

La aceptación visual del primer incremento fue rechazada. El 80% histórico no acredita fidelidad al diseño y queda pendiente de revisión visual. Esta revisión incorpora marco flotante con bordes cian/violeta, carbón profundo, reflejos interiores, sombras en capas y arcos ambientales estáticos. Se retira el paisaje de Inicio. Las gráficas empresariales existentes abren inicialmente; las personales siguen diferidas. Se respeta el orden guardado de widgets. No se inventan métricas para llenar gráficas. Capturas con datos locales de prueba, no producción.

El color de las barras del sistema se deriva del fondo resuelto, incluidas paletas personales. Cambios de tema atómicos evitan texto oscuro sobre el relleno anterior.

## Fuente y componentes

- `app/glass-enterprise.css`: tokens centrales del material Glass y adaptadores de superficies existentes. Reutiliza tokens DS/Vivo de la identidad aprobada, sin reemplazar los catálogos académicos o componentes funcionales.
- `app/components/glass-panel.tsx`: envoltura semántica `section`/`article`/`div`, clases adicionales y todos los atributos del llamador. Tonos `surface`, `quiet`, `critical`. Usado en tarjetas de personas, Command y tablas de competencias.
- `app/components/glass-effects.tsx` y `lib/glass-enterprise.ts`: política automática de capacidad/accesibilidad compartida, sin telemetría, almacenamiento, red o bucle de animación.
- `public/theme-init.js`: resuelve apariencia y theme-color antes del primer pintado, incluso con almacenamiento bloqueado. AppearanceProvider mantiene la selección, reloj local y sincronización existentes.

## Tokens y reglas

| Grupo | Contrato |
|---|---|
| Colores | Hereda `--vivo-bg/surface/text/muted/primary`. Esmeralda existente; acentos cian/violeta/ámbar definidos como secundarios. No se sustituyen paletas personales |
| Espaciado | `--gx-space-xs/sm/md/lg` enlaza DS 8/12/16/24 px; panel con padding adaptable 16–24 px |
| Radios | `--gx-panel-radius` y `--gx-control-radius` reutilizan 18/12 px |
| Material | `--gx-glass-fill`, borde, reflejo, sombra normal/elevada y blur compartidos; reglas diferenciadas para oscuro |
| Densidad | Padding/gap menor en móvil; controles conservan reglas táctiles del ciclo 6 |
| Tipografía | Inter local con system-ui como alternativa. La variable editorial de títulos se adapta dentro de la aplicación; logotipo e identidad pública aprobados se conservan. Söhne no está disponible con licencia verificada: no se descarga ni simula |
| Movimiento | 160 ms/cubic-bezier compartidos, solo elevación/transform en enlaces de tarjeta con hover. Sin transiciones de color de tema, revelados invisibles o animación continua |

Las tarjetas obtienen relieve, borde y reflejo sin un backdrop por nodo. Solo el chrome de navegación tiene blur de 12 px en el preset completo; campos, tablas, diálogos y escenarios son opacos. Las tarjetas anidadas no acumulan sombras. No se inicializan escenas 3D para aplicar el diseño.

## Presets de efectos

- `opaque`: transparencia reducida, contraste alto, colores forzados o ahorro de datos. Superficies opacas, sin blur.
- `subtle`: hardware desconocido, memoria/cores ≤4 o puntero táctil. Material conservado sin blur ni resplandores de gráficas; chrome sin blur.
- `full`: memoria y cores conocidos superiores a 4 y sin señales anteriores. Gradiente de material oscuro de 89% a 68%; claro de 94% a 82% y blur acotado en navegación. En anchos ≤900 px se desactiva blur también por CSS.

Las paletas personalizadas conservan superficies exactas y opacas. Contraste alto, transparencia reducida, colores forzados, movimiento reducido e impresión tienen alternativas específicas. El texto no pierde opacidad y no se filtra el contenido. El fondo ambiental es estático; no se carga una imagen o video decorativo. Ante CSS no soportado se conserva el fondo opaco declarado antes del material mejorado.

Las propiedades estándar/prefijadas de backdrop se ordenan para conservar la declaración estándar en el CSS compilado y permitir desactivar el filtro efectivamente; se verifica mediante estilo calculado en navegador.

## Temas y compatibilidad

Claro, oscuro y según hora conservan el modelo y preferencias actuales. Horario local aprobado: claro desde 08:00 inclusive hasta 19:00 exclusivo; oscuro el resto. Selección manual y modo del dispositivo siguen disponibles. El cambio de tema no modifica tamaños, orden de widgets, contenido, progreso o permisos.

Sin migraciones, dependencias nuevas, cambios de Stripe/CFDI, dominio o clientes nativos. Android/iOS consumen la misma UI cuando se publique; no se afirma actualización de teléfonos ni nuevo binario.

## Alcance verificado y pendiente

Pruebas locales en Inicio, rutas, competencias/tabla, Command, simulador, perfil, tickets, certificaciones y sitio público/precios/login, según la evidencia del ciclo 7. No se presenta como aceptación exhaustiva de cada combinación de rol, estado, idioma, factura, pago o navegador. Finanzas/facturación heredan tokens sin cambiar lógica; su aceptación visual con datos y permisos reales queda para QA final.

Contraste: muestra de texto principal/secundario frente a la superficie con mezcla conservadora, no certificación WCAG integral. Pendientes: lectores de pantalla, WebView/Safari y teléfonos físicos, rendimiento a escala, aceptación visual del propietario y conciliación con Zona #76.
