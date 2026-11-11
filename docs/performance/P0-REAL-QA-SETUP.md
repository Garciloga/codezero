# Acceso QA para cerrar la validación P0

La aplicación QA usa `garciloga-qa` (`lfbviwinvgcydgcpfezp`); producción no se usa para estas pruebas. La rama del #677 tiene configuración Preview separada, envíos desactivados y mantiene las protecciones de Vercel. El dominio QA se actualizó desde la revisión antigua del 3 de noviembre al candidato consolidado; el ID/SHA exacto debe coincidir al ejecutar pruebas.

## Cuentas existentes

En los **ajustes seguros del entorno de trabajo**, configurar un secreto llamado `GARCILOGA_QA_ACCOUNTS_JSON`. No pegar contraseñas en el chat, archivos versionados ni comentarios del PR. Su estructura:

```json
{
  "owner": {"email":"CUENTA_QA_EXISTENTE","password":"VALOR_SECRETO"},
  "admin": {"email":"CUENTA_QA_EXISTENTE","password":"VALOR_SECRETO"},
  "employee": {"email":"CUENTA_QA_EXISTENTE","password":"VALOR_SECRETO","organizationId":"UUID_EMPRESA_PROPIA","foreignOrganizationId":"UUID_EMPRESA_AJENA"},
  "pocket": {"email":"CUENTA_QA_EXISTENTE","password":"VALOR_SECRETO","organizationId":"UUID_EMPRESA_POCKET","foreignOrganizationId":"UUID_EMPRESA_AJENA"},
  "outsider": {"email":"CUENTA_QA_EXISTENTE","password":"VALOR_SECRETO","organizationId":"UUID_EMPRESA_SIN_MEMBRESIA"}
}
```

Owner/admin son cuentas de plataforma autorizadas para Harkat. El empleado completo debe pertenecer a una empresa con vista completa; el de Pocket a una empresa que exija Pocket. No se cambian planes, membresías, políticas o beneficios para hacer pasar la prueba. Los IDs son opcionales para navegación, pero necesarios para validar aislamiento entre empresas. `timeOffView:false` declara una denegación de lectura esperada; no equivale a probar el flujo operativo del módulo.

## Protección del despliegue

Usar un token de desarrollo OIDC existente, cargado de forma segura como `GARCILOGA_QA_OIDC_TOKEN`, o un acceso temporal explícitamente autorizado. El token OIDC se envía solo al origen QA, nunca a Supabase. Se mantiene SSO/Deployment Protection.

La solicitud inicial de enlace temporal fue rechazada por revisión automática porque un enlace compartible permite acceso a quien lo obtenga. El propietario autorizó expresamente el enlace temporal privado; se creó con vencimiento el 12 de noviembre de 2026 a las 10:17:49 UTC y se guardó únicamente en un archivo temporal privado de modo 0600, indicado mediante `GARCILOGA_QA_ACCESS_FILE`. No se publica ni se exporta como evidencia; tampoco se desactiva protección. Tras su vencimiento se necesitará acceso autorizado vigente para repetir pruebas.

`GARCILOGA_QA_EXPECTED_DEPLOYMENT` debe contener el ID de la preview verificada por Vercel. El runner rechaza formularios de protección o despliegues distintos **antes** de introducir credenciales.

```sh
node scripts/p0-remote-qa-readonly.mjs
```

El runner prueba cinco roles en escritorio/Pixel 7 emulado × claro/oscuro. Solo lee datos de negocio; login/logout y sus bitácoras de seguridad son las únicas operaciones de sesión. No crea usuarios, saldos, políticas, marcas horarias, campañas ni pagos. No guarda capturas, trazas o estados de navegador, y los reportes solo identifican roles y el paso superado/fallido, sin nombres, correos, contraseñas ni respuestas privadas.

Sin credenciales o acceso de protección, devuelve `BLOCKED`; nunca convierte esa ausencia en una prueba aprobada.
