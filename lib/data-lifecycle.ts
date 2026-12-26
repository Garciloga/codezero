/** LIF-01: data lifecycle for operational records only.
 * Learner evidence, certificates and accounts are NOT purged automatically: that depends on
 * the pending terms and privacy decision (aviso integral). These windows mirror
 * public.purge_operational_data() and must change together. */
export const DATA_LIFECYCLE=[
 {table:'retention_alerts',rule:'Alertas resueltas',days:180},
 {table:'company_import_batches',rule:'Registro de importaciones',days:365},
 {table:'crm_activities',rule:'Actividad de prospectos perdidos sin cambios',days:730},
 {table:'beta_feedback',rule:'Comentarios de la beta cerrada',days:365},
] as const;
export const DATA_LIFECYCLE_EXCLUDED=['Progreso, evidencias y certificados de alumnos','Cuentas y perfiles','Facturación y eventos de Stripe','Bitácora de auditoría de compañías'] as const;
