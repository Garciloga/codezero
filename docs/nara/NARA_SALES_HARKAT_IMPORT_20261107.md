# Nara Sales · Importación Harkat de prospectos públicos (7 nov 2026)

## Estado confirmado en Supabase producción

Se escribieron y rele-yeron en `public.crm_accounts` y `public.crm_contacts` **11 empresas y 30 registros** (29 correos corporativos publicados y 1 número empresarial). Fuente `outbound`, etapa `lead`, sin precio esperado ni acuerdos ni acreditación de opt-in. Estos datos están actualmente en **Harkat CRM**, no en la vista de Nara Sales hasta despliegue de `/admin/nara-sales`.

| Empresa | Registros | Correos | Fuente principal |
| --- | ---: | ---: | --- |
| KENSA Logistics | 6 | 6 | https://www.kensalogistics.com/contacto |
| Crossmotion Logistics | 5 | 5 | https://www.wcaprojects.com/Pressroom/Details/23220 , https://www.dirind.com/dsi/logistica-distribucion1.html , https://es.linkedin.com/posts/crossmotionlogistics_crossmotion-forwarder-logistics-activity-7217227696135647235-DqZB |
| Oceamar | 3 | 3 | https://apicampeche.com.mx/isla-del-carmen-4/ , https://es.linkedin.com/posts/oceamar-specialized-logistics-services_conf%C3%ADa-en-nuestra-experiencia-para-llegar-activity-7142602455518707712-0sa2 |
| Multi Logistics | 1 | 1 | https://mlti.com.mx/contacto/ |
| Motiva Contact Centers | 1 | 0 | https://motivacc.com/contact/ |
| Hessen Logistics | 3 | 3 | https://www.hessen.com/contacto.php?dat=800 , https://new.capim.com.mx/participantes/22 |
| Voccare | 3 | 3 | https://voccare.global/contacto/ , https://voccare.global/nosotros/ |
| GT+logistics | 1 | 1 | https://nosotros.oem.com.mx/wp-content/uploads/2024/02/INDUSTRIAL-2023.pdf |
| R.H. Shipping & Chartering | 3 | 3 | https://directorioproveedores.yucatan.gob.mx/pdf_view/157/ , https://new.capim.com.mx/participantes/22 |
| NGX Networks | 2 | 2 | https://www.ngxnetworks.com/contactanos/ |
| Neocenter | 2 | 2 | https://my.cuesystem.com/websites/cuesystem/contacts.aspx , https://sfo3.digitaloceanspaces.com/infochannelvideostream/Anuario%202024/SEGURIDAD.pdf |

**Reconciliación:** `codezero` Supabase `kwfzhpapvpdatdfwhouf`: consulta de read-back de las cuentas `source='outbound' and stage='lead'` produjo 11 empresas / 30 registros / 29 correos / 1 teléfono. Dos registros CRM anteriores de `Ikenianos` y `SAE` permanecieron intactos. Se anotó fuente web y `outreach_enabled=false` en actividades asociadas.

**No se hicieron:** pagos o créditos Apollo; compras de dominios; altas de correos en Apollo; mensajes; inclusión en secuencias; correo masivo; cambios de planes; sincronización automática Apollo→Garciloga.

## Restricciones reales

- Apollo Free bloquea `mixed_people/api_search` y `agents/task`; `apollo_contacts_search` devolvió cero contactos guardados. No es posible extraer la base de personas de Apollo vía conector a costo cero.
- Son **canales públicos profesionales**, no 23 interlocutores decisores: solo unos pocos son personas nominadas, otros son buzones regionales/genéricos y un teléfono de central. No se han comprobado rebotes, cargos actuales, derecho de contacto ni exclusiones.
- No se asume consentimiento ni autorización para prospección a partir de aparecer en un sitio web. Respetar solicitudes de baja/no contacto y política de privacidad.
- No se usaron datos privados, móviles personales ni correos inferidos a partir de nombres.
- La pantalla `/admin/nara-sales` es **solo lectura, propiedad del owner** y consulta directamente Harkat. No expone estos datos a clientes ni permite enviar correos. Su código está en PR #642 y NO se considera activo en producción hasta que se despliegue y compruebe.

## Pendientes

1. Revisar el resultado de preview de Vercel para `85467bd8fb3f01200001e852ef8792f14c92498b`.
2. Integrar/deplegar el panel privado, validar usuario owner autenticado y que no sea visible desde rol externo.
3. Construir importación auditable consentida (idempotencia por dominio+email, opt-outs, fuente individual por contacto).
4. Continuar discovery sin costo a partir de fuentes permitidas; clasificar empresas, destinatarios y relevancia antes de activar.
5. Revisar horario `America/Los_Angeles` actualmente configurado como base Apollo (con `use_contacts_time_zone=true`), ajustar al horario México cuando corresponda.


## Ampliación de prospección (mismo día, segundo lote)

Tras investigación en páginas oficiales, se añadieron **18 empresas nuevas y 29 correos empresariales**. Comprobación SQL del estado actual: **29 empresas, 59 registros, 58 correos y 1 teléfono** en CRM source='outbound', stage='lead'. Esta cifra reemplaza al subtotal anterior de 11 empresas/30 registros.

| Empresa incorporada | Correos | Fuente empresarial |
| --- | ---: | --- |
| Grupo PIASA | 4 | https://grupopiasa.com.mx/contacto/ |
| Dulcería Ragón | 5 | https://ragon.com.mx/pages/contacto |
| Logística Operativa | 1 | https://logisticaoperativa.com.mx/contacto/ |
| Bonanza Logistics | 3 | https://bonanzalogistics.com.mx/contacto/ |
| Logística SIEC | 2 | https://logisticasiec.mx/contacto/ |
| CBA Logistics | 1 | https://cbalogistics.com.mx/contacto/ |
| APRO Logistics | 1 | https://www.aprologistics.com/contacto.php |
| Trust Logistics | 1 | https://trustlogistics.com.mx/contacto/ |
| Transmodal | 2 | https://www.transmodal.com.mx/contacto |
| Logistify | 1 | https://www.logistify.com.mx/contacto/ |
| Felana Logistics | 1 | https://www.felana.com.mx/contacto/ |
| Call Services | 1 | https://callservices.com.mx/services/ |
| Core Voice | 1 | https://corevoice.com.mx/ |
| Crea CC | 1 | https://creacc.com.mx/ |
| Leance Logistics & Customs | 1 | https://leance.com.mx/ |
| INTENEG | 1 | https://www.inteneg.mx/index.php |
| Logistar | 1 | https://logistar.mx/contacto/ |
| BPO Contact Center | 1 | https://www.bpocc.com.mx/ |

El origen web y el correo exacto se registraron en `crm_activities.metadata` con banderas `email_verified:false`, `person_qualified:false` y `outreach_enabled:false`. Se revisó deduplicación por cuenta (nombre normalizado) y por email dentro de la cuenta. Los datos son buzones de negocio publicados, **no** correos verificados en cuanto a entrega, aceptación de marketing, ni personas compradoras. La prioridad alta corresponde a los canales específicamente de RH, Operaciones y Dirección; los de ventas, administración general y marketing requieren encontrar a la persona adecuada.

En Vercel, la Preview para el commit `85467bd8fb3f01200001e852ef8792f14c92498b` terminó `READY`. No garantiza despliegue productivo ni prueba autenticada de permisos.
