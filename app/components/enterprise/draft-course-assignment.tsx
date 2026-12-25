import LocalizedServer from "../localization/server";
import {serverTranslator} from "../../../lib/localization/server";
import {DRAFT_COURSES,ASSIGNABLE_COMPETENCIES,DRAFT_ASSIGNMENT_NOTICE} from "../../../lib/draft-course-assignment-policy";
import {COMPETENCIES} from "../../../lib/competency-matrix";
import { Button, DatePicker, Select } from "../../ui";
const labels:Record<string,string>={
 grc_advanced:"GRC avanzado",red_flags:"Detector de red flags",cross_sell:"Cross-sell",upsell:"Upsell",retention:"Retención",
 onboarding_30_60_90:"Onboarding corporativo 30-60-90",ai_at_work:"IA aplicada al puesto",professional_languages:"Idioma profesional",
 candidate_assessment:"Evaluación de candidatos",metrics_lab:"Laboratorio de métricas",employability:"Empleabilidad",manager_toolkit:"Kit del manager",
 qbr_executive:"QBR y revisión ejecutiva",forecast_pipeline:"Forecast y pipeline",discovery_objections:"Discovery y objeciones",difficult_conversations:"Conversaciones difíciles",
 incident_crisis:"Incidentes y crisis",professional_writing:"Escritura profesional",industry_cases:"Casos por industria"
};
export default async function DraftCourseAssignment({org,target,teams}:{org:string;target:string|null;teams:{id:string;name:string}[]}){
  const t=await serverTranslator();
 return <LocalizedServer><section className="card draft-course-assignment" aria-label="Planificador de rutas por competencias">
 <span className="pill">Borrador · No activo</span><h2>Asignar cursos según las competencias</h2>
 <p>{DRAFT_ASSIGNMENT_NOTICE}</p>
 <form action="/api/teams/course-assign" method="post">
 <input type="hidden" name="organization_id" value={org}/>{target&&<input type="hidden" name="user_id" value={target}/>}
 <div className="draft-course-fields">
 <label>Curso completo<select name="course_key" required defaultValue="">{<option value="" disabled>Selecciona una ruta</option>}{DRAFT_COURSES.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
 <Select label="Competencia prioritaria" name="competency" defaultValue="" mark="required" options={[{ id: "", label: t("Elige competencia") }, ...ASSIGNABLE_COMPETENCIES.map((k) => ({ id: String(k), label: t(String(COMPETENCIES[k])) }))]} />
 <Select label="Intensidad de refuerzo" name="emphasis" defaultValue="focused" mark="required" options={[{ id: "base", label: t("Base · practicar") }, { id: "focused", label: t("Enfoque · reforzar") }, { id: "intensive", label: t("Intensivo · práctica y revisión") }]} />
 <DatePicker label="Fecha objetivo" name="due_at" mark="required" />
 <Select label="Equipo interno" name="team_id" defaultValue="" options={[{ id: String(""), label: t("Sin equipo / asignación individual") }, ...teams.map((t) => ({ id: String(t.id), label: t.name }))]} />
 </div>
 <p>La asignación a equipos solo alcanza integrantes activos del equipo autorizado. La prioridad cambia el plan de práctica, no inventa competencias ni elimina formación básica.</p>
 <Button type="submit">Guardar plan de prueba</Button>
 <p role="note">Este planificador solo funciona en sandbox tras habilitación expresa y migración verificada. No certifica, no envía notificaciones y no desbloquea cursos pendientes.</p>
 </form></section></LocalizedServer>;
}
