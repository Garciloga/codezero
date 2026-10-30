# Garciloga Evolution · bocetos (capturas reales)

Capturas de la compilación de producción (`next build` + `next start`) con Playwright/Chromium, en escritorio (1440×900) y Android (412×915, 2x, táctil), modo claro y oscuro. Ninguna presenta desbordamiento horizontal.

| Pantalla | Archivos | Qué muestra |
|---|---|---|
| Scenario Studio | `studio-{pc,android}-{light,dark}.png` | Borrador creado desde la plantilla aprobada: mapa de la historia, panel de escena, quién decide, opciones con efectos bloqueados de la plantilla |
| Prisma conversacional | `conversacion-*.png` | Selección de conversación y dificultad |
| Nara Desarrollo Profesional | `nara-*.png` | Saludo, sugerencias y campo de pregunta |
| Verificación SkillProof (pública) | `verificar-*.png` | Estado «no encontrado» con aviso de que no es certificación |
| Evolución compartida (pública) | `evolucion-publica-*.png` | Estado «no encontrado» |

- Los componentes cliente se montaron en una página local temporal con el banner «Boceto · datos de ejemplo»; esa página no forma parte del repositorio.
- No incluidas: `/mi-evolucion`, `/mi-carrera`, `/impacto`, `/retos`, `/skillproof` y `/detroid/misiones` con datos, porque son páginas de servidor que requieren sesión y datos de Supabase; capturarlas equivale a la prueba E2E autenticada, que el propietario excluyó.
- Hallazgos corregidos gracias a las capturas: indicadores del Studio que se salían de la tarjeta en escritorio, botones grises nativos en modo oscuro y error 500 en las páginas públicas cuando el limitador de solicitudes no está disponible (ahora responden «no encontrado»).
