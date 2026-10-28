# Contratos de presentación para el maestro 4 (índice integrado)

Fuentes de verdad, verificadas por pruebas en cada rama:

- Competencias: `lib/detroid/presentation-contracts.ts` → `COMPETENCY_PRESENTATION_CONTRACTS` (10 salidas).
- Corporativo: `lib/detroid/enterprise/presentation-contracts.ts` → `ENTERPRISE_PRESENTATION_CONTRACTS` (6 salidas).
- Solo en esta rama de integración: `detroid.enterprise.team-recommendations/v2` (`enrichTeamRecommendations`), que agrega `competencyKeys` desde `detroid.competencies.catalog-port/v1`. Son contexto formativo, nunca evidencia.

## Reglas comunes para cualquier pantalla

1. `suppressed` significa "datos insuficientes para proteger la privacidad", nunca 0 %, cero ni error.
2. Nada aquí es una evaluación laboral, certificación ni ranking. Las simulaciones son ficticias.
3. Una señal candidata nunca se muestra como competencia verificada; lo verificado lleva su procedencia (fuente y revisión humana).
4. Lo que devuelven las vías de servidor (`detroid_service_*`) son datos crudos: no se envían al navegador. Solo se muestran las salidas listadas en estos índices.
5. Salidas sin versión (7 en total, marcadas en cada índice): acordar un campo de contrato antes de depender de ellas.
