"use client";
import LocalizedClient from "../../components/localization/client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import styles from "./journey-workspace.module.css";
import LineIcon from "../../components/line-icon";
const icons: Record<string,string> = {resumen:"home",ajustes:"settings",sucursales:"company",empleados:"people",proyectos:"opportunities",geocercas:"map","presence-shield":"administration",festivos:"attendance-overview",politicas:"clock",aprobaciones:"approval",turnos:"task"};
type JourneyMetric = {id:string;title:string;value:string;detail:string};
export function EmployeeAddButton(){return <LocalizedClient><button type="button" className={styles.addEmployee} onClick={()=>{const form=document.getElementById("journey-employee-form");form?.scrollIntoView({block:"start"});form?.focus({preventScroll:true});}}>+ Agregar empleado</button></LocalizedClient>;}

export type JourneyItem = { id: string; title: string; description: string; group: string; detail?: string };
const ActiveSection = createContext("resumen");

export function JourneyPanel({ id, children }: { id: string; children: ReactNode }) {
  const active = useContext(ActiveSection);
  return <LocalizedClient><div className={styles.section} hidden={active !== id}>{children}</div></LocalizedClient>;
}

export function JourneyWorkspace({ items, initial, children, metrics = [] }: { items: JourneyItem[]; initial: string; children: ReactNode; metrics?: JourneyMetric[] }) {
  const [active, setActive] = useState(initial);
  const valid = (id: string) => id === "resumen" || items.some(item => item.id === id);
  const ids = items.map(item => item.id).join(",");
  useEffect(() => {
    const read = () => {
      const hashes = window.location.hash.split("#").filter(Boolean);
      const last = hashes.reverse().find(h => h === "editor" || h === "resumen" || ids.split(",").includes(h));
      const section = last === "editor" ? "politicas" : last;
      setActive(section && (section === "resumen" || ids.split(",").includes(section)) ? section : initial);
      if (last === "editor" && ids.split(",").includes("politicas")) {
        requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("editor")?.scrollIntoView({ block: "start" })));
      }
    };
    read();
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    return () => { window.removeEventListener("hashchange", read); window.removeEventListener("popstate", read); };
  }, [ids, initial]);
  const choose = (id: string) => {
    if (!valid(id)) return;
    setActive(id);
    if (window.location.hash !== "#" + id) window.history.pushState(null, "", "#" + id);
    requestAnimationFrame(() => { const content = document.getElementById("journey-content"); content?.focus({ preventScroll: true }); content?.scrollIntoView({ block: "start" }); });
  };
  const groups = [...new Set(items.map(item => item.group))];
  const current = items.find(item => item.id === active);
  const position = items.findIndex(item => item.id === active);
  const menuItem = (id: string, title: string) => <button key={id} type="button" aria-current={active === id ? "page" : undefined} onClick={() => choose(id)}><span className={styles.menuIcon}><LineIcon kind={icons[id]} size={20}/></span><span className={styles.menuLabel}>{title}</span><LineIcon kind="navigate" size={16}/></button>;
  return <LocalizedClient><ActiveSection.Provider value={active}>
    {metrics.length>0&&<div className={styles.metricGrid} aria-label="Resumen de asistencia">{metrics.filter(metric=>valid(metric.id)).map(metric=><button type="button" key={metric.id} className={styles.metric} onClick={()=>choose(metric.id)}><span className={styles.iconTile}><LineIcon kind={icons[metric.id]} size={24}/></span><span className={styles.metricText}><small>{metric.title}</small><strong>{metric.value}</strong><span>{metric.detail}</span></span></button>)}</div>}
    <div className={styles.workspace}>
      <div className={styles.mobileMenu}><label htmlFor="journey-section">Ir a una sección</label><select id="journey-section" value={active} onChange={event => choose(event.target.value)}><option value="resumen">Vista general</option>{groups.map(group => <optgroup key={group} label={group}>{items.filter(item => item.group === group).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</optgroup>)}</select></div>
      <nav className={styles.navigation} aria-label="Configura tu jornada">
        <h2 className={styles.navigationTitle}>Configuración de jornada</h2>
        {menuItem("resumen", "Vista general")}
        {groups.map(group => <div className={styles.navGroup} key={group}><p>{group}</p>{items.filter(item => item.group === group).map(item => menuItem(item.id, item.title))}</div>)}
      </nav>
      <div className={styles.content} id="journey-content" tabIndex={-1}>
        <div className={styles.toolbar}>
          <span>{current ? current.group + " / " + current.title : "Configuración de asistencia"}</span>
          {active !== "resumen" && <button type="button" onClick={() => choose("resumen")}>Vista general</button>}
        </div>
        {active === "resumen" && <section className={styles.overview} aria-label="Vista general">
          <h2>¿Qué quieres configurar?</h2>
          <p>Elige una opción para ver únicamente los ajustes que necesitas. Puedes volver a cualquier sección sin perder los datos que estés rellenando.</p>
          <div className={styles.cards}>
            {items.map((item, index) => <button key={item.id} type="button" onClick={() => choose(item.id)} className={styles.tile}>
              <span className={styles.tileTop}><span className={styles.iconTile}><LineIcon kind={icons[item.id]} size={24}/></span><span>{item.group}</span><span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span></span>
              <strong>{item.title}</strong><span>{item.description}</span>
              <span className={styles.tileBottom}><span>{item.detail || "Abrir configuración"}</span><span aria-hidden="true">→</span></span>
            </button>)}
          </div>
        </section>}
        {current && <p className={styles.description}>{current.description}</p>}
        {children}
        {position >= 0 && <div className={styles.footer}>
          <button type="button" onClick={() => choose(position > 0 ? items[position - 1].id : "resumen")}>← {position > 0 ? items[position - 1].title : "Vista general"}</button>
          <button type="button" onClick={() => choose(position < items.length - 1 ? items[position + 1].id : "resumen")}>{position < items.length - 1 ? items[position + 1].title : "Vista general"} →</button>
        </div>}
      </div>
    </div>
  </ActiveSection.Provider></LocalizedClient>;
}

const DAYS = [[1,"Lun","Lunes"],[2,"Mar","Martes"],[3,"Mié","Miércoles"],[4,"Jue","Jueves"],[5,"Vie","Viernes"],[6,"Sáb","Sábado"],[0,"Dom","Domingo"]] as const;
export function JourneyDays({ name, label, defaultValue = "", emptyMeansAll = false }: { name: string; label: string; defaultValue?: string; emptyMeansAll?: boolean }) {
  const parse = (value: string) => value.split(",").filter(Boolean).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6);
  const [days, setDays] = useState(() => parse(defaultValue));
  const [field, setField] = useState<HTMLInputElement | null>(null);
  useEffect(() => {
    const form = field?.form;
    if (!form) return;
    const reset = () => setDays(parse(defaultValue));
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [field, defaultValue]);
  return <LocalizedClient><fieldset className={styles.days}>
    <legend>{label}</legend>
    <input ref={setField} type="hidden" name={name} value={days.join(",")} />
    <div className={styles.dayButtons}>{DAYS.map(([day, short, full]) => <button type="button" key={day} aria-label={full} aria-pressed={days.includes(day) || (emptyMeansAll && days.length === 0)} onClick={() => setDays(previous => {
      const selected = emptyMeansAll && previous.length === 0 ? DAYS.map(([n]) => n) : previous;
      if (selected.includes(day)) return selected.length === 1 ? previous : selected.filter(n => n !== day);
      return DAYS.map(([n]) => n).filter(n => n === day || selected.includes(n));
    })}>{short}</button>)}</div>
    <div className={styles.dayShortcuts}>
      <button type="button" onClick={() => setDays([1,2,3,4,5])}>Lunes a viernes</button>
      <button type="button" onClick={() => setDays(emptyMeansAll ? [] : [1,2,3,4,5,6,0])}>Todos los días</button>
    </div>
    <small>{days.length ? days.length + " días seleccionados" : emptyMeansAll ? "Todos los días" : "Usa los días de la plantilla si no seleccionas ninguno."}</small>
  </fieldset></LocalizedClient>;
}
