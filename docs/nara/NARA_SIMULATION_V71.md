# V71 — simulación determinista de tareas

Prototipo offline sobre el contrato V70. Observa el plan, su evaluación y la decisión aceptada; requiere inicio explícito, revisión vigente y pasos secuenciales. Catálogo cerrado de seis objetivos. Un recorrido por sesión; resultados hipotéticos definidos por el escenario indicado por el solicitante, no por observaciones reales. Obstáculo, cancelación, sustitución, cambio de revisión o fallo de protocolo interrumpen el recorrido. Sin ejecutor, herramientas externas, permisos ni acciones reales. No añade rutas ni pantallas públicas.

17/17 comprobaciones de contrato ejecutadas en aislado JavaScript con fixture sintético de V70. No equivalen a integración con la cadena real V21–V70. Suite Node preparada, no ejecutada en este turno. Acumulado histórico: 1002/1007 comprobaciones de naturaleza heterogénea, no exactitud ni certificación. Pendiente integración nativa, autenticación, límites distribuidos, evaluación independiente y pruebas de todos los objetivos. No demuestra conciencia.

Reproducir: `node --test tests/nara-simulation-v71.test.mjs`.
