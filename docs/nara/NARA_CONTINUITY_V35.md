# Nara V35 — continuidad funcional offline

Integra la identidad V33, entorno V34 y memoria de hipótesis V25. Serializa checkpoints del mismo ámbito de sesión con linaje fijo, fecha y revisión; restaura sin renovar caducidades y exige una revisión mínima proporcionada por el llamador. Compara dos checkpoints del mismo linaje para identificar claves agregadas, retiradas, corregidas, renovadas o caducadas sin incluir los valores en la comparación. Una revisión idéntica no permite cambios de contexto distintos a caducidad. La vista integra identidad, resumen documental y cantidad de hipótesis activas; no es un estado mental subjetivo.

El linaje es fijo para esta implementación: no se implementa migración entre versiones incompatibles, ni se prueba continuidad de conciencia. El checkpoint contiene hipótesis booleanas y no se guarda automáticamente. La serialización no autentica ni cifra los datos; no impide falsificación por un atacante que controla los checkpoints o el piso de revisión. Requiere almacenamiento confiable, autenticación y control de concurrencia externos para producción. Sin acceso privado, permisos, acciones ni promoción.

28/28 comprobaciones ejecutadas en JS con funciones reales V17/V21/V25/V33/V34 y ocho artefactos históricos. Sesiones sintéticas, sin persistencia desplegada. Suite Node, verificación de fuentes actuales, banco completo V24, certificación independiente e integración productiva pendientes.

Reproducir: `node --test tests/nara-continuity-v35.test.mjs` y `node scripts/nara-continuity-v35-run.mjs`.
