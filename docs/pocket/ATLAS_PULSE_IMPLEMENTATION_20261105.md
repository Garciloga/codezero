# Garciloga Pocket · Atlas + Pulse · Implementación y validación

## Objetivo visual aprobado

Pocket es una experiencia móvil y no una copia estrecha de escritorio. Conserva identidad verde Garciloga, transparencias discretas, contraste en temas claro/oscuro y botones reconocibles. Sus dos acciones prioritarias son **Clock In con contador real** y **Solicitar ausencia**.

### Rutas del frente

| Pantalla | Ruta | Fuente de verdad |
| --- | --- | --- |
| Inicio Pocket | `/mobile` | Sesión y organización seleccionada |
| Mi jornada | `/mobile/jornada` | `InicioTimeClock` → sistemas de asistencia |
| Módulos | `/mobile/modulos` | Catálogo visual con validación de capacidades en servidor |
| Time Off (desde Pocket) | `/asistencia/ausencias?empresa=<uuid>&origen=pocket` | `asistenciaContext`, APIs `/api/v1/leave/*` |

## Contrato de permisos

`readPocketWorkforceAccess` interpreta en el servidor el contexto de la organización activa:
- Sin empresa/entitlement válido/role RPC: sin acceso empresarial; nunca asumir habilitación.
- `paidTimeTracking`: la empresa tiene Time Tracking y existe una identidad de miembro autorizada.
- `canRequestTimeOff`: existe una ficha de empleado en `tt_my_context`; el backend comprueba de nuevo política asignada, saldo, fechas, rol y jurisdicción al solicitar.
- `canManageTimeOff`: owner/admin con Time Tracking; puede entrar a la configuración aunque no tenga ficha de empleado.
- Enlace Pocket de ausencias: requiere coincidencia exacta de `empresa` con el contexto autorizado, sin fallback a otro tenant.

Los permisos de presentación **no autorizan escrituras**. No se altera el libro mayor de ausencias, sus aprobaciones, la conciliación ni la nómina. Documentos laborales no se enlaza hasta tener activación verificada.

## Comportamiento esperado

1. Clock In muestra marcas y cronómetro reales. Si el servicio no responde, se comunica indisponibilidad sin cifras simuladas.
2. La solicitud de ausencias está debajo del contador. Un empleado habilitado entra al formulario real; un administrador sin ficha ve gestión; un usuario sin acceso recibe explicación.
3. La pestaña Módulos filtra por texto y categoría sin revelar funciones protegidas. Los enlaces autorizados llevan a sus rutas existentes.
4. En Classic se conserva su navegación. En Pocket se ofrecen Inicio, Jornada, Módulos, Perfil y el espacio de Soporte existente. Nara sigue tras su bandera de lanzamiento.
5. La pantalla de ausencias adapta saldos y formulario a anchuras estrechas, sin modificar cálculos ni lógica de negocio.

## Pendiente de verificación antes de marcar listo

- [ ] Ejecutar `npm run typecheck`.
- [ ] Ejecutar `npm run test:pocket` y pruebas del catálogo/navegación.
- [ ] Ejecutar `npm run build` y conservar evidencia del commit exacto.
- [ ] Comprobar las migraciones de Time Off requeridas en el entorno objetivo; evitar publicar un formulario cuyo backend no exista.
- [ ] QA manual de empleado activo, empleado sin ficha, owner/admin y usuario sin licencia en al menos dos empresas.
- [ ] QA móvil a 320, 360, 390, 430 px, modo claro y oscuro, Android instalado y navegador móvil, con foco visible y teclado abierto.
- [ ] Probar Clock In → descanso → reanudar → Clock Out con sesión real y reconexión; no aceptar estado READY como evidencia de los flujos.
- [ ] Probar solicitud → previa de saldo → envío → aprobación → consulta de historial, sin E2E bloqueante si aún no está disponible.
- [ ] Verificar que no exista sustitución silenciosa de empresa con `origen=pocket`.
- [ ] Evaluar el catálogo Enterprise Modular para futuras contrataciones sin inventar derechos o habilitar módulos pendientes.

La branch de Pocket permanece en revisión hasta tener evidencias de compilación e integración. Ningún resultado de QA o despliegue de producción se infiere del código por sí solo.

## Actualización · consistencia visual y seguridad del Clock In

- El reloj reutilizado acepta `strictOrganization` en Pocket, sin alterar su comportamiento clásico. Si hay una empresa elegida, nunca sustituye su reloj por el de otra organización Free. Si no hay empresa seleccionada y existe una única Free activa, permite ese reloj; si hay varias, muestra indisponibilidad sin asumir ninguna.
- El fondo del reloj utiliza variables de contraste propias (verde profundo, acento menta y texto legible) tanto con los botones primarios como con los secundarios.
- Después del acceso principal a Time Off, el empleado con ficha vinculada ve una tarjeta read-only de vacaciones y solicitudes pendientes. Los números proceden de `/api/v1/leave/policies`, `balance` y `requests`, autenticados y filtrados en el servidor. No se escriben transacciones y no se cuentan políticas sin asignación.
- La tarjeta cancela sus peticiones al cambiar la organización o desmontarse, comunica errores y nunca inventa tiempos ni saldos.
- Se añadió un caso de prueba para renderizar la navegación Pocket y otros contratos para impedir fallbacks entre empresas.


## Actualización · flujo directo de ausencias y aislamiento de estado

- En Pocket, **Solicitar ausencia** abre `/asistencia/ausencias?empresa=<uuid>&origen=pocket#leave-new-title`, con el formulario real y su simulación de saldo. El catálogo `Time Off` sigue ofreciendo la vista general, sin forzar el formulario.
- Dentro de Time Off aparecen atajos a saldos, nueva solicitud e historial; son anclas sobre secciones que ya existían y no reemplazan políticas, auditoría, ledger ni aprobaciones.
- La tarjeta de resumen de vacaciones tiene `key={organizationId}` para reiniciarse por empresa sin mostrar brevemente valores previos durante un cambio de contexto.
- Cuando hay varias políticas de vacaciones, no suma saldos de diferentes unidades o jurisdicciones: presenta el aviso **Ver mis saldos** para consultarlas por separado.
- Los casos de contrato de Pocket validan anclas de navegación, reinicio por tenant y la ausencia de agregaciones ficticias.
