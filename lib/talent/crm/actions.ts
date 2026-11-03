import { TalentError } from './contract.ts';
import type { TalentCrm } from './service.ts';
import type { CrmAdapter } from './adapters/existing-crm.ts';
import { leadToAccountInput } from './adapters/existing-crm.ts';
import { list, parsePipeline, parseScorecard } from './domain.ts';

export type FormInput = Record<string, string>;
const version = (f: FormInput) => {
  if (!/^[1-9][0-9]{0,8}$/.test(f.version ?? '')) throw new TalentError('INVALID_VERSION');
  return Number(f.version);
};
/** Explicit field picking keeps unexpected form keys out of the service layer. */
function pick<K extends string>(f: FormInput, ...keys: K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const k of keys) out[k] = f[k] ?? '';
  return out;
}
const accountPath = (id: string) => '/admin/talent/' + id;
const vacancyPath = (acc: string, id: string) => `/admin/talent/${acc}/vacantes/${id}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Form-post dispatcher shared by the route handler and the integration tests. Returns where to go next. */
export async function runTalentAction(crm: TalentCrm, adapter: CrmAdapter, f: FormInput): Promise<string> {
  const acc = f.account_id ?? '';
  if (acc && !UUID.test(acc)) throw new TalentError('INVALID_ACCOUNT_ID');
  switch (f.action) {
    case 'create_account': return accountPath((await crm.createAccount({ ...pick(f, 'name', 'industry', 'size_band', 'notes'), crm_ref: null })).id);
    case 'import_crm': {
      const existing = await crm.listAccounts({ includeArchived: true });
      return accountPath((await crm.createAccount(await leadToAccountInput(adapter, f.crm_ref ?? '', existing))).id);
    }
    case 'account_status': await crm.setAccountStatus(acc, f.status, version(f)); return accountPath(acc);
    case 'assign_recruiter': await crm.assignRecruiter(acc, f.user_id); return accountPath(acc);
    case 'add_diagnosis': await crm.addDiagnosis(acc, pick(f, 'problem', 'impact', 'urgency', 'current_team', 'constraints')); return accountPath(acc);
    case 'create_contract': await crm.createContract(acc, pick(f, 'tier', 'exclusive', 'max_active', 'fee', 'starts_on', 'ends_on')); return accountPath(acc);
    case 'end_contract': await crm.endContract(acc, f.contract_id ?? '', version(f)); return accountPath(acc);
    case 'create_vacancy': return vacancyPath(acc, (await crm.createVacancyFromProblem(acc, pick(f, 'title', 'operational_problem', 'seniority', 'location', 'work_mode', 'skills', 'responsibilities', 'outcomes', 'budget_min', 'budget_max', 'diagnosis_id', 'contract_id', 'exclusive'))).id);
    case 'update_vacancy': await crm.updateVacancyBasics(acc, f.vacancy_id ?? '', version(f), { title: f.title, budget_min: f.budget_min, budget_max: f.budget_max, skills: f.skills, contract_id: f.contract_id, exclusive: f.exclusive ?? '' }); return vacancyPath(acc, f.vacancy_id);
    case 'edit_profile': await crm.editProfile(acc, f.vacancy_id ?? '', version(f), {
      summary: f.summary, mission: f.mission, responsibilities: list(f.responsibilities, 'responsibilities', 15),
      outcomes_90d: list(f.outcomes_90d, 'outcomes_90d', 10), must_have: list(f.must_have, 'must_have', 15), nice_to_have: list(f.nice_to_have, 'nice_to_have', 15),
    }, parseScorecard(f.scorecard)); return vacancyPath(acc, f.vacancy_id);
    case 'regenerate_profile': await crm.regenerateProfile(acc, f.vacancy_id ?? '', version(f)); return vacancyPath(acc, f.vacancy_id);
    case 'set_pipeline': await crm.setPipeline(acc, f.vacancy_id ?? '', version(f), parsePipeline(f.pipeline)); return vacancyPath(acc, f.vacancy_id);
    case 'transition': await crm.transitionVacancy(acc, f.vacancy_id ?? '', version(f), f.status, f.reason); return vacancyPath(acc, f.vacancy_id);
    case 'add_candidate': await crm.addCandidate(acc, f.vacancy_id ?? '', pick(f, 'display_name')); return vacancyPath(acc, f.vacancy_id);
    case 'move_candidate': await crm.moveCandidate(acc, f.candidate_id ?? '', version(f), { stage: f.stage || undefined, status: f.status || undefined }); return vacancyPath(acc, f.vacancy_id);
    case 'log_work': await crm.logWork(acc, f.vacancy_id ?? '', pick(f, 'kind', 'minutes', 'cost', 'logged_on')); return vacancyPath(acc, f.vacancy_id);
    default: throw new TalentError('UNKNOWN_ACTION');
  }
}

export const RESULT_MESSAGES: Record<string, string> = {
  saved: 'Cambios guardados y registrados en la línea de tiempo.',
  FORBIDDEN: 'No tienes permiso para esta acción o cliente.',
  VERSION_CONFLICT: 'Otra persona cambió este registro. Recarga y vuelve a intentar.',
  INVALID_TRANSITION: 'Ese cambio de estado no está permitido.',
  CAPACITY_EXCEEDED: 'El servicio contratado ya está al límite de vacantes activas.',
  ACTIVE_CONTRACT_REQUIRED: 'Asigna un servicio activo antes de abrir la búsqueda.',
  EXCLUSIVE_NOT_CONTRACTED: 'La búsqueda exclusiva requiere un servicio que la incluya.',
  EXCLUSIVE_NOT_ALLOWED_FOR_TIER: 'Essential no incluye búsqueda exclusiva.',
  SCORECARD_WEIGHTS_NOT_100: 'Los pesos del scorecard deben sumar 100.',
  BUDGET_REQUIRED: 'Define el presupuesto máximo antes de aprobar.',
  HIRED_CANDIDATE_REQUIRED: 'Marca a la persona contratada antes de cubrir la vacante.',
  REASON_REQUIRED: 'Indica el motivo de cancelación.',
  ARCHIVE_ONLY_CLOSED: 'Solo se archivan vacantes cubiertas o canceladas.',
  ARCHIVED_IMMUTABLE: 'Los registros archivados no se modifican.',
  OPEN_VACANCIES: 'Cierra o cancela las vacantes abiertas antes de archivar al cliente.',
  VACANCY_LOCKED: 'El perfil solo se edita antes de la búsqueda o en pausa.',
  ALREADY_IMPORTED: 'Ese prospecto del CRM ya está vinculado.',
  NOT_FOUND: 'No encontrado.',
};
export const resultMessage = (code: string) => RESULT_MESSAGES[code] ?? (code.startsWith('INVALID') || code.startsWith('DUPLICATE') ? 'Revisa los datos del formulario.' : 'No se pudo guardar.');
