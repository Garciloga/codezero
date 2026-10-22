# Garciloga 360° · Posicionamiento institucional y Contacto (22/oct/2026)

## Decisión aprobada

- Marca: **Garciloga 360°**.
- Categoría inglesa visible: **Workforce Development & Skills Intelligence Suite**.
- Descripción: **Suite SaaS modular para desarrollar, evaluar y demostrar competencias profesionales, conectando la formación por puesto con las necesidades reales de personas, equipos y organizaciones.**
- Se modifica el copy y SEO de la portada, Sobre Garciloga, Para empresas y metadata global, sin prometer la disponibilidad de funciones no certificadas.

## Página pública Contacto

- **Correo:** `codescerooficial@gmail.com`.
- **WhatsApp Business:** `https://wa.me/525533881002`, reutilizando el número ya público en `/contact`. **El propietario confirmó el 22/oct/2026 que WhatsApp Business está activo en ese número.** Queda pendiente comprobar la apertura del enlace y atención desde un dispositivo real durante QA.
- **Tickets:** botón `Crear ticket` a `/help/tickets`; exige sesión y respeta los controles de autorización y RLS existentes.
- No presentar nombre completo, alias personal, razón fiscal, domicilio operativo ni enlace `tel:` en la página Contacto.
- No modifica la identificación del responsable exigida en avisos legales, políticas de privacidad, facturación u otros documentos reglamentarios.

## Alcance y criterios para el siguiente despliegue

1. [Confirmado por el propietario el 22/oct/2026] número oficial de WhatsApp Business +52 55 3388 1002. Falta validar clic real en dispositivo.
2. Ejecutar `node --test tests/brand-positioning-contact.test.mjs` y suite correspondiente, typecheck y build en SHA final.
3. Revisar copia y navegación de `/`, `/about`, `/companies`, `/contact` en ES; QA de traducciones EN/PT/FR según alcance habilitado.
4. Probar Contacto responsive a 320/360/390/412 px; accesibilidad y enlaces sin exposición de identidad.
5. Autenticado: probar `/help/tickets` → formulario real con su ambiente QA; anónimo: comprobar redirección a `/login`.
6. Validar legal y SEO (metadatos, OpenGraph) sin afirmaciones no sustentadas.
7. Integrar solo al release aprobado por el propietario. Mantener separado de Zona #76, `main`, Stripe Live y producción hasta aprobación.

**Estado:** código propuesto para próxima actualización, sin merge ni publicación productiva. Las aserciones estáticas preparadas no equivalen a pruebas E2E, validación de WhatsApp Business o build aprobados.
