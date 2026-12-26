# Nara · pasarela de lectura Buffer (2026-11-05)

## Alcance: cero publicaciones externas desde este código
El módulo puede leer posts de LinkedIn corporativo desde el backend de Garciloga usando la API GraphQL oficial de Buffer. **No crea, modifica, programa ni elimina posts**. Solo propietario activo autenticado y flag habilitado.

La conexión de Buffer en ChatGPT no transfiere credenciales a la aplicación de Garciloga. En el backend se necesita una clave API propia, creada desde los ajustes del proveedor, guardada **exclusivamente como secreto de servidor**. Nunca añadirla al repositorio, a un archivo público ni a una variable `NEXT_PUBLIC_`.

## Configuración del servidor (sin incluir secretos en este documento)

| Variable | Propósito |
| --- | --- |
| `GARCILOGA_NARA_QUEUE_ENABLED=1` | Habilita las rutas del panel administrativo después del QA |
| `GARCILOGA_NARA_BUFFER_READ_ENABLED=1` | Habilita **solo la consulta** del proveedor |
| `GARCILOGA_NARA_BUFFER_API_KEY` | Clave privada Bearer de Buffer (secret store) |
| `GARCILOGA_NARA_BUFFER_ORGANIZATION_ID` | ID de la organización autorizada en Buffer |
| `GARCILOGA_NARA_BUFFER_CHANNEL_ID` | ID del canal corporativo LinkedIn autorizado |
| `GARCILOGA_NARA_ALLOWED_TARGETS` | Allowlist de red, proveedor, `accountId` y `accountIdentity` |

Identificadores de cuenta previamente verificados con el conector de ChatGPT (confirmarlos de nuevo en la configuración de Buffer):
- Organización: `6aebe46b95256ef5ab1d9eba`.
- Canal LinkedIn: `6aebe4a5e29c69a17167edfc`.
- `accountIdentity`: usar la misma identidad canónica para la misma red/cuenta si posteriormente se vincula a otro proveedor; no inventar un identificador de cuenta incompatible.

## Código
- `lib/nara/buffer-readonly.ts`: cliente GraphQL sobre endpoint HTTPS fijo `https://api.buffer.com`. IDs hexadecimales validados, bearer privado, límite 4 páginas × 50 posts, límite de tamaño, timeout, no caché, respuesta validada, errores fail-closed.
- `app/api/admin/nara-buffer/route.ts`: GET autenticado, rol propietario, bandera separada de solo lectura, lista de destinos validada, 10 consultas por 5 minutos; no POST.
- `app/components/nara-buffer-monitor.tsx`: información visible al propietario: programadas, enviadas, con error y fecha de consulta; NO afirma que `sent` sea una conversión comercial.
- `app/admin/marketing/autopilot/page.tsx`: entrada hacia la supervisión cuando el módulo esté habilitado.

## Limitaciones que no deben ocultarse
1. Se consultan los estados `scheduled`, `sent` y `error` con un máximo de 200 posts. Si hay más páginas, `truncated=true`.
2. **No es conciliación completa entre proveedores**: `crossProviderCoverageComplete=false` siempre. Una lectura de Buffer sin coincidencias jamás autoriza automáticamente una publicación si faltan los datos de Metricool.
3. El backend todavía no tiene acceso a la API de Metricool. Su API oficial requiere Advanced/Custom y no está incluida en Free/Starter; se mantiene el conector de ChatGPT y la tarea de vigilancia existentes para evitar un nuevo costo.
4. Para activar el backend en producción se requieren pruebas autenticadas de propietario/no propietario, verificación de cuotas, permisos y revisión de la API con credenciales legítimas. **No activar un worker de envío adicional** mientras el autopiloto de ChatGPT continúe operativo.
5. Los tests unitarios mockean la respuesta HTTP; por sí solos no certifican una conexión real.

## Fuentes de implementación
- Buffer: https://developers.buffer.com/guides/getting-started.html
- Buffer: https://developers.buffer.com/examples/get-paginated-posts.html
- Metricool: https://help.metricool.com/basic-guide-for-api-integration-r97af

## Próximos pasos
Verificar secret store, registrar identificadores canónicos, habilitar y probar **solo la lectura** en QA, conciliar conteos con el conector de ChatGPT y ampliar métricas de rendimiento sin introducir publicadores duplicados.
