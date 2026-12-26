# Inventory 360° · Desarrollo del PR #778

Rama `nara/inventory-360-design` · 11 de diciembre de 2026

El acumulado cuenta una vez cada requisito del encargo, en el orden de sus siete bloques. Incluye las funciones existentes conectadas al nuevo flujo. Los porcentajes expresan cobertura de implementación en código. La compilación de distribución, la ejecución del esquema, las pruebas en dispositivos y la publicación quedan fuera de esta medición.

| Bloque | Requisitos con implementación | Cobertura | Acumulado | Pendientes de desarrollo identificados | Bloqueos de desarrollo |
|---|---:|---:|---:|---|---|
| 1. Importación | 10/10 | 100 % | 13,9 % | Ninguno dentro de los formatos indicados abajo | Ninguno |
| 2. Exportación | 9/9 | 100 % | 26,4 % | Ninguno dentro de los criterios indicados abajo | Ninguno |
| 3. Auditoría | 12/12 | 100 % | 43,1 % | Ninguno dentro de los métodos indicados abajo | Ninguno |
| 4. Sin conexión | 11/11 | 100 % | 58,3 % | Ninguno dentro del flujo de captura descrito abajo | Ninguno |
| 5. Producción | 13/13 | 100 % | 76,4 % | Ninguno para componentes sin lote | Ninguno |
| 6. Consolidación | 10/10 | 100 % | 90,3 % | Comportamiento visual y ejecución SQL sin comprobar en destino | Ninguno |
| 7. Contratación | 7/7 | 100 % | 100 % | La habilitación real queda sujeta al registro comercial autorizado | Ninguno |

## 1. Importación masiva

Desde el registro de la ubicación activa se pueden descargar plantillas CSV y XLSX para activos, vínculos de accesorios, productos y almacenes. Los accesorios relacionan dos activos ya registrados mediante sus identificadores. Los almacenes se crean en la sucursal de la ubicación activa. Se admiten hasta 500 filas y 5 MB por archivo.

El mapeo por encabezado admite correcciones manuales. Simular ejecuta los comandos reales en una subtransacción que se revierte. Se aplican las reglas de serie, fabricante, categoría, SKU, código de barras y duplicidad. Se pueden editar o excluir filas. La confirmación vuelve a validar las filas aceptadas y conserva los rechazos. El historial registra al autor. Revertir requiere permisos y respeta dependencias posteriores. Se desactivan catálogos sin uso, se desvinculan accesorios y se solicitan bajas de activos sujetas a aprobación independiente.

Archivos de los bloques 1 y 2 en `components/inventory/` — `InventoryExchange.tsx`, `InventoryWorkspace.tsx`. Procesamiento en `lib/inventory/files.ts`, `package.json`, `package-lock.json` y `supabase/migrations/20261211090000_inventory_exchange.sql`.

## 2. Exportaciones

CSV, XLSX y PDF desde la ubicación o almacén seleccionado. Se filtra por texto o campo, incluidos responsable, empleado y departamento vigente según permisos. Los informes incluyen activos, stock, movimientos, compras, transferencias, costos y valor patrimonial. La estimación de mercancías utiliza la última recepción con costo de la ubicación, sin convertir monedas ni rellenar costos desconocidos. El servidor comprueba acceso financiero y registra autor, fecha, ámbito, informe, filtro, formato y filas entregadas al cliente. El historial acredita la entrega de datos al navegador. El guardado final en disco depende del dispositivo.

## 3. Auditoría patrimonial

En Auditorías se programan conteos extraordinarios o cíclicos de productos sin lote. El operador inicia la sesión al vencimiento. El siguiente ciclo parte de esa apertura. Se reutilizan la captura física, la conciliación por revisión de existencias y la aprobación independiente. El calendario muestra diferencias autorizadas. Las fichas conservan su evidencia fotográfica privada. Las valoraciones registran autor, fecha, moneda, vida útil y residual. Se calcula el valor actual por meses completos con método lineal o sin depreciación, con barras de valor e indicadores. La obsolescencia dictaminada se informa aparte del agotamiento de la vida útil. También se exportan daños y pérdidas.

Archivos en `components/inventory/` — `InventoryPatrimony.tsx`, `InventoryExchange.tsx`, `InventoryWorkspace.tsx`. Migraciones `20261211085900_inventory_patrimony.sql` y `20261211090000_inventory_exchange.sql` en `supabase/migrations/`.

## 4. Captura provisional

Entradas, salidas por consumo, SKU mediante QR o teclado, lotes registrados y sesiones de conteo previamente abiertas. La cola de IndexedDB usa AES-GCM y una clave no exportable por usuario, empresa, módulo y ubicación. Los reintentos conservan la solicitud. Al recuperar red o volver a abrir la ubicación se valida identidad, permisos y existencias en el servidor. La cola se detiene ante conflictos y permite reintentar o descartar rechazos explícitos para recapturar. Un fallo sin respuesta conserva la solicitud.

Para reabrir sin conexión se prepara previamente el catálogo visible con una clave local. Solo se conserva la última copia preparada. La página pública sin sesión permite desbloquearla al navegar a `/inventario`. La cámara requiere permiso y compatibilidad con BarcodeDetector. Pocket y Android usan la interfaz web compartida.

Archivos en `app/` — `inventario/page.tsx`, `inventario/inventory-client.tsx`, `mobile/modulos/page.tsx`, `mobile/pocket-modules.tsx`, `offline/page.tsx`. Otros archivos — `public/sw.js`, `components/inventory/InventoryOffline.tsx`, `components/inventory/InventoryRecovery.tsx`, `components/inventory/InventoryWorkspace.tsx`, `lib/inventory/offline.ts`, `lib/inventory/offline-catalog.ts`, `lib/inventory/use-rpc.ts`, `supabase/migrations/20261211090200_inventory_sync.sql`.

## 5. Kits y recetas

Las versiones definen producto final, producción por ciclo, lista de materiales, componentes y accesorios de catálogo sin lote, merma y costo por unidad. Los accesorios serializados mantienen el vínculo de custodia de activos. El cálculo de ciclos disponibles usa saldos libres y merma. Se muestran faltantes, rendimiento e historial reciente por versión. El ensamblaje consume materiales y registra merma y salida terminada en una transacción. El desensamblaje recupera cantidades útiles. Solo quienes pueden ver costos reciben importes.

Archivos — `components/inventory/InventoryProduction.tsx`, `components/inventory/InventoryWorkspace.tsx`, `supabase/migrations/20261211085800_inventory_production.sql`.

## 6. Consolidación

La integración `4e2cf00d6` incorporó 252 commits de main hasta `cc54fe132`. Se conciliaron catálogo, clasificación de datos, guías y preguntas. Las 47 migraciones de inventario existentes se mantienen. Las cinco nuevas tienen versiones distintas. Se comprobó la sintaxis de las 52 y de los cuerpos PL/pgSQL nuevos sin ejecutar SQL en producción.

La navegación reutiliza `/inventario`, su control de acceso y los componentes de ambos módulos. Nara Intelligence muestra disponibilidad, faltantes, calendario y valores según permisos. Se añadieron cuatro guías y se actualizó la contratación personalizada. Se adaptaron los controles principales a español, inglés, portugués y francés. Se utilizan formularios flexibles y desplazamiento local de tablas. Los identificadores técnicos de columnas y estados pueden conservar su nombre interno.

Archivos comunes — `components/inventory/InventoryWorkspace.tsx`, `lib/inventory/language.ts`, `lib/data-contract.ts`, `lib/usage-guides/admin.ts`, `docs/nara/usage-guide-questions.json`, `lib/commercial-catalog.ts` y este registro. La ruta existente permanece clasificada en el manifiesto de Nara.

## 7. Integración comercial

Inventory 360 Oficina corresponde a Inventory Assets y Negocios a Inventory Operations. Las propuestas permiten seleccionar cualquiera o ambos. El registro de autorización comercial revisado por el propietario exige una correspondencia exacta con el derecho de cada módulo. El flujo de pago vigente sigue gestionando contrato, suscripción, vigencia, licencias, asientos y activación. Se mantiene la excepción del propietario interno. No se crearon autorizaciones de venta, precios, tarifas ni derechos reales.

Archivos — `lib/commercial-catalog.ts`, `lib/commercial/custom-offer-scope-policy.mjs`, `supabase/migrations/20261211090100_inventory_contracts.sql` y `lib/usage-guides/admin.ts`.

## Estado de entrega

TypeScript sin emisión y las tres comprobaciones de guías de Nara finalizaron correctamente. No se hizo una compilación de distribución ni se ejecutaron E2E, pruebas manuales, migraciones o despliegues. Quedan sin confirmar el comportamiento en bases y dispositivos de destino y la disponibilidad comercial de cada organización.
