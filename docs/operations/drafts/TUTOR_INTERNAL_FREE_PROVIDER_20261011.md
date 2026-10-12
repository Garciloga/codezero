# SUG-44 — Tutor IA Gemini, QA sintético exclusivamente interno

**Estado:** candidato de código **apagado por defecto**. Este documento no certifica un envío real al proveedor, costo cero garantizado ni salida pública. Sin cambios en Stripe, Auth, precios, RLS, cuotas de 100 consultas/mes, checkout o bases de datos.

## Implementación

- Reutiliza el prompt canónico de buildTutorDraft; existe un adaptador interno Gemini Developer API y otro adaptador OpenAI de comparación. **No cambia el endpoint del Tutor comercial**.
- La ruta interna \`/api/ai/tutor/internal-preview\` devuelve 404 antes de consultar sesión o proveedores salvo que \`GARCILOGA_TUTOR_INTERNAL_PREVIEW=1\`.
- Sólo IDs de usuarios de Auth explicitamente autorizados por \`GARCILOGA_TUTOR_INTERNAL_USERS\`, con cuenta activa, y solicitudes desde origen autorizado. Otros reciben 404.
- **Sólo dos escenarios totalmente ficticios**: ningún prompt arbitrario, empresa o alumno real, registro personal, certificado, secreto ni material privado se envía al nivel gratuito.
- Limitador atómico a **6 intentos por usuario/día UTC**, sin bucles de reintentos; máximo 384 tokens de salida, 12 segundos por llamada, manejo de HTTP 429. Este valor es un **límite interno propio**, NO una cuota de Gemini ni garantía sobre el costo. Los fallos cuentan para el límite de intentos como protección de recursos, pero **no se descuenta ninguna cuota comercial del Tutor IA**.
- Sin migraciones. El código emplea la rutina existente \`consume_api_rate_limit\` para el contador; si Supabase falla se cierra en 503 sin llamar al proveedor.

## Variables de entorno exclusivamente del servidor

| Variable | Uso |
| --- | --- |
| \`GARCILOGA_TUTOR_INTERNAL_PREVIEW\` | \`1\` para habilitar; vacía/0 = 404 para todos |
| \`GARCILOGA_TUTOR_INTERNAL_USERS\` | Lista de UUID Auth autorizados, separados por comas; no poner correos |
| \`AI_TUTOR_INTERNAL_PROVIDER\` | \`gemini\` (predeterminado para QA) o \`openai\` solo con autorización pagada explícita |
| \`AI_TUTOR_INTERNAL_MODEL\` | Modelo vigente autorizado para la cuenta; si se omite y se selecciona Gemini, predetermina \`gemini-2.5-flash\` |
| \`GEMINI_API_KEY\` | Llave privada generada en Google AI Studio, nunca \`NEXT_PUBLIC_*\` |
| \`GARCILOGA_TUTOR_INTERNAL_PAID_PROVIDER_APPROVED\` | Solo con una autorización separada se permite probar proveedor OpenAI de costo potencial; dejar sin definir |
| \`OPENAI_API_KEY\` | Solo se usa si el experimento OpenAI pagado ha sido aprobado explícitamente |

**Antes de poner la bandera en 1:** verificar en AI Studio que la clave corresponde al nivel **Free** del proyecto, el modelo sigue gratuito y los límites actuales lo permiten. Google puede cambiar nivel, disponibilidad y políticas; no habilitar facturación en Google Cloud ni añadir una tarjeta por cuenta de este desarrollo. Consultar [precios oficiales](https://ai.google.dev/gemini-api/docs/pricing) y [límites activos](https://ai.google.dev/gemini-api/docs/rate-limits). Google indica que el contenido del nivel gratuito puede utilizarse para mejorar modelos; nunca usar datos reales.

## QA del bloque

- Pruebas unitarias mock de proveedores/configuración sin clave real, con entrega OK, HTTP 429, respuesta bloqueada, respuesta grande, y controles de privacidad; prueba estática de \`OFF\` antes del acceso al proveedor.
- No se ha conectado una clave ni ejecutado llamada externa. **Falta la prueba humana con Gemini Free y el análisis de calidad** para declarar aprobado el uso interno.
- El Tutor IA que compran clientes sigue apagado y con su lógica de compra/cuota inalterada. Para activar un Tutor público se requerirá proveedor presupuestado, privacidad, cumplimiento y control de gastos.
- No mover SUG-44 a \`Hecha\` mientras no esté publicada y verificada la etapa interna; de momento conservar en la cola hasta el despliegue del código detrás de la bandera.
