/** RV-4 · Physical Android acceptance. Emulation never satisfies this record. */
export const ANDROID_PHYSICAL_SCENARIOS = [
  { id: 'A01', area: 'instalación', title: 'Instalar el APK indicado y confirmar versionCode/versionName en Ajustes > Apps' },
  { id: 'A02', area: 'arranque', title: 'Primer arranque: indicador de carga y llegada a la web HTTPS oficial' },
  { id: 'A03', area: 'sesión', title: 'Iniciar sesión con correo y contraseña de una cuenta de prueba autorizada' },
  { id: 'A04', area: 'sesión', title: 'Cerrar la app desde recientes, reabrir y conservar la sesión' },
  { id: 'A05', area: 'sesión', title: 'Cerrar sesión y comprobar que Atrás no muestra páginas privadas' },
  { id: 'A06', area: 'navegación', title: 'Barra inferior, menú y botón Atrás del sistema entre Inicio, Aprendizaje y Perfil' },
  { id: 'A07', area: 'pantalla', title: 'Vertical y horizontal sin desbordamiento horizontal ni texto cortado' },
  { id: 'A08', area: 'accesibilidad', title: 'Tamaño de fuente del sistema al máximo y zoom de pantalla: contenido legible y operable' },
  { id: 'A09', area: 'accesibilidad', title: 'TalkBack: lectura y activación de login, Inicio y menú con nombres comprensibles' },
  { id: 'A10', area: 'archivos', title: 'Subir un archivo o foto con el selector nativo en un formulario que lo permita' },
  { id: 'A11', area: 'archivos', title: 'Descargar el PDF de un diploma guardado y abrirlo con nombre legible' },
  { id: 'A12', area: 'red', title: 'Modo avión: aparece «Sin conexión» sin datos personales en caché' },
  { id: 'A13', area: 'seguridad', title: 'Enlaces externos (pago, redes, documentos) abren el navegador del sistema' },
  { id: 'A14', area: 'seguridad', title: 'Un dominio no permitido no se carga dentro de la app' },
  { id: 'A15', area: 'pantalla', title: 'Tema oscuro del sistema y área segura: barras y contenido sin solaparse' },
];
const STATUSES = new Set(['passed', 'failed', 'blocked']);
const text = (value, max = 200) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

/** Returns { valid, accepted, errors }. Only a complete all-passed record is accepted. */
export function validateAndroidEvidence(record) {
  const errors = [];
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { valid: false, accepted: false, errors: ['El registro debe ser un objeto JSON.'] };
  if (record.schemaVersion !== 1) errors.push('schemaVersion debe ser 1.');
  if (!text(record.tester, 120)) errors.push('tester es obligatorio (persona que ejecutó la prueba).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.testedOn ?? '') || Number.isNaN(Date.parse(record.testedOn))) errors.push('testedOn debe ser una fecha AAAA-MM-DD.');
  if (!/^[0-9a-f]{40}$/.test(record.webCommit ?? '')) errors.push('webCommit debe ser el SHA completo de 40 caracteres desplegado en la web probada.');
  if (!/^https:\/\/[^\s/]+$/.test(record.webOrigin ?? '')) errors.push('webOrigin debe ser un origen HTTPS sin ruta.');
  const device = record.device ?? {};
  if (!text(device.manufacturer, 60) || !text(device.model, 80)) errors.push('device.manufacturer y device.model son obligatorios.');
  if (!/^\d{1,2}(\.\d+)*$/.test(String(device.androidVersion ?? ''))) errors.push('device.androidVersion debe ser numérico (p. ej. 14).');
  if (!text(device.webViewVersion, 40)) errors.push('device.webViewVersion es obligatorio (Ajustes > Apps > Android System WebView).');
  if (device.emulator !== false) errors.push('device.emulator debe ser false: un emulador no es Android físico.');
  const apk = record.apk ?? {};
  if (!Number.isInteger(apk.versionCode) || apk.versionCode < 1) errors.push('apk.versionCode debe ser un entero positivo.');
  if (!text(apk.versionName, 30)) errors.push('apk.versionName es obligatorio.');
  if (apk.sha256 !== undefined && !/^[0-9a-f]{64}$/.test(apk.sha256)) errors.push('apk.sha256, si se indica, debe tener 64 caracteres hexadecimales.');
  const results = Array.isArray(record.results) ? record.results : [];
  if (!Array.isArray(record.results)) errors.push('results debe ser una lista.');
  for (const scenario of ANDROID_PHYSICAL_SCENARIOS) {
    const rows = results.filter(row => row?.id === scenario.id);
    if (rows.length !== 1) { errors.push(`${scenario.id} debe aparecer exactamente una vez.`); continue; }
    const [row] = rows;
    if (!STATUSES.has(row.status)) errors.push(`${scenario.id}: status debe ser passed, failed o blocked.`);
    else if (row.status !== 'passed' && !text(row.note, 500)) errors.push(`${scenario.id}: un resultado ${row.status} requiere nota con el motivo o ticket.`);
  }
  for (const row of results) if (!ANDROID_PHYSICAL_SCENARIOS.some(scenario => scenario.id === row?.id)) errors.push(`Escenario desconocido: ${String(row?.id)}.`);
  const valid = errors.length === 0;
  return { valid, accepted: valid && results.every(row => row.status === 'passed'), errors };
}

/** Blank record for a tester to fill in; every scenario starts blocked until executed. */
export function androidEvidenceTemplate() {
  return {
    schemaVersion: 1,
    tester: '',
    testedOn: '',
    webOrigin: 'https://codezero-nine.vercel.app',
    webCommit: '',
    device: { manufacturer: '', model: '', androidVersion: '', webViewVersion: '', emulator: false },
    apk: { versionCode: 0, versionName: '' },
    results: ANDROID_PHYSICAL_SCENARIOS.map(({ id, title }) => ({ id, title, status: 'blocked', note: 'Pendiente de ejecutar' })),
  };
}
