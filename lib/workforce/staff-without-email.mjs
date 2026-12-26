// Shared helpers for staff without email: CSV parsing for bulk import, PIN rules and messages.
export const MAX_IMPORT_ROWS = 1000;
const HEADERS = { numero: 'employeeNumber', 'numero de empleado': 'employeeNumber', 'número': 'employeeNumber', 'número de empleado': 'employeeNumber',
  nombre: 'displayName', sucursal: 'branchCode', 'codigo de sucursal': 'branchCode', 'código de sucursal': 'branchCode',
  departamento: 'department', 'fecha de ingreso': 'hiredOn', fecha_ingreso: 'hiredOn', ingreso: 'hiredOn' };

function splitLine(line, sep) {
  const out = []; let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch; }
    else if (ch === '"') quoted = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map(v => v.trim());
}

/** CSV (coma o punto y coma) → filas para `tt_import_staff_without_email`, con errores por fila. */
export function parseStaffCsv(text) {
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { rows: [], errors: [{ line: 1, error: 'EMPTY_FILE' }] };
  const sep = (lines[0].match(/;/g) ?? []).length > (lines[0].match(/,/g) ?? []).length ? ';' : ',';
  const keys = splitLine(lines[0], sep).map(h => HEADERS[h.toLowerCase()] ?? null);
  if (!keys.includes('employeeNumber') || !keys.includes('displayName')) return { rows: [], errors: [{ line: 1, error: 'MISSING_COLUMNS' }] };
  if (lines.length - 1 > MAX_IMPORT_ROWS) return { rows: [], errors: [{ line: 1, error: 'TOO_MANY_ROWS' }] };
  const rows = [], errors = [], seen = new Set();
  lines.slice(1).forEach((line, i) => {
    const values = splitLine(line, sep), row = {};
    keys.forEach((k, j) => { if (k && values[j]) row[k] = values[j]; });
    const n = i + 2;
    if (!/^[A-Za-z0-9_.-]{1,40}$/.test(row.employeeNumber ?? '')) errors.push({ line: n, error: 'INVALID_EMPLOYEE_NUMBER' });
    else if (!row.displayName || row.displayName.length < 2 || row.displayName.length > 120) errors.push({ line: n, error: 'INVALID_NAME' });
    else if (row.hiredOn && !/^\d{4}-\d{2}-\d{2}$/.test(row.hiredOn)) errors.push({ line: n, error: 'INVALID_DATE' });
    else if (seen.has(row.employeeNumber)) errors.push({ line: n, error: 'DUPLICATE_IN_FILE' });
    else { seen.add(row.employeeNumber); rows.push(row); }
  });
  return { rows, errors };
}

export const isAcceptablePin = pin => typeof pin === 'string' && /^\d{6}$/.test(pin) && !/^(\d)\1{5}$/.test(pin)
  && !['123456', '654321', '012345', '543210', '123123', '121212'].includes(pin);

export const staffErrorCode = message => {
  const m = String(message ?? '');
  for (const c of ['FORBIDDEN', 'WEAK_PIN', 'NOT_FOUND', 'INVALID_BATCH', 'INVALID_ROW', 'DUPLICATE_IN_FILE', 'UNKNOWN_BRANCH', 'UNKNOWN_DEPARTMENT',
    'EMPLOYEE_NUMBER_EXISTS', 'INVALID_DATE', 'SEAT_LIMIT_NO_EMAIL', 'ALREADY_LINKED', 'NOT_A_MEMBER', 'ACCOUNT_HAS_EMPLOYEE'])
    if (m.includes(c)) { const detail = m.split(c + ':')[1]?.trim().split(/\s/)[0]; return detail ? `${c}:${detail}` : c; }
  return 'FAILED';
};

export const STAFF_MESSAGES = {
  FORBIDDEN: 'Solo el responsable o un administrador de la empresa puede hacerlo.',
  WEAK_PIN: 'El PIN debe tener 6 dígitos y no ser una secuencia ni un número repetido.',
  NOT_FOUND: 'No se encontró la ficha.',
  INVALID_BATCH: 'El archivo debe tener de 1 a 1000 filas.',
  INVALID_ROW: 'Hay una fila con número o nombre no válido.',
  DUPLICATE_IN_FILE: 'Un número de empleado se repite en el archivo.',
  UNKNOWN_BRANCH: 'Una sucursal del archivo no existe o está inactiva (usa su código).',
  UNKNOWN_DEPARTMENT: 'Un departamento del archivo no existe.',
  EMPLOYEE_NUMBER_EXISTS: 'Un número de empleado del archivo ya existe en la empresa.',
  INVALID_DATE: 'Una fecha de ingreso no es válida (usa AAAA-MM-DD).',
  SEAT_LIMIT_NO_EMAIL: 'No hay cupo en el contrato: cada ficha activa sin cuenta ocupa un lugar además de las licencias usadas.',
  ALREADY_LINKED: 'Esa ficha ya tiene una cuenta vinculada.',
  NOT_A_MEMBER: 'La persona elegida no es miembro activo de la empresa.',
  ACCOUNT_HAS_EMPLOYEE: 'Esa cuenta ya tiene su propia ficha de asistencia.',
  EMPTY_FILE: 'El archivo está vacío.',
  MISSING_COLUMNS: 'El archivo necesita las columnas «numero» y «nombre».',
  TOO_MANY_ROWS: 'El archivo tiene más de 1000 filas.',
  INVALID_EMPLOYEE_NUMBER: 'Número de empleado no válido (letras, números, punto, guion; hasta 40).',
  INVALID_NAME: 'Nombre no válido (de 2 a 120 caracteres).',
  KIOSK_PIN_INVALID: 'Número o PIN incorrecto.',
  KIOSK_PIN_LOCKED: 'Demasiados intentos. Espera 15 minutos o pide a tu responsable que cambie tu PIN.',
  FAILED: 'No se pudo completar. Intenta de nuevo.',
};
export const staffMessage = code => STAFF_MESSAGES[String(code).split(':')[0]] ?? STAFF_MESSAGES.FAILED;
