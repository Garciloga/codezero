# Nara — extractos pendientes de revisión

Estado: **pendiente**. No hay aprobación humana, publicación ni entrenamiento automático.

Corpus: `b764f6f68b32eca9ef700ca1d2808f6de3308dd084f31d776bf51a616f5dddb0`
Pesos de referencia: `aecfa3d4e135191aea0d46059fd3260a1a7ae4ad92eefbca99b4cccac63b05c4`
Pesos del suplemento: `28b0356d1975a34b562b65d93ea141ec854b3faf79f881068db655f0d67f8ac3`

Casos: 9; sin respuesta: 0; extractos alternativos: 9.

Las FAQ anotadas son referencia de evaluación; no son respuestas emitidas por el modelo. Las líneas corresponden al texto público local, no al HTML del sitio desplegado.

Ranker de FAQ experimental: faq-pair-features-v2 · pesos `166d04d486247b59d7b6bedd80467b4320cf8d821ccc8586e57391104b861379`

## Revisión técnica del autor

Casos evaluados por Codex: 9; alternativas respaldadas: 4; reemplazos propuestos: 5.
Revisión independiente y aprobación del propietario: pendientes. Las propuestas no modifican respuestas ni etiquetas.

## ¿Desde qué pantalla puedo registrar la entrada de mi jornada?

ID: `69c79628d62188115b84621893c8ee607cec4cbd498812f6f37035484e15c289` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Registra tu jornada desde Asistencia, corrige un registro olvidado y consulta tu historial.

Fuente: https://garciloga.com/guias/registrar-asistencia · líneas 2–2 · ubicación: guide_summary
Hash de página: `b969eaa45f43c80b69c1c67f2c23dc1c99eab5b7baa8073388d7d40c5b719712`

**FAQ anotada — referencia para revisar:** ¿Cómo checo mi entrada?

> Abre Asistencia desde tu celular o computadora y pulsa «Registrar entrada». Si tu empresa pide escanear un QR para checar, escanea el QR de tu oficina, activa la ubicación o conéctate a la Wi‑Fi autorizada.

Fuente: https://garciloga.com/guias/registrar-asistencia · FAQ 0 · líneas 4–4
Hash de página: `b969eaa45f43c80b69c1c67f2c23dc1c99eab5b7baa8073388d7d40c5b719712`

**Evaluación técnica de Codex (no independiente):** supported_alternative

Responde la ubicación pedida: Asistencia. La pantalla de asistencia contiene Registrar entrada; la pregunta no exige el procedimiento completo.

**Recomendación:** conservar el extracto actual; aprobación del propietario pendiente.

Código: `app/asistencia/checada.tsx:134` · hash `d5fbc71cfbb6afd6dce3905c57f7bd43711711c0fd02289c5e15e7b0c721e46b`

>             onClick={() =&gt; punch("CLOCK_IN")}&gt;Registrar entrada&lt;/button&gt;}

## ¿Dónde encuentro las carpetas de documentos que me compartieron?

ID: `8a37a957955cb879cbe9595ef5ee56ea02b2c4fc9934ff0146e7c241dec267b7` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Encuentra tus documentos laborales, sube archivos y revisa lo que comparte tu empresa.

Fuente: https://garciloga.com/guias/mis-documentos · líneas 2–2 · ubicación: guide_summary
Hash de página: `ed8bc1cc4ce98560d745001932b948eb617e7d51433ecd421df342aeed5d15cc`

**FAQ anotada — referencia para revisar:** ¿Dónde están mis documentos?

> En la sección Documentos, dentro de tu carpeta y las carpetas que tu empresa compartió contigo.

Fuente: https://garciloga.com/guias/mis-documentos · FAQ 0 · líneas 4–4
Hash de página: `ed8bc1cc4ce98560d745001932b948eb617e7d51433ecd421df342aeed5d15cc`

**Evaluación técnica de Codex (no independiente):** incomplete_answer

La respuesta describe los documentos pero no indica dónde abrirlos. La cita propuesta aporta sección y carpetas; el código muestra Mi archivero y navegación de carpetas.

**Reemplazo literal propuesto — no aplicado:**

> En la sección Documentos, dentro de tu carpeta y las carpetas que tu empresa compartió contigo.

Fuente: https://garciloga.com/guias/mis-documentos

Código: `app/documentos/page.tsx:25` · hash `cfa915eb37ad99d30bf7d8b4b5f0d26259b34c4ebcc79872c3e3f42712fafaa2`

>       &lt;h1&gt;Mi archivero&lt;/h1&gt;

Código: `app/documentos/archive-client.tsx:103` · hash `5f3e8e00eb1fabb95b52f11b8336e08cffb0507f265508736354d72ba38d53ff`

>       &lt;nav className={s.crumbs} aria-label="Ruta de carpetas"&gt;

## ¿Desde el teléfono dónde puedo abrir mi perfil?

ID: `a798f5e92ef9d7902ee685ddf86d08206f2ba4654f6ece9c52fcb41c962877e9` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Desde tu Perfil también puedes abrir Ajustes, ver «Mis contratos laborales» si tu empresa los cargó, abrir tu portafolio público, entrar al Centro de ayuda o a «Mis tickets», y gestionar tus datos personales.

Fuente: https://garciloga.com/guias/editar-perfil · líneas 14–14 · ubicación: public_excerpt
Hash de página: `62868f87bf05e04aa22c7b4e7a1372b4c0653251780ae5dcee35f0b16470b5a5`

**FAQ anotada — referencia para revisar:** ¿Dónde está mi perfil?

> En «Mi perfil» (en computadora) o en la pestaña Perfil (en el teléfono). Ahí ves tu cuenta, tu estado de aprendizaje y accesos a Ajustes, ayuda y privacidad.

Fuente: https://garciloga.com/guias/editar-perfil · FAQ 1 · líneas 5–5
Hash de página: `62868f87bf05e04aa22c7b4e7a1372b4c0653251780ae5dcee35f0b16470b5a5`

**Evaluación técnica de Codex (no independiente):** incomplete_answer

El extracto enumera acciones desde dentro de Perfil y no su acceso en teléfono. El enlace de navegación móvil muestra Perfil y abre /profile.

**Reemplazo literal propuesto — no aplicado:**

> En «Mi perfil» (en computadora) o en la pestaña Perfil (en el teléfono). Ahí ves tu cuenta, tu estado de aprendizaje y accesos a Ajustes, ayuda y privacidad.

Fuente: https://garciloga.com/guias/editar-perfil

Código: `app/components/pocket-employee-shell.tsx:32` · hash `5fb392cd5661dc3c2f91f8eaf5e962abbaeb32e88605df87a4753ca748c982e4`

>       &lt;Link prefetch={false} href="/profile" aria-current={path==="/profile"?"page":undefined}&gt;Perfil&lt;/Link&gt;

## ¿Cómo recupero el acceso cuando olvidé mi contraseña?

ID: `fc9df18c5f99b82ac28a91eff6bec1a4a8c98d84e577f78eac4d8315b05a38b4` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Pasos
> Abre Iniciar sesión y escribe tu correo.
> Pulsa «Olvidé mi contraseña». Verás «Te enviamos un enlace para restablecer tu contraseña».
> Abre el enlace del correo, escribe la nueva contraseña y confírmala.
> Pulsa «Guardar contraseña» y vuelve a iniciar sesión.

Fuente: https://garciloga.com/guias/recuperar-contrasena · líneas 9–13 · ubicación: public_excerpt
Hash de página: `359d19b020a8ca34b2ffc7907603443d81ee7f154730400c2701d0e7131e4343`

**FAQ anotada — referencia para revisar:** ¿Olvidé mi contraseña, qué hago?

> En la pantalla de inicio de sesión escribe tu correo y pulsa «Olvidé mi contraseña». Te enviamos un enlace para restablecerla.

Fuente: https://garciloga.com/guias/recuperar-contrasena · FAQ 0 · líneas 4–4
Hash de página: `359d19b020a8ca34b2ffc7907603443d81ee7f154730400c2701d0e7131e4343`

**Evaluación técnica de Codex (no independiente):** supported_alternative

El bloque de pasos contiene recuperación por correo, nueva contraseña y guardado. El código implementa esos controles y el botón de recuperación; no hace falta reemplazarlo solo por no contener la FAQ abreviada.

**Recomendación:** conservar el extracto actual; aprobación del propietario pendiente.

Código: `app/(public)/login/page.tsx:123` · hash `b90fb52e4d850a292b6513850dfef62b894ec39a453326335667af1e07a09df1`

>       const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });

Código: `app/(public)/login/page.tsx:201` · hash `b90fb52e4d850a292b6513850dfef62b894ec39a453326335667af1e07a09df1`

>           {mode === "login" &amp;&amp; &lt;button className="btn secondary public-forgot" type="button" disabled={busy} onClick={resetPassword}&gt;Olvidé mi contraseña&lt;/button&gt;}

Código: `app/reset-password/page.tsx:53` · hash `5340c69a8e90fe2b13a00e1f8aec95c794c20ef9b01c0ca32d93459abd2280f3`

>           &lt;button className="btn" disabled={busy}&gt;{busy ? "Guardando..." : "Guardar contraseña"}&lt;/button&gt;

## ¿Cómo agrego Garciloga al inicio de mi iPhone con Safari?

ID: `094dfb87f8b15a3c1fedb6551c200beccb61c8ffe3d9210dcbb3cf9aaa766bc5` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Instalar desde el navegador
> Android: abre Garciloga en Chrome, toca el menú de tres puntos y elige «Instalar aplicación» o «Agregar a la pantalla principal».
> iPhone y iPad: abre Garciloga en Safari, toca Compartir y elige «Agregar a inicio».
> Computadora: en Chrome o Edge haz clic en el ícono de instalar de la barra de direcciones y confirma «Instalar».

Fuente: https://garciloga.com/guias/instalar-app-android · líneas 9–12 · ubicación: public_excerpt
Hash de página: `2cb70a816c85238c9b73d6f3601aa0b48f197094b81456bb216303b24a346156`

**FAQ anotada — referencia para revisar:** ¿Cómo instalo la aplicación en mi iPhone?

> Abre Garciloga en Safari, toca el botón Compartir y elige «Agregar a inicio»; confirma.

Fuente: https://garciloga.com/guias/instalar-app-android · FAQ 1 · líneas 5–5
Hash de página: `2cb70a816c85238c9b73d6f3601aa0b48f197094b81456bb216303b24a346156`

**Evaluación técnica de Codex (no independiente):** incomplete_answer

El párrafo mezcla plataformas y omite la confirmación final en la instrucción de iPhone. La pantalla de instalación y la FAQ anotada sí incluyen confirmar; se propone esa cita completa.

**Reemplazo literal propuesto — no aplicado:**

> Abre Garciloga en Safari, toca el botón Compartir y elige «Agregar a inicio»; confirma.

Fuente: https://garciloga.com/guias/instalar-app-android

Código: `app/install/page.tsx:11` · hash `9a8f3ad35dc2f12d50a89b90deb659708ee15960ccffaa3209f8fa8d78c30d3e`

>   &lt;section className="card"&gt;&lt;h2&gt;iPhone y iPad&lt;/h2&gt;&lt;ol&gt;&lt;li&gt;Abre Garciloga en Safari.&lt;/li&gt;&lt;li&gt;Toca el botón Compartir.&lt;/li&gt;&lt;li&gt;Elige «Agregar a inicio» y confirma.&lt;/li&gt;&lt;/ol&gt;&lt;/section&gt;

## ¿Puedo cerrar mi cuenta al cancelar los correos comerciales?

ID: `1848fc776d0a000c9bf238bcf2ee42d886f3f0e264e7d1b23882064a27d0ebd5` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Cancela la suscripción a novedades y mensajes promocionales sin cerrar tu cuenta.

Fuente: https://garciloga.com/guias/darse-de-baja-de-correos · líneas 2–2 · ubicación: guide_summary
Hash de página: `d88e90b43dddabb8fd9f2ae91617b6233df8feace600b3f32ef393a56ef46c5d`

**FAQ anotada — referencia para revisar:** ¿Cancelar la suscripción cierra mi cuenta?

> No. Esta acción no cancela tu cuenta ni los avisos operativos necesarios.

Fuente: https://garciloga.com/guias/darse-de-baja-de-correos · FAQ 1 · líneas 5–5
Hash de página: `d88e90b43dddabb8fd9f2ae91617b6233df8feace600b3f32ef393a56ef46c5d`

**Evaluación técnica de Codex (no independiente):** supported_alternative

La respuesta dice sin cerrar tu cuenta y contesta la consecuencia preguntada. La pantalla de baja confirma expresamente que cancelar correos comerciales no cancela la cuenta.

**Recomendación:** conservar el extracto actual; aprobación del propietario pendiente.

Código: `app/comunicaciones/baja/page.tsx:17` · hash `5a0e9276a6a5b161f9846a388975a0a42c0c4575539fc77c2cefc608b54bd42e`

>     &lt;p&gt;¿Quieres dejar de recibir correos comerciales y novedades de Garciloga? Esta acción no cancela tu cuenta ni los avisos operativos necesarios.&lt;/p&gt;

## ¿Cómo obtengo el comprobante después de firmar un documento?

ID: `cb89e70f6c3b773aa628cfb9d2b0d95091b58ac98ea58a5d059e0f434c93fc59` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> ¿Cómo obtengo una constancia o recibo de que firmé un documento? La constancia es el «Comprobante de acuse de recibo» aparece al confirmar el documento. Desde él puedes volver a «Firmas y acuses».

Fuente: https://garciloga.com/guias/comprobantes-de-firma · líneas 6–6 · ubicación: public_excerpt
Hash de página: `7ce4a1189d825969e7c7ad6b1117e967fe4fc1a90934f6a8f5ea8ba81529c508`

**FAQ anotada — referencia para revisar:** ¿Dónde veo el comprobante de mi firma?

> En Documentos › «Firmas y acuses», junto a cada documento ya completado pulsa «Comprobante».

Fuente: https://garciloga.com/guias/comprobantes-de-firma · FAQ 0 · líneas 4–4
Hash de página: `7ce4a1189d825969e7c7ad6b1117e967fe4fc1a90934f6a8f5ea8ba81529c508`

**Evaluación técnica de Codex (no independiente):** incomplete_answer

El extracto se centra en el acuse y no ubica el botón después de una firma completada. El código distingue comprobante de firma y de acuse y muestra Comprobante para solicitudes completadas.

**Reemplazo literal propuesto — no aplicado:**

> En Documentos › «Firmas y acuses», junto a cada documento ya completado pulsa «Comprobante».

Fuente: https://garciloga.com/guias/comprobantes-de-firma

Código: `app/documentos/firmas/page.tsx:33` · hash `fefefd48519eec5a946aeac96d0bd6fd7384a1c85623c7b919e4a2b6852cfc00`

>       {r.status === "COMPLETED" &amp;&amp; &lt;Link className={s.btnGhost} href={"/documentos/comprobante/" + encodeURIComponent(r.id) + "?empresa=" + org}&gt;Comprobante&lt;/Link&gt;}

Código: `app/documentos/comprobante/[id]/page.tsx:26` · hash `d45a417e8cbcc6d31e7bf77ff51a4f3c91e29158b1625d5a1be08892a91d22c2`

>       &lt;h1&gt;{r.kind === "SIGN" ? "Comprobante de firma electrónica simple" : "Comprobante de acuse de recibo"}&lt;/h1&gt;

## ¿Dónde puedo cambiar el nombre que aparece en mi perfil?

ID: `209cbc45b3fc2671dc08061cedaddaca4eb5cffb898fe3272c47986737c1b3ea` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Cambia el nombre que aparece en tu perfil y certificado, y encuentra tus opciones de cuenta.

Fuente: https://garciloga.com/guias/editar-perfil · líneas 2–2 · ubicación: guide_summary
Hash de página: `62868f87bf05e04aa22c7b4e7a1372b4c0653251780ae5dcee35f0b16470b5a5`

**FAQ anotada — referencia para revisar:** ¿Cómo cambio mi nombre o el nombre de mi perfil?

> Abre tu Perfil, escribe tu nombre en «Nombre para tu perfil y certificado» (entre 2 y 100 caracteres) y pulsa «Guardar nombre». Verás «Perfil actualizado».

Fuente: https://garciloga.com/guias/editar-perfil · FAQ 0 · líneas 4–4
Hash de página: `62868f87bf05e04aa22c7b4e7a1372b4c0653251780ae5dcee35f0b16470b5a5`

**FAQ anotada — referencia para revisar:** ¿Dónde está mi perfil?

> En «Mi perfil» (en computadora) o en la pestaña Perfil (en el teléfono). Ahí ves tu cuenta, tu estado de aprendizaje y accesos a Ajustes, ayuda y privacidad.

Fuente: https://garciloga.com/guias/editar-perfil · FAQ 1 · líneas 5–5
Hash de página: `62868f87bf05e04aa22c7b4e7a1372b4c0653251780ae5dcee35f0b16470b5a5`

**Evaluación técnica de Codex (no independiente):** incomplete_answer

El resumen habla del nombre mostrado y del certificado sin ubicar la edición. La FAQ propuesta nombra el campo y Guardar nombre, presentes en /profile.

**Reemplazo literal propuesto — no aplicado:**

> Abre tu Perfil, escribe tu nombre en «Nombre para tu perfil y certificado» (entre 2 y 100 caracteres) y pulsa «Guardar nombre». Verás «Perfil actualizado».

Fuente: https://garciloga.com/guias/editar-perfil

Código: `app/profile/page.tsx:94` · hash `4a8008eb691017d564a13d833edac1aceeb08f11afd331ad259b6e0a3d1f498a`

>             &lt;label htmlFor="full_name"&gt;&lt;b&gt;Nombre para tu perfil y certificado&lt;/b&gt;&lt;/label&gt;

Código: `app/profile/page.tsx:105` · hash `4a8008eb691017d564a13d833edac1aceeb08f11afd331ad259b6e0a3d1f498a`

>             &lt;button className="btn secondary" type="submit"&gt;Guardar nombre&lt;/button&gt;

## ¿Si registro mi entrada sin internet, se enviará al reconectar?

ID: `5a024d15db5074837d1621a4aa1e05f4166cd074839cadc5f0297204fe278215` · Tipo: alternate_excerpt_requires_review · Revisión: pendiente

**Respuesta emitida:**

> Registra tu entrada, descansos y salida como siempre. Si no hay red, la marca se guarda en este dispositivo y se envía al reconectar. Si tu empresa exige QR y ubicación, esas validaciones se revisan al sincronizar.

Fuente: https://garciloga.com/guias/modo-sin-conexion · líneas 10–10 · ubicación: public_excerpt
Hash de página: `7708832e3ae52c4e359be29672389461c1e4463a94a5025f064bc7d4c42e11ae`

**FAQ anotada — referencia para revisar:** ¿Puedo checar entrada sin internet?

> Sí. Si te quedas sin conexión, Asistencia guarda tu marca en este dispositivo y la envía en cuanto vuelvas a estar en línea.

Fuente: https://garciloga.com/guias/modo-sin-conexion · FAQ 0 · líneas 4–4
Hash de página: `7708832e3ae52c4e359be29672389461c1e4463a94a5025f064bc7d4c42e11ae`

**FAQ anotada — referencia para revisar:** ¿Qué pasa con mis marcas sin conexión?

> Al reconectar se sincronizan y verás «Marcas sin conexión sincronizadas». Si alguna se rechaza, la pantalla te lo indica; las entradas provisionales quedan pendientes de revisión de Recursos Humanos.

Fuente: https://garciloga.com/guias/modo-sin-conexion · FAQ 1 · líneas 5–5
Hash de página: `7708832e3ae52c4e359be29672389461c1e4463a94a5025f064bc7d4c42e11ae`

**Evaluación técnica de Codex (no independiente):** supported_alternative

El extracto responde la sincronización al volver la red y conserva la condición de validaciones. El componente registra el evento online y el mensaje de almacenamiento local; no se afirma éxito incondicional del servidor.

**Recomendación:** conservar el extracto actual; aprobación del propietario pendiente.

Código: `app/asistencia/checada.tsx:84` · hash `d5fbc71cfbb6afd6dce3905c57f7bd43711711c0fd02289c5e15e7b0c721e46b`

>   useEffect(() =&gt; { load(); flush(); const on = () =&gt; flush(); window.addEventListener("online", on); return () =&gt; window.removeEventListener("online", on); }, [load, flush]);

Código: `app/asistencia/checada.tsx:107` · hash `d5fbc71cfbb6afd6dce3905c57f7bd43711711c0fd02289c5e15e7b0c721e46b`

>       setMsg({ ok: true, text: "Sin conexión: guardamos tu marca en este dispositivo y la enviaremos al reconectar." });

