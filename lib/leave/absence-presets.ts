/**
 * Plantillas iniciales de tipos de ausencia para el constructor de políticas.
 * Inspiradas en situaciones frecuentes de RR. HH.; no copian diseño ni textos
 * comerciales de proveedores. No crean políticas, asignaciones, derechos
 * económicos ni permisos automáticamente.
 *
 * Cada tipo se materializa como una política versionada de Time Off utilizando
 * categorías y motores que ya existen, con revisión y asignación de RR. HH.
 */
export type AbsencePreset = {
  id:string; label:string; description:string; group:"Tiempo libre"|"Salud y familia"|"Permisos especiales";
  category:"VACATION_STATUTORY"|"PERSONAL_PTO"|"SICK_LEAVE_COMPANY"|
   "SICK_LEAVE_SOCIAL_SECURITY"|"MATERNITY_PATERNITY"|"BEREAVEMENT"|"UNPAID_LEAVE"|"JURY_DUTY_CIVIC";
  paidByDefault:boolean; requireAttachment:boolean; allowHourly:boolean;
  frequency:"ANNUAL_ANNIVERSARY"|"NONE_UNLIMITED";
};

export const ABSENCE_PRESETS:readonly AbsencePreset[]=[
 {id:"vacaciones",label:"Vacaciones",description:"Descanso anual conforme a la política y antigüedad.",group:"Tiempo libre",category:"VACATION_STATUTORY",paidByDefault:true,requireAttachment:false,allowHourly:false,frequency:"ANNUAL_ANNIVERSARY"},
 {id:"personal",label:"Permiso personal",description:"Gestiones personales y permisos extraordinarios.",group:"Tiempo libre",category:"PERSONAL_PTO",paidByDefault:true,requireAttachment:false,allowHourly:true,frequency:"NONE_UNLIMITED"},
 {id:"cumpleanos",label:"Cumpleaños",description:"Día libre opcional como beneficio empresarial.",group:"Tiempo libre",category:"PERSONAL_PTO",paidByDefault:true,requireAttachment:false,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"matrimonio",label:"Matrimonio",description:"Permiso especial por celebración de matrimonio.",group:"Tiempo libre",category:"PERSONAL_PTO",paidByDefault:true,requireAttachment:true,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"mudanza",label:"Mudanza",description:"Ausencia programada por cambio de domicilio.",group:"Tiempo libre",category:"PERSONAL_PTO",paidByDefault:true,requireAttachment:false,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"enfermedad",label:"Enfermedad",description:"Ausencias por enfermedad bajo reglas empresariales.",group:"Salud y familia",category:"SICK_LEAVE_COMPANY",paidByDefault:false,requireAttachment:true,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"incapacidad",label:"Incapacidad médica",description:"Incapacidad documentada por seguridad social.",group:"Salud y familia",category:"SICK_LEAVE_SOCIAL_SECURITY",paidByDefault:false,requireAttachment:true,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"cita_medica",label:"Cita médica",description:"Visita médica de unas horas o una jornada.",group:"Salud y familia",category:"SICK_LEAVE_COMPANY",paidByDefault:true,requireAttachment:false,allowHourly:true,frequency:"NONE_UNLIMITED"},
 {id:"maternidad_paternidad",label:"Maternidad / paternidad",description:"Permiso parental sujeto a normativa y política aplicables.",group:"Salud y familia",category:"MATERNITY_PATERNITY",paidByDefault:false,requireAttachment:true,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"duelo",label:"Duelo familiar",description:"Permiso por fallecimiento de un familiar.",group:"Salud y familia",category:"BEREAVEMENT",paidByDefault:true,requireAttachment:false,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"cuidado_familiar",label:"Cuidados familiares",description:"Atención urgente a familiares o dependientes.",group:"Salud y familia",category:"PERSONAL_PTO",paidByDefault:false,requireAttachment:false,allowHourly:true,frequency:"NONE_UNLIMITED"},
 {id:"sin_goce",label:"Permiso sin goce de sueldo",description:"Ausencia sin clasificación remunerada.",group:"Permisos especiales",category:"UNPAID_LEAVE",paidByDefault:false,requireAttachment:false,allowHourly:false,frequency:"NONE_UNLIMITED"},
 {id:"deber_civico",label:"Deber cívico",description:"Obligaciones cívicas o citatorios oficiales.",group:"Permisos especiales",category:"JURY_DUTY_CIVIC",paidByDefault:false,requireAttachment:true,allowHourly:true,frequency:"NONE_UNLIMITED"},
 {id:"formacion_externa",label:"Formación externa",description:"Actividad formativa fuera del centro de trabajo.",group:"Permisos especiales",category:"PERSONAL_PTO",paidByDefault:true,requireAttachment:false,allowHourly:true,frequency:"NONE_UNLIMITED"},
 {id:"voluntariado",label:"Voluntariado",description:"Permiso opcional para actividades comunitarias.",group:"Permisos especiales",category:"PERSONAL_PTO",paidByDefault:false,requireAttachment:false,allowHourly:true,frequency:"NONE_UNLIMITED"}
] as const;

export const ABSENCE_PRESET_GROUPS=["Tiempo libre","Salud y familia","Permisos especiales"] as const;
export const findAbsencePreset=(id:string)=>ABSENCE_PRESETS.find(p=>p.id===id);
