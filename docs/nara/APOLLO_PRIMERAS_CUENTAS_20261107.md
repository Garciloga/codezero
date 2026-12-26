# Nara Sales Autopilot — primeras cuentas objetivo (7 nov 2026)

## Alcance y operación real

Esta investigación usa búsquedas gratuitas **de organizaciones** en Apollo, más validación pública. Se guardaron cinco **cuentas empresariales** en Apollo; son registros de empresa, **no contactos personales**, leads con correo verificado, ni clientes. No se gastaron créditos de enriquecimiento ni se enviaron mensajes.

- Secuencia preparada: `Garciloga | Empresas México — Piloto comercial` (`6aeed39be0e590000cf67ccb`), **inactiva**, tres correos, 3 días entre pasos, máximo 5 envíos/día. Las tres plantillas siguen `to_be_reviewed`.
- Remitente conectado: `codesceroofficial@gmail.com` (no es una dirección `@garciloga.com`).
- Horario Apollo: `Normal Business Hours`, zona base `America/Los_Angeles`; `use_contacts_time_zone=true`. Verificar en UI horario efectivo `America/Mexico_City` y reglas de otros estados antes de habilitar envíos.
- No existe todavía integración live Apollo → Harkat ni sincronización de respuestas. El núcleo de conciliación del PR #642 es puro/solo lectura.
- La lista de **contactos** `Garciloga | Prospección México — Piloto 7 días` sigue vacía. Los registros siguientes son **accounts**, no contactos enrolados.

## Cinco empresas guardadas en Apollo

| Prioridad | Empresa / dominio | Apollo account ID | Validación y supuesto de encaje | Próximo contacto deseado |
| --- | --- | --- | --- | --- |
| A | Multi Logistics · mltilogistics.mx | `6aeed4aa8d3f28000c4e2590` | Empresa logística de Monterrey, 51–200 empleados; operaciones 24/7. Potencial Time Tracking, turnos, liderazgo y formación. [Fuente](https://mx.linkedin.com/company/multilogistics-mx) | RH / Dirección de Operaciones |
| A | Motiva Contact Centers · motivacc.com | `6aeed4abcae2dc0010886b4f` | Operador de atención/soporte en Tijuana; tamaño publicado 51–200. Alto encaje con Customer Support, Tech Support y Prisma. [Fuente](https://mx.linkedin.com/company/motiva-contact-centers) | RH / Dirección de Operaciones |
| A | Crossmotion Logistics · crossmotion.com.mx | `6aeed4ad0223b1001810bafc` | Logística, carga, almacenaje y distribución en León; LinkedIn 51–200. Encaje: control de jornada y coordinación de equipos. [Fuente](https://mx.linkedin.com/company/crossmotionlogistics) | RH / Operaciones |
| B | Oceamar Specialized Logistics Services · oceamar.com.mx | `6aeed4ae914a980014d9bf5f` | Operaciones marítimas y 24/7 en Campeche, tamaño LinkedIn 11–50; **no se ha comprobado que supere 20 empleados**. [Fuente](https://www.linkedin.com/company/oceamar-specialized-logistics-services) | RH / Gerencia operativa |
| B | KENSA Logistics · kensalogistics.com | `6aeed4b0140ade001420cbe0` | Servicios logísticos en diversas ciudades mexicanas, pero **dotación no corroborada**. [Fuente](https://www.kensalogistics.com/) | RH / Operaciones |

## Discriminación y seguridad

- Se descartaron del primer corte **Voxcentrix** y **CINLAT** por publicaciones de tamaño 201–500; se priorizan 20–200. Esto no significa que sean inadecuadas para otras campañas futuras.
- Excluir medios, directorios, proveedores de software y competidores cuando no exista una necesidad comercial demostrable.
- No usar correos inventados, no inferir que el responsable indicado sea una persona identificada o que aceptó prospección.
- Antes de crear/enrolar personas: verificar puesto vigente, pertinencia, calidad y base legal del contacto; comprobar bajas/supresiones, listas duplicadas, frecuencia, horarios, política del proveedor y autorización de uso. No comprar créditos sin autorización explícita.
- Apollo **Free** bloqueó el agente `apollo_agent_find_prospects`; `apollo_organizations_lookup` funcionó gratuitamente. La búsqueda de personas no está certificada con esa cuenta. La conexión de ChatGPT con Apollo no otorga tokens al backend de Garciloga.
- No se comprobó ausencia de cuentas empresariales preexistentes antes de crear estos cinco registros (el conector no expuso un endpoint de búsqueda de cuentas guardadas), por lo que se requiere conciliación antes de nuevas altas.

## Segmentos y propuesta de contacto

**Logística:** presentar operación de asistencia/tiempo/ausencias, desarrollo por competencias, organización y responsables; posicionar Prisma como simulación de decisiones y entrenamiento por puesto según relevancia.

**Contact center:** presentar capacitación en Customer Support, Tech Support, Customer Success y liderazgo; situaciones simuladas Prisma para ejercitar criterios y diálogo; registro de asistencia/horarios como segundo eje.

Nueve programas de formación publicados (no confundir con 16 posiciones de Prisma aún bajo QA): Customer Success, Onboarding Specialist, Account Manager, Customer Support, Tech Support, Key Account Manager, Product Specialist, Project Manager y Managers/Team Leads.

## Próximo bloque técnico

1. Confirmar el horario efectivo de entrega y aprobación de las plantillas **antes** de activar la secuencia.
2. Obtener personas de RH/Operaciones sin comprar créditos, cuando lo permita el plan; no suponer datos de contacto que Apollo oculta.
3. Integrar read-only `crm_accounts` / `crm_contacts` de Harkat con deduplicación transaccional, supresiones y auditoría antes de cualquier escritura o sincronización.
4. Crear una bandeja de respuestas y detener seguimiento al recibir respuesta o baja; el botón de activar continúa sin tocar.

**Sin envío, sin activación, sin compra, sin cambios de producción.**
