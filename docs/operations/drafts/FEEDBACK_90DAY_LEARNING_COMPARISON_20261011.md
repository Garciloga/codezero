# Comparación de aprendizaje 90 días · fase protegida

## Objetivo
Extender el informe educativo post-evaluación con un plan voluntario 0/7/30/90 días y una comparación transparente de evidencias reales revisadas. Nunca inferir desempeño laboral o causalidad.

## Desarrollado
- Plan ahora, 7, 30 y 90 días en el componente actual del informe de ocho decisiones; ES/EN/PT/FR beta editorial.
- Motor puro `lib/assessment-90day-comparison.ts`: exige dos períodos independientes con al menos dos casos evaluados por un humano para cada competencia, sujetos al mismo usuario y organización; separación mínima de 90 días, revisión manager/admin, autonomía, ausencia de errores críticos y rubricas válidas 0 a 4.
- Si faltan evidencia, revisión o tiempo suficiente, devuelve estado explícito de no disponible, no sugiere debilidad ni atribuye cambios a la plataforma.
- Pruebas de calidad: evolución válida, aislamiento entre empresas, casos duplicados, no adelantar el día 90 y evidencia insuficiente.
- No se almacenan nuevas tablas ni datos, no se invoca IA, no se concede acceso ni se modifica puntuación ni certificados.

## NO desarrollado y NO se anuncia
- No se ha conectado este motor al historial productivo de Supabase; por tanto la vista actual indica que **no existe una comparación revisada disponible todavía**.
- No se crea línea base automática, no se envían recordatorios ni se obtiene consentimiento. No se agrega indicador de negocio ni reporte de impacto por equipos.
- SUG-43 diagnóstico inicial y la iniciativa de impacto manager mantienen sus propios requisitos y siguen en borrador.

## Alcance liberable bajo umbral de riesgo
Código protegido por `GARCILOGA_ASSESSMENT_FEEDBACK` OFF en el endpoint de evaluación, sin nueva ruta pública ni migración. Riesgo heurístico del código apagado 20–30%, sujeto a CI completa y revisión del diff; la comparación real de dos evaluaciones y la publicación general superan el umbral hasta tener evidencia multiempresa, privacidad y revisión humana.

## Integración
PR de origen sobre `release/garciloga-bajo-riesgo-20261011`, nunca merge separado a main. Un único lanzamiento junto a PR #51 y controles sobre el SHA consolidado. No habilitar variables de entorno en Vercel.
**QA de PR:** comprobar el commit completo sobre main mediante CI y Security; integrar después solamente en la rama del despliegue único. No activar la función al fusionar el código.
