# Lote 6 · Desarrollo empresarial de personas · 23 de octubre de 2026

Onboarding 30-60-90 con hitos verificables, playbooks por puesto, kit del manager, carrera y empleabilidad. Todo se calcula con la práctica real de los Lotes 4 y 5.

La migración `20261023120000_people_development.sql` es aditiva: no contiene `drop` ni `delete`. Se aplicó en QA y en producción.

## 6.1 · Onboarding 30-60-90

Hay nueve hitos, tres por etapa. Cada uno se cumple de una de tres formas:
- **Automáticos (2):** se comprueban con la práctica de Formación por puesto hecha desde la compañía:
  - dos habilidades prioritarias dominadas;
  - todas las prioritarias dominadas.
- **Plan de desarrollo (1):** se cumple si existe un plan en la compañía. En QA esa tabla no existe, así que cuenta como «pendiente».
- **Manuales (6):** los confirma quien gestiona a la persona en la compañía (`can_manage`):
  - nadie puede confirmar sus propios hitos;
  - confirmar dos veces no duplica nada;
  - una confirmación se puede retirar sin borrarla, porque se guarda quién y cuándo la retiró;
  - cada cambio queda en `organization_audit_log`.

Tabla `onboarding_milestone_confirmations` (con RLS; cada persona lee solo sus filas). Funciones `set_onboarding_milestone` y `onboarding_state`, que solo puede ejecutar el servidor.

## 6.2 · Playbooks

Hay seis playbooks, uno por familia de puestos: soporte, éxito de cliente, ventas, operación, liderazgo e ingeniería. Los 16 puestos tienen uno. Cada playbook incluye:
- propósito;
- cuatro pasos;
- criterio de terminado;
- las habilidades del Lote 5 que aplica.

## 6.3 · Kit del manager

En `/teams/[organizationId]/onboarding`:
- agenda de 1:1;
- retroalimentación con situación, comportamiento, impacto y siguiente paso;
- guía del plan de desarrollo;
- preguntas para las revisiones de 30, 60 y 90 días.

La misma página muestra el onboarding de cada persona visible. Los botones para confirmar o retirar hitos solo aparecen a quien la gestiona.

## 6.4 · Carrera

Cada puesto tiene uno o dos siguientes puestos posibles. La brecha son las habilidades prioritarias del siguiente puesto que la persona todavía no domina.

## 6.5 · Empleabilidad

Lista solo evidencia comprobable: habilidades dominadas, laboratorios dominados e hitos cumplidos. Se presenta como práctica calificada, no como certificación ni experiencia laboral, y enlaza al kit de empleabilidad existente.

## 6.6 · Medición

- **Persona:** `/growth` (Desarrollo profesional) reúne onboarding, playbook, carrera y empleabilidad. Si la persona pertenece a varias compañías, puede elegir cuál ver.
- **Compañía:** página de onboarding del equipo. Hay enlaces desde el panel del equipo y desde Formación por puesto.
- **Centro de mando:** nueva métrica «Hitos de onboarding confirmados 30 días».
- **Inventario DAT-01:** la tabla nueva quedó clasificada.

## Validación

- TypeScript y `next build` correctos.
- 6 pruebas nuevas.
- `scripts/people-development-db-check.mjs` en PGlite: 7 verificaciones PASS. Cubren idempotencia, auditoría, la prohibición de confirmar los propios hitos, el retiro conservando el historial, el estado de equipo y el personal, el plan opcional y RLS.
- Permisos comprobados en producción.
- Suite completa: 788/793. Las 5 fallas ya existían en `main`.

## Límites

- Los hitos no tienen fechas automáticas, porque la membresía no guarda la fecha de ingreso. Se miden por etapa.
- La prueba integral autenticada queda para el cierre.

## Reversión

Revertir el commit de aplicación. La tabla y las funciones pueden quedarse sin uso.
