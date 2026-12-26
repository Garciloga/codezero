# Academia · correcciones de traducción y control técnico

26 octubre 2026. Incremento sobre el PR #261. Finanzas, correo e iOS continúan excluidos; no se cambia configuración de base, RLS o activación de Academia.

El inventario real `docs/garciloga30/TRANSLATION_REVIEW.csv` tiene **393 textos únicos**, cada uno con traducción EN/PT/FR: 1179 valores. Sustituye el conteo histórico de 331 para este inventario, sin afirmar que todo el contenido académico esté cubierto.

## Correcciones semánticas aplicadas

| ES | EN | PT | FR |
| --- | --- | --- | --- |
| Tu entrega | Your submission | Sua entrega | Votre travail remis |
| Competencias: | Skills: | Competências: | Compétences : |
| Responder | Answer | Responder | Répondre |
| Salir | Leave | Sair | Quitter |
| Rol | Role | Papel | Rôle |
| Buscar | Search | Buscar | Rechercher |

Se modificaron **16 valores** en seis catálogos server/extension; las traducciones correctas existentes se conservaron. «Tu entrega» ya no se interpreta como rendición; «Competencias» mantiene su sentido de habilidades, y las acciones dejan de aparecer como sustantivos o frases literales incorrectas.

El CSV se sincroniza con las correcciones y marca únicamente las celdas cambiadas como «Corrección semántica IA 2026-10-26; revisión nativa pendiente». No se rellenan como aprobadas las demás columnas editoriales.

## Control repetible

`node scripts/academy-translation-audit.mjs` valida columnas y unicidad del CSV, coincidencia con los catálogos y preservación de marcadores `{0}`, `{1}`, etc. El control actual pasa para 393 textos y 1179 traducciones. Declara siempre `nativeEditorialAccepted: false`.

Esto acredita consistencia técnica y corrige los errores identificados, no una revisión nativa completa ni resultados de pronunciación. No se activa voz, correo, cobros o módulos académicos.

## Bloqueos revisados

QA no permite SELECT anónimo sobre `levels`; usa una política para cuentas activas autenticadas. Por ello no se cambia el health check a una clave pública ni se relajan grants/RLS para ocultar su 503. La vista previa mantiene acceso administrativo deshabilitado. La lectura de anotaciones de los jobs fallidos de Actions no está disponible a través del conector actual; la causa no se atribuye a pagos ni al código sin evidencia.
