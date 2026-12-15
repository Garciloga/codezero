# Nara 0.4 · Laboratorio de conversaciones sintéticas

Banco repetible de **22 escenarios** de entrenamiento sin conversaciones reales. Evalúa reglas actuales de enrutamiento, acceso a artículos ya verificados, consulta de estado, rechazo preventivo de detalles sensibles y abstención cuando no existe conocimiento suficiente.

Ejecutar: `node scripts/nara-learning-lab.mjs` para reporte JSON (exit 1 si falla) y `node --test tests/nara-learning-lab.test.mjs`.

**El porcentaje de este banco NO equivale a precisión real con usuarios** y no demuestra capacidades de IA generativa. Los escenarios son sintéticos y pueden tener sesgos. Próximos pasos: revisar errores, ampliar corpus con casos anonimizados validados, pruebas QA autenticadas, revisión multidioma y visual Android/PC.

Sin migraciones, proveedores IA, llamadas de red, datos privados ni despliegue a producción. Las decisiones de ticket siguen siendo humanas.
