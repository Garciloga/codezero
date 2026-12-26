-- Garciloga: align existing public FAQ copy with verified product scope.
-- Prepared for review only. Do not apply remotely without explicit authorization.
-- Copy-only: no inserts, status changes, grants, RLS changes, or user data writes.
-- Match the reviewed old copy exactly: editorial drift or non-published rows stay untouched.
begin;

update public.support_faqs
set question = '¿Cuánto dura una ruta de aprendizaje?',
    answer = 'La dedicación depende del programa, las actividades y tu ritmo. Los temarios publicados describen su alcance; una estimación de horas no equivale a horas de video ni a una duración garantizada.'
where slug = 'horas-programa'
  and status = 'published'
  and question = '¿Las 316 horas son horas de video?'
  and answer = 'No. Son una estimación de ruta que incluye lectura, práctica, ejercicios, evaluaciones, proyectos y trabajo independiente.';

update public.support_faqs
set question = '¿Cuántos ejercicios hay por lección?',
    answer = 'El número y formato dependen del programa y la lección. Consulta las actividades de tu ruta publicada. Los conteos históricos de programación no describen todo el catálogo de Garciloga.'
where slug = 'ejercicios-por-leccion'
  and status = 'published'
  and question = '¿Cuántos ejercicios hay por lección?'
  and answer = 'Actualmente cada una de las 92 lecciones tiene 2 ejercicios formativos, para un total de 184 ejercicios.';

update public.support_faqs
set question = 'No recibo un correo de confirmación o recuperación, ¿qué hago?',
    answer = 'Revisa spam, la dirección registrada y el tiempo desde tu última solicitud. La entrega depende de la configuración y los límites del proveedor; no se confirma por la existencia del formulario. Si no llega, abre un ticket sin incluir contraseñas ni códigos de acceso.'
where slug = 'smtp-email'
  and status = 'published'
  and question = 'No recibo un correo de confirmación o recuperación, ¿qué hago?'
  and answer = 'El correo transaccional propio todavía está pendiente de dominio y SMTP. Mientras esa configuración no esté finalizada pueden existir limitaciones de entrega. Si el problema persiste, abre un ticket.';

update public.support_faqs
set question = '¿Cuántas preguntas tiene cada examen?',
    answer = 'Las evaluaciones y sus requisitos dependen del programa. Consulta las indicaciones del examen correspondiente; no generalices los conteos de la ruta original a todos los puestos.'
where slug = 'preguntas-examen'
  and status = 'published'
  and question = '¿Cuántas preguntas tiene cada examen?'
  and answer = 'Cada nivel tiene una evaluación de 5 preguntas. Se requiere un mínimo de 70 % para aprobar.';

update public.support_faqs
set question = '¿Obtengo un certificado?',
    answer = 'El certificado de formación requiere completar los contenidos, evaluaciones y proyectos exigidos por tu programa. Consulta sus requisitos en tu cuenta. No es un título oficial ni garantiza empleo o desempeño laboral.'
where slug = 'certificado'
  and status = 'published'
  and question = '¿Obtengo un certificado?'
  and answer = 'Al completar satisfactoriamente los 15 niveles se genera un certificado dentro de tu cuenta. No equivale a un título oficial ni garantiza resultados laborales.';

update public.support_faqs
set question = '¿Cómo contacto a soporte?',
    answer = 'Usa el Centro de ayuda de Garciloga y los canales que muestra. Si necesitas atención sobre tu cuenta, abre un ticket; puede requerir iniciar sesión. Para privacidad utiliza el contacto publicado y evita compartir credenciales.'
where slug = 'contacto-soporte'
  and status = 'published'
  and question = '¿Cómo contacto a soporte?'
  and answer = 'Puedes usar este Centro de ayuda y, si una FAQ no resuelve tu caso, abrir un ticket dentro de CodeZero. Para asuntos de privacidad también está disponible el correo de contacto publicado en la plataforma.';

update public.support_faqs
set question = '¿Cuánto cuesta emitir mi certificado?',
    answer = 'No se cobra una emisión adicional del certificado incluido en tu programa. Debes cumplir sus contenidos, evaluaciones y proyectos. Acredita formación de Garciloga, no un título oficial ni empleo garantizado.'
where slug = 'certificados-incluidos'
  and status = 'published'
  and question = '¿Cuánto cuesta emitir mi certificado?'
  and answer = 'No tiene cargo adicional. Debes completar el contenido disponible, aprobar el examen y cumplir los proyectos requeridos. El certificado acredita la formación de CodeZero, no un título oficial ni empleo garantizado.';

update public.support_faqs
set question = '¿Cómo contrato un equipo?',
    answer = 'Consulta Planes y Precios para las opciones actuales de formación y Enterprise. El flujo disponible depende de la modalidad, licencias y contrato; revisa importe, impuestos y condiciones antes de confirmar. Contacto atiende propuestas a la medida.'
where slug = 'equipo-checkout'
  and status = 'published'
  and question = '¿Cómo contrato un equipo?'
  and answer = 'Elige Starter o Pro por persona en Contratar por seats, con un mínimo de cinco usuarios. Stripe confirma el pago y crea la organización. El contacto se utiliza para propuestas Enterprise a la medida.';

update public.support_faqs
set question = '¿Cómo me entero de revisiones o respuestas?',
    answer = 'La campana de Avisos muestra actividad dentro de tu alcance. Puedes marcar avisos como leídos y ajustar preferencias. La entrega por correo o push depende de la configuración, el consentimiento y el proveedor; un aviso interno no acredita una entrega externa.'
where slug = 'avisos-sin-correo'
  and status = 'published'
  and question = '¿Cómo me entero de revisiones o respuestas?'
  and answer = 'La campana de Avisos muestra actividad dentro de tu alcance. Puedes marcar avisos como leídos y silenciar tipos desde Mi cuenta. El correo saliente propio sigue pendiente de dominio y configuración.';

update public.support_faqs
set question = '¿Pueden usar Garciloga personas menores de edad?',
    answer = 'Sí. Cuando corresponda deben contar con autorización y supervisión de su madre, padre o tutor legal. Las compras deben realizarse con autorización del adulto responsable y del titular del método de pago.'
where slug = 'menores'
  and status = 'published'
  and question = '¿Pueden usar CodeZero personas menores de edad?'
  and answer = 'Sí. Cuando corresponda deben contar con autorización y supervisión de su madre, padre o tutor legal. Las compras deben realizarse con autorización del adulto responsable y del titular del método de pago.';

commit;
