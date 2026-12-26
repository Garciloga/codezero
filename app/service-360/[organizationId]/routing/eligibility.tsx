import { COPY, LANGUAGES } from "../../../../lib/service360/copy";
import { ROUTING_COPY } from "../../../../lib/service360/routing-copy";
import { LOCALES, type Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { setAgentEligibility, setChannelDepartment, setDepartmentRule } from "./actions";

type Department = { id: string; name: string; enabled: boolean; language: string | null; skills: string[] };
type Channel = { id: string; name: string; departmentId: string | null };
type Qualification = { id: string; skills: string[]; departments: string[]; languages: string[] };
export type Eligibility = { departments: Department[]; channels: Channel[]; qualifications: Qualification[] };

export function AgentEligibility({ org, language, agent, departments, qualification }: {
  org: string; language: Service360Locale; agent: string; departments: Department[]; qualification?: Qualification;
}) {
  const t = ROUTING_COPY[language];
  const common = COPY[language];
  return <form className={styles.form} action={setAgentEligibility.bind(null, org, language, agent)}>
    <fieldset>
      <legend>{t.departments}</legend>
      <div className={styles.fields}>
        {departments.map(({ id, name }) => <label className={styles.routingChoice} key={id}>
          <input type="checkbox" name="department" value={id} defaultChecked={qualification?.departments.includes(id)} /> {name}
        </label>)}
      </div>
      {departments.length === 0 && <p>{t.noDepartments}</p>}
    </fieldset>
    <fieldset>
      <legend>{t.spokenLanguages}</legend>
      <div className={styles.fields}>
        {LOCALES.map((code) => <label className={styles.routingChoice} key={code}>
          <input type="checkbox" name="language" value={code} defaultChecked={qualification?.languages.includes(code)} /> {LANGUAGES[code]}
        </label>)}
      </div>
    </fieldset>
    <label>{t.skills}<input name="skills" maxLength={500} defaultValue={qualification?.skills.join(", ") ?? ""} /></label>
    <button type="submit">{common.save}</button>
  </form>;
}

export function RoutingRules({ org, language, eligibility }: { org: string; language: Service360Locale; eligibility: Eligibility }) {
  const t = ROUTING_COPY[language];
  const common = COPY[language];
  const { departments, channels } = eligibility;
  return <>
    <section className={styles.panel}>
      <h2>{t.departmentRules}</h2>
      {departments.length === 0 ? <p>{t.noDepartments}</p> : <ul className={styles.history}>
        {departments.map((department) => <li key={department.id}>
          <details>
            <summary>{department.name}{department.enabled && <> · {common.channelActive}</>}</summary>
            <form className={styles.form} action={setDepartmentRule.bind(null, org, language, department.id)}>
              <label className={styles.routingChoice}><input type="checkbox" name="enabled" defaultChecked={department.enabled} /> {t.strict}</label>
              <label>{t.defaultLanguage}<select name="language" defaultValue={department.language ?? ""}>
                <option value="">{t.anyLanguage}</option>
                {LOCALES.map((code) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
              </select></label>
              <label>{t.skills}<input name="skills" maxLength={500} defaultValue={department.skills.join(", ")} /></label>
              <button type="submit">{common.save}</button>
            </form>
          </details>
        </li>)}
      </ul>}
    </section>
    <section className={styles.panel}>
      <h2>{t.channelDepartments}</h2>
      {channels.length === 0 ? <p>{t.noChannels}</p> : <ul className={styles.history}>
        {channels.map((channel) => <li key={channel.id}>
          <form className={styles.form} action={setChannelDepartment.bind(null, org, language, channel.id)}>
            <label>{channel.name}<select name="department" defaultValue={channel.departmentId ?? ""}>
              <option value="">{t.anyDepartment}</option>
              {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <button type="submit">{common.save}</button>
          </form>
        </li>)}
      </ul>}
    </section>
  </>;
}
