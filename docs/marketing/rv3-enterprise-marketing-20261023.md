# Garciloga · Marketing RV-3 (talento interno e integraciones)

Corte: 23 octubre 2026. Rama `ccr-72b1c6b9-92b151`. **Preparado, sin desplegar.** Ninguna pieza se publica ni se envía desde esta entrega.

## Cómo sale en la web (automático)

La copia vive en `lib/enterprise-showcase.ts` y depende de los interruptores del entorno:

| Interruptor encendido | `/companies` (disponible) | `/roadmap` (próximamente) | Novedades (`/news`) |
|---|---|---|---|
| ninguno | — | los 9 bloques | — |
| `GARCILOGA_TALENT_CORE_ENABLED` | Formación obligatoria, Agenda, Proyectos internos, Skill Passport, Avisos Slack/Teams | SCIM, webhooks, BambooHR/HubSpot, SSO | «Desarrollo del talento interno para organizaciones» |
| + `GARCILOGA_INTEGRATIONS_ENABLED` (+ clave) | + SCIM, Webhooks firmados, BambooHR y HubSpot | SSO | + «SCIM, webhooks firmados, BambooHR y HubSpot» |
| + `GARCILOGA_SSO_ENABLED` | + SSO | — | + «Inicio de sesión único para empresas» |

`/companies` se genera en la compilación: el cambio aparece con el despliegue que activa los interruptores (en Vercel, cambiar variables exige redesplegar). `/roadmap` y `/news` se leen en cada solicitud. Textos en ES/EN/PT/FR.

## Mensajes clave

- **Para RR. HH. y L&D:** formación obligatoria por rol con cobertura del equipo, agenda sin choques de horario y proyectos internos voluntarios con evaluación humana.
- **Para TI:** SCIM 2.0 con Okta, Entra ID, Google Workspace y JumpCloud; webhooks firmados; credenciales cifradas y revocables; SSO cuando esté activo.
- **Para personas colaboradoras:** Skill Passport que cada quien controla: elige qué compartir, con caducidad y revocación.

## Límites que la copia respeta

- Formación obligatoria **no** es certificación de cumplimiento legal.
- Proyectos internos **no** son bolsa de trabajo ni cambian puesto o sueldo.
- HubSpot recibe **solo socios** de Partner Academy, nunca empleados.
- SSO no se anuncia hasta que su interruptor esté encendido (requiere SAML en Supabase).
- Sin cifras de clientes, testimonios ni promesas de ahorro.

## Piezas para después de la activación verificada (borradores)

### LinkedIn

Desarrollar talento interno también es organizarlo. En Garciloga, las organizaciones ya pueden definir formación obligatoria por rol, programar sesiones sin choques de horario y abrir proyectos internos voluntarios con evaluación basada en evidencia. Cada persona decide qué compartir en su Skill Passport. Y para TI: altas y bajas con SCIM, webhooks firmados e integraciones con BambooHR y HubSpot. Conoce más en Para empresas.

### Facebook

¿Tu equipo necesita saber qué capacitaciones le tocan y cuándo? Garciloga suma formación obligatoria por rol, agenda de sesiones y proyectos internos para aprender haciendo. Disponible para organizaciones según su plan.

### Correo a cuentas empresariales

Asunto: Nuevas herramientas para desarrollar a tu equipo en Garciloga

Ya puedes definir formación obligatoria por rol, programar sesiones con cupo y publicar proyectos internos voluntarios. Si administras la cuenta, también puedes conectar tu proveedor de identidad (SCIM) y tus sistemas de RR. HH. o CRM desde Integraciones. Todo requiere tu autorización y se puede revocar en cualquier momento.

## Checklist de lanzamiento

1. Desplegar y aplicar migraciones; encender interruptores en preview y validar recorridos por rol.
2. Encender en producción y comprobar SHA, `/companies`, `/roadmap` y `/news` en los cuatro idiomas.
3. Publicar piezas solo después del paso 2 y registrar en Notion (Marketing y Roadmap).
