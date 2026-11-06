# Garciloga Vision 3.0: refinamiento móvil

Fecha: 2026-11-05

## Implementado
- Dock personal, empresa, team leader y plataforma: cinco espacios intactos, Soporte/Nara incluido. Retrato por encima de 500px: altura de destino ajustada de 60 a 54 CSS px sin bajar del mínimo táctil de 48px. Paisaje bajo mantiene los ajustes previos.
- Inicio personal: dos columnas de KPI y accesos rápidos en dispositivos de hasta 420 CSS px; tercero impar utiliza toda la anchura.
- Administración: una columna de KPI en teléfonos de hasta 420px, sin truncar cifras ni cambiar datos.
- Contenido: títulos y párrafos de las tarjetas compartidas permiten saltos de línea.
- No cambia roles, logo, colores, navegación, permisos, esquema de facturación, teclado Android, insets o barras del sistema.

## Pruebas
- npm run test:vision3:mobile: contrato estático, incluye accesibilidad, integridad de estilos y comportamiento de la barra.
- npm run qa:vision3:mobile: Playwright público de solo lectura a 360/390/430px y horizontal 844x390; comprobación de desplazamiento de raíz y capturas públicas. Requiere navegador Playwright instalado en el laboratorio.
- Las sesiones de roles con datos privados y Android físico siguen sin inspección visual en este chat.

## Android
El código Android distribuible conserva versionName 1.3.2. El CSS remoto cambia en móvil web y en WebView conectada a la plataforma; no se generó ni distribuyó un APK nuevo.
