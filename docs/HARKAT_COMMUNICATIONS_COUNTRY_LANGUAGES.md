# Harkat · país e idioma para campañas de correo

## Qué se entrega
- Página privada `/admin/crm/comunicaciones/idiomas`: tabla de todas las
  empresas de CRM, contacto, país ISO 3166-1 alfa-2, idioma del correo,
  fuente de información, búsqueda, filtros y resumen por país+idioma.
- Si una empresa no tiene país verificable, se muestra
  **Sin identificar**. No se usa TLD, teléfono, IP ni nombre como
  indicador de ubicación.
- Cuatro idiomas disponibles en Garciloga: ES (español), EN (inglés),
  PT (portugués), FR (francés). Se sugiere inglés como alternativa
  cuando el idioma mayoritario de un país no está entre esos cuatro.
  Canadá, Suiza y Bélgica se tratan como multilingües: se propone
  inglés hasta que el propietario elija el idioma correcto.
- Se puede modificar manualmente idioma y país de cualquier empresa,
  con auditoría. Las clasificaciones manuales nunca son
  sustituidas por datos de una importación Apollo.
- Cuando una sincronización de registros **guardados** de Apollo
  incluye un campo de país explícito y reconocido, el importador
  actualiza la clasificación en Harkat sin consumir nuevos créditos
  de búsqueda. Los datos de contactos o empresas no disponibles
  en Apollo permanecen sin identificar.

## Enviar por idioma y país
1. En la tabla, pulsa **Preparar campaña** junto al país e idioma,
   o abre el Centro de Comunicaciones y selecciona idioma y país.
2. Selecciona clientes, prospectos, perdidos o churn, según el
   objetivo; elige la categoría del aviso.
3. Redacta título, asunto y cuerpo **en el idioma seleccionado**.
   La plataforma no inventa traducciones ni convierte contenido sin
   que el propietario lo revise.
4. Guardar borrador no envía nada. Al prepararlo, Harkat calcula
   la audiencia completa, excluye duplicados, correos inválidos,
   cuentas archivadas y falta de permiso comercial, y selecciona
   hasta 100 contactos por campaña.
5. Tanto la preparación SQL como la validación anterior al envío
   exigen que el país e idioma actuales coincidan con la campaña y
   el snapshot del destinatario. Si cambian, el sistema excluye
   el correo y exige revisión antes de enviarlo.
6. Después de programar un lote de hasta 100, el propietario puede elegir
   **Crear lote 2 · siguientes hasta 100** desde el editor de campaña.
   El siguiente lote se guarda como **borrador**, nunca se programa automáticamente.
   Mantiene el mismo asunto, cuerpo, país, idioma y archivos privados con nuevas
   referencias CID para imágenes. Un índice único evita crear dos veces el mismo lote.
   La previsualización excluye las direcciones ya reservadas en lotes anteriores
   de la misma serie; la función SQL repite la comprobación dentro de una
   transacción bloqueada para evitar carreras.
7. Si ya no quedan destinatarios autorizados y no contactados en esa serie,
   no se crea otro lote. Para una comunicación nueva y diferente se crea
   otra campaña, con un identificador de serie distinto.
8. Programar es un acto separado del propietario. La cola enviará
   en tandas sujetas al cupo real de Resend, con comprobantes
   individuales, bloqueos y enlace de baja.

## Privacidad y datos actuales
El CRM existente no dispone de país ni idioma canónicos en
`crm_accounts` o `crm_contacts`. Por tanto, una tabla nueva
no significa que 2,362 empresas hayan sido clasificadas.
Los registros antiguos aparecerán como desconocidos hasta ser
completados manualmente o actualizados desde el campo explícito de
país de sus registros guardados en Apollo. La asignación de idioma
sugerida es editable; no es una deducción sobre el idioma personal
que utiliza cada contacto.

## QA
Se instaló `20261110213000_harkat_communication_geography_languages.sql`
únicamente en QA al crear este PR. Una prueba SQL con transacción
revertida verificó:
- clasificación individual MX/ES y US/EN;
- rechazo de un segundo contacto del idioma equivocado;
- prioridad de una corrección manual sobre Apollo;
- bloqueo de envío cuando cambia el país o idioma después de
  congelar destinatarios;
- sin correos reales ni mutaciones residuales.

La publicación de producción requiere compilación de la rama,
migración revisada y validación de permisos. No ejecutar
campañas reales durante QA.
