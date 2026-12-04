"use client";

import { startTransition, useActionState, useState } from "react";
import { AUTOMATIONS_COPY, AUTOMATION_ACTIONS, AUTOMATION_EVENTS, SLA_AUTOMATION_EVENTS } from "../../../../lib/service360/automations-copy";
import { COPY } from "../../../../lib/service360/copy";
import { isOption, PRIORITY, type Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";
import { saveOrPreview, type BuilderResult } from "./actions";

const initial: BuilderResult = { status: "idle" };

export default function Builder({ org, language, departments }: {
  org: string; language: Service360Locale; departments: { id: string; name: string }[];
}) {
  const common = COPY[language];
  const t = AUTOMATIONS_COPY[language];
  const [state, submit, pending] = useActionState(saveOrPreview.bind(null, org), initial);
  const [department, chooseDepartment] = useState("");
  const [priority, choosePriority] = useState("");
  const [action, chooseAction] = useState("review");
  const [name, setName] = useState("");
  const [trigger, chooseTrigger] = useState("created");
  const [target, chooseTarget] = useState("high");
  const currentPreview = state.status === "preview" && state.department === department && state.priority === priority && state.event === trigger;
  const slaPreview = isOption(SLA_AUTOMATION_EVENTS, trigger);

  return <section className={styles.panel} aria-labelledby="automation-builder">
    <h2 id="automation-builder">{t.builder}</h2>
    <form className={styles.form} action={submit} onSubmit={(event) => {
      // Preview and explicit saves keep the draft selections available for editing.
      event.preventDefault();
      const values = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
      startTransition(() => submit(values));
    }}>
      <label>{t.name}<input name="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{t.when}<select name="event" value={trigger} onChange={(event) => {
        chooseTrigger(event.target.value);
        if (action === "reminder" && !isOption(SLA_AUTOMATION_EVENTS, event.target.value)) chooseAction("review");
      }}>
        {AUTOMATION_EVENTS.map((event) => <option key={event} value={event}>{t[event]}</option>)}
      </select></label>
      <fieldset className={styles.fields}>
        <legend>{t.condition}</legend>
        <label>{common.department}<select name="department" value={department} onChange={(event) => chooseDepartment(event.target.value)}>
          <option value="">{common.all}</option>
          {departments.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select></label>
        <label>{common.priority}<select name="priority" value={priority} onChange={(event) => choosePriority(event.target.value)}>
          <option value="">{common.all}</option>
          {PRIORITY.map((item) => <option value={item} key={item}>{common[item]}</option>)}
        </select></label>
      </fieldset>
      <label>{t.then}<select name="action" value={action} onChange={(event) => chooseAction(event.target.value)}>
        {AUTOMATION_ACTIONS.filter((item) => slaPreview || item !== "reminder").map((item) => <option value={item} key={item}>{t[item]}</option>)}
      </select></label>
      {action === "set_priority" && <label>{t.target}<select name="target" value={target} onChange={(event) => chooseTarget(event.target.value)}>
        {PRIORITY.map((item) => <option value={item} key={item}>{common[item]}</option>)}
      </select></label>}
      <div className={styles.fields}>
        <button name="intent" value="preview" disabled={pending}>{t.preview}</button>
        <button name="intent" value="save" disabled={pending}>{t.draft}</button>
      </div>
    </form>
    {currentPreview ? <div role="status" className={styles.feedback}>
      <p>{slaPreview ? t.slaMatches : t.matches} · {new Intl.NumberFormat(language).format(state.count)}</p>
      <p>{slaPreview ? t.slaPreviewHint : t.previewHint}</p>
    </div> : state.status !== "idle" && state.status !== "preview" && <p className={styles.feedback} role={state.status === "saved" ? "status" : "alert"}>
      {state.status === "duplicate" ? t.duplicate : common[state.status]}
    </p>}
  </section>;
}
