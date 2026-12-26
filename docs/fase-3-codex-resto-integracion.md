# Rediseño fase 3 · Codex: Aprendizaje, Administración, Finanzas y Desarrollo (bloque 2)

Integra en una sola rama los 19 PRs de Codex que no entraron en el bloque de Equipos, empresas y CRM (#847).

## PRs integrados

| PR | Área |
| --- | --- |
| #787 | Talleres |
| #788 | Ruta de aprendizaje |
| #789 | Mentorías |
| #790 | Sesiones de práctica |
| #791 | Uso de la plataforma (admin) |
| #792 | Panel de administración |
| #793 | Lección |
| #794 | Examen y proyecto de nivel |
| #797 | Beta (admin) |
| #798 | Módulos de negocio (admin) |
| #799 | Dirección · módulos |
| #801 | Operación · archivos y monitoreo |
| #802 | Dirección · presupuestos |
| #804 | Dirección · finanzas |
| #807 | Dirección · clientes |
| #809 | One-on-one |
| #813 | Finanzas internas · alertas y Stripe |
| #815 | Finanzas internas |
| #817 | Borradores de práctica y progreso |

## Cómo se resolvieron los conflictos

Cinco PRs entraron sin conflictos. En los otros 14, `main` ya había migrado los mismos controles a `app/ui` (`Button`, `TextField`, `TextArea`, `Checkbox`, `RadioGroup`, `Select`, `DatePicker`). Se usó el mismo criterio del #847:

- Se conservan los controles de `app/ui` que ya están en `main`.
- Se agregan encima los cambios propios de Codex: módulos CSS, clases, contenedores y textos de encabezado.
- Se descartan los estilos en línea que Codex quitó y los botones nativos que `main` ya había reemplazado.
- Se eliminaron las importaciones duplicadas que dejaba el merge.

Casos revisados a mano:

- **Operación · archivos:** se restauró la estructura de las dos secciones (crear copias y copias disponibles).
- **Lección y examen:** `main` ya usa `RadioGroup` en tarjetas, así que el estilo `choice` de Codex ya no aplica. Se conservaron sus contenedores `options` y `question`.
- **One-on-one:** se conserva el `TextArea` de Codex en el borrador. El botón de copiar es `type="button"` para que no envíe el formulario.

## Ajustes en pruebas

- `tests/owner-phase2.test.mjs` exigía que cada importación relativa terminara en una extensión de código. Ahora también acepta la ruta exacta, porque `finanzas/page.tsx` importa su módulo CSS con su nombre completo.

## Verificación

- `npm run typecheck`: correcto.
- Pruebas de los 52 archivos con fallas de la suite, más las de las pantallas tocadas: 486 correctas y 70 fallidas, exactamente las mismas 70 que fallan en `main` (`66aeab9`). Esta rama no agrega fallas.
- `npm test` completo antes de incorporar el último `main`: 6,804 pruebas. La única falla nueva frente a `main` era la de importaciones relativas, ya corregida.
- `npm run build` completo con `prebuild`: correcto, 392 páginas generadas. Parte de las 70 fallas locales venían de que faltaba instalar `pdfkit` (agregado en el #781). Con las dependencias al día, las pruebas de exportación de asistencia del `prebuild` pasan.
- El CI de GitHub sigue sin arrancar por el problema de pagos o del límite de gasto de la cuenta.

## Sin verificar

- La revisión visual con sesión real por rol, en escritorio y en móvil.
