# PRISMA 2.0 · Enterprise Intelligence Experience (demo privada)

## Las seis fases

1. **Gemelo empresarial:** fixture sintético reproducible de 120 perfiles, 12 líderes, 12 posiciones de muestra, 6 departamentos y 24 meses. Mariana Vega se conserva en Customer Success.
2. **Árbol avanzado:** atlas de 24 nodos del escenario público existente, con alternativas, efectos diferidos, reproducción y comparación inmediata usando el motor Detroid de producción. El resultado didáctico se refleja en habilidades ficticias posteriores.
3. **Suite conectada:** diez fichas de módulos comparten indicadores simulados; sus enlaces solo navegan dentro de la demo. No se consumen API empresariales reales.
4. **Misiones:** 15 retos y cinco etapas conectadas (diagnóstico, personas, decidir, desarrollar y revisar).
5. **Dirección:** vistas por rol visual, mapa de calor, historial de decisiones, bitácora temporal, comité, presupuesto hipotético, explicaciones y recomendaciones Nara predeterminadas.
6. **Enlaces privados:** el administrador elige enfoque y recorrido guiado al copiar un enlace firmado. Se añaden parámetros de presentación focus y modo sin modificar los permisos o la autenticación.

## Límites de seguridad
- El enlace sigue firmado por HMAC y se valida en el servidor con la RPC de caducidad/revocación.
- Las perspectivas son demostraciones visuales, no un sistema de concesión de permisos.
- No hay solicitudes fetch, mutaciones Supabase, cargos Stripe, correos, invitaciones ni lectura de registros laborales.
- Las decisiones y resultados nunca describen desempeño real de una persona. El árbol privado reutiliza exclusivamente un escenario público y ficticio.
- Los parámetros focus y modo son editables por el visitante; únicamente controlan dónde comienza el recorrido. No son permisos ni personalización persistida en la base de datos.
- Talent se ilustra como sourcing privado administrado por Garciloga, no como bolsa abierta de empleo.

## Validación
- Pruebas de modelo: npm run test:prisma2
- Pruebas E2E: npm run test:prisma2:e2e, con la variable GARCILOGA_DEMO_QA_URL establecida a un enlace firmado activo de QA bajo un deployment Preview permitido. Nunca adjuntar firmas, credenciales o URL completas en PR/logs.
- Matriz E2E: desktop Chrome, Pixel 7 y viewport 320px; recorrido, perfiles, mapa, misión, cambio de perspectiva, expiración/revocación y aislamiento.
- Gates: build y tests PASS en Preview; E2E verificado con SHA; revisión móvil y contraste; después merge a main y producción. Si E2E no se ejecutó o falló, registrarlo NOT RUN/FAIL y no declarar certificación.

## Pendiente en versiones posteriores
- Control persistente de permisos y módulos por enlace; requiere migración y pruebas de multitenancy.
- Nara conectada a una IA real dentro de la demo, evaluación 360 real, facturación o integración API con cuentas reales.
- La suite es una demostración comercial, no una fuente de decisiones automáticas sobre empleados.
