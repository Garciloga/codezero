import { COPY } from "../../../../lib/service360/copy";
import { SLA_ALERTS_COPY } from "../../../../lib/service360/sla-alerts-copy";
import { PRIORITY, type Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { setEscalationRule } from "./actions";

type Department = { id: string; name: string };
type Supervisor = { user_id: string; display_name: string };
type Rule = { department_id: string; priority: typeof PRIORITY[number]; supervisor_id: string; grace_minutes: number; enabled: boolean };

export default function EscalationRules({ org, language, departments, supervisors, rules }: {
  org: string; language: Service360Locale; departments: Department[]; supervisors: Supervisor[]; rules: Rule[];
}) {
  const t = SLA_ALERTS_COPY[language];
  const common = COPY[language];
  const departmentNames = new Map(departments.map(({ id, name }) => [id, name]));
  const supervisorNames = new Map(supervisors.map(({ user_id, display_name }) => [user_id, display_name]));
  const number = new Intl.NumberFormat(language, { style: "unit", unit: "minute" });
  return <section className={styles.panel} aria-labelledby="sla-escalation-rules">
    <h2 id="sla-escalation-rules">{t.rules}</h2>
    <p>{t.rulesHint}</p>
    {departments.length && supervisors.length ? <form className={styles.form} action={setEscalationRule.bind(null, org, language, true)}>
      <div className={styles.fields}>
        <label>{common.department}<select name="department" required>
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select></label>
        <label>{common.priority}<select name="priority" defaultValue="normal" required>
          {PRIORITY.map((priority) => <option value={priority} key={priority}>{common[priority]}</option>)}
        </select></label>
      </div>
      <div className={styles.fields}>
        <label>{t.supervisor}<select name="supervisor" required>
          {supervisors.map((supervisor) => <option key={supervisor.user_id} value={supervisor.user_id}>{supervisor.display_name}</option>)}
        </select></label>
        <label>{t.grace}<input name="minutes" type="number" min={0} max={10080} step={1} defaultValue={30} required /></label>
      </div>
      <button type="submit">{t.saveRule}</button>
    </form> : <p>{t.requirements}</p>}
    {rules.length ? <ul className={styles.history}>
      {rules.map((rule) => <li key={`${rule.department_id}:${rule.priority}`}>
        <strong>{departmentNames.get(rule.department_id)} · {common[rule.priority]}</strong>
        <p>{rule.enabled ? t.enabled : t.disabled} · {supervisorNames.get(rule.supervisor_id) ?? t.unavailable} · {number.format(rule.grace_minutes)}</p>
        {rule.enabled && <form className={styles.form} action={setEscalationRule.bind(null, org, language, false)}>
          <input type="hidden" name="department" value={rule.department_id} />
          <input type="hidden" name="priority" value={rule.priority} />
          <button type="submit">{t.disableRule}</button>
        </form>}
      </li>)}
    </ul> : <p>{t.noRules}</p>}
  </section>;
}
