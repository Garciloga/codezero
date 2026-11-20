# Evidencia de distribución — Bloque 1

Generado por `scripts/plan-layout-evidence.mjs` con destinos de ejemplo. Determinista; no usa red ni datos reales. **Precios aprobados (OWNER-APPROVAL-2026-11-20), aún no cobrables.**

## Plan × rol (planes propuestos activados en simulación)

| Caso | Estado | Menú | Ajustes |
|---|---|---|---|
| Free Empresa · owner | ready | Inicio → Personas → Asistencia → Time Off → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Free Empresa · manager | ready | Inicio → Personas → Asistencia → Time Off → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Free Empresa · employee | ready | Inicio → Personas → Asistencia → Time Off → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Free Empresa · guest | ready | Inicio → Ayuda | profile, appearance, language |
| Core · owner | ready | Inicio → Personas → Time Off → Asistencia → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Core · manager | ready | Inicio → Personas → Time Off → Asistencia → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Core · employee | ready | Inicio → Personas → Time Off → Asistencia → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Core · guest | ready | Inicio → Ayuda | profile, appearance, language |
| Workforce · owner | ready | Inicio → Asistencia → Time Off → Personas → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Workforce · manager | ready | Inicio → Asistencia → Time Off → Personas → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Workforce · employee | ready | Inicio → Asistencia → Time Off → Personas → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Workforce · guest | ready | Inicio → Ayuda | profile, appearance, language |
| Growth · owner | ready | Inicio → Prisma → Academia → Evaluaciones → Asistencia → Time Off → Analytics → Talent → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Growth · manager | ready | Inicio → Prisma → Academia → Evaluaciones → Asistencia → Time Off → Analytics → Talent → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Growth · employee | ready | Inicio → Prisma → Academia → Evaluaciones → Asistencia → Time Off → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Growth · guest | ready | Inicio → Ayuda | profile, appearance, language |
| Complete 360° · owner | ready | Inicio → Asistencia → Time Off → Evaluaciones → Prisma → Academia → Analytics → Talent → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Complete 360° · manager | ready | Inicio → Asistencia → Time Off → Evaluaciones → Prisma → Academia → Analytics → Talent → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Complete 360° · employee | ready | Inicio → Asistencia → Time Off → Evaluaciones → Prisma → Academia → Personas → Habilidades → Carrera → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Complete 360° · guest | ready | Inicio → Ayuda | profile, appearance, language |

## Estados y casos límite

| Caso | Estado | Menú | Ajustes |
|---|---|---|---|
| Contrato vigente (pro) · owner | ready | Inicio → Personas → Asistencia → Time Off → Evaluaciones → Academia → Prisma → Habilidades → Carrera → Analytics → Talent → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Contrato vigente (pro) · employee | ready | Inicio → Personas → Asistencia → Time Off → Evaluaciones → Academia → Prisma → Habilidades → Carrera → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Plan propuesto sin activar (core) · owner | ready | Inicio → Personas → Asistencia → Time Off → Evaluaciones → Academia → Prisma → Habilidades → Carrera → Analytics → Talent → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Contrato no verificable · owner | unverified | Inicio → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Contrato vencido · owner | expired | Inicio → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Workforce · employee sin seat | ready | Inicio → Ayuda → Mi plan y mis módulos | profile, appearance, language |
| Workforce · Clock In apagado por flag | ready | Inicio → Time Off → Personas → Evaluaciones → Prisma → Ayuda → Mi plan y mis módulos → Ajustes | organization, roles_permissions, seats, billing, modules, appearance, language |
| Sesión sin resolver | loading | — |  |

Nunca aparecen: Administrar Garciloga (`/admin`), Finanzas internas (`/talent/finance`) ni Screening (sin UI publicada).

## Cotización simulada (10 seats)

| Plan | Anual: total con IVA | Mensual: total con IVA |
|---|---:|---:|
| Core | $2,644.80 | $290.00 |
| Workforce | $4,036.80 | $452.40 |
| Growth | $6,264.00 | $684.40 |
| Complete 360° | $8,212.80 | $916.40 |
