import {teamAttendanceText} from './team-attendance.ts';
import {COLUMN,fill,type ClockText,type Row} from './clock-panel.ts';
/**
 * Textos de «Historial de asistencia». Lo compartido sale de team-attendance.
 * Se usa solo en el servidor: el cliente recibe únicamente los textos de DOWNLOAD_KEYS.
 */
export const HISTORY_COPY:Readonly<Record<string,Row>>={
 // Encabezado y periodo
 'GARCILOGA · CONTROL HORARIO':['GARCILOGA · TIME TRACKING','GARCILOGA · CONTROLE DE PONTO','GARCILOGA · SUIVI DU TEMPS'],
 'Historial de asistencia':['Attendance history','Histórico de presença','Historique de présence'],
 'Historial de {x}':['{x}’s history','Histórico de {x}','Historique de {x}'],
 'Hoja de tiempo del periodo: turnos, marcas reales, horas previstas vs. trabajadas, horas extra, ausencias, anomalías y correcciones. Solo lectura. Nada se estima antes del ingreso ni después de la baja.':['Timesheet for the period: shifts, actual records, planned vs. worked hours, overtime, absences, issues and corrections. Read only. Nothing is estimated before the hire date or after leaving.','Folha de ponto do período: turnos, registros reais, horas previstas e trabalhadas, horas extras, ausências, anomalias e correções. Somente leitura. Nada é estimado antes da admissão nem depois do desligamento.','Feuille de temps de la période : services, pointages réels, heures prévues et travaillées, heures supplémentaires, absences, anomalies et corrections. Lecture seule. Rien n’est estimé avant l’embauche ni après le départ.'],
 'Volver a asistencia del equipo':['Back to team attendance','Voltar à presença da equipe','Retour à la présence de l’équipe'],
 'Volver a mi asistencia':['Back to my attendance','Voltar à minha presença','Retour à ma présence'],
 'Selector de periodo':['Period selector','Seletor de período','Sélecteur de période'],
 'Mes anterior':['Previous month','Mês anterior','Mois précédent'],
 'Mes siguiente':['Next month','Próximo mês','Mois suivant'],
 'Hasta el mes actual':['Up to the current month','Até o mês atual','Jusqu’au mois en cours'],
 'Volver a vista mensual':['Back to monthly view','Voltar à visão mensal','Retour à la vue mensuelle'],
 'Ver rango':['View range','Ver intervalo','Voir la plage'],
 'Máximo 62 días.':['Up to 62 days.','Máximo de 62 dias.','62 jours maximum.'],
 'Rango no válido':['Invalid range','Intervalo inválido','Plage non valide'],
 'Indica fechas válidas con «desde» anterior o igual a «hasta» y un máximo de 62 días.':['Enter valid dates, with “from” on or before “to” and up to 62 days.','Informe datas válidas, com «de» anterior ou igual a «até» e no máximo 62 dias.','Indiquez des dates valides, avec « du » antérieur ou égal à « au » et 62 jours maximum.'],
 'No se pudo consultar el periodo':['The period couldn’t be loaded','Não foi possível consultar o período','Impossible de consulter la période'],
 'El periodo tiene demasiados registros para mostrarse completo; acota el rango.':['The period has too many records to show in full; shorten the range.','O período tem registros demais para ser exibido por completo; reduza o intervalo.','La période contient trop d’enregistrements pour être affichée en entier ; réduisez la plage.'],
 'Intenta de nuevo.':['Try again.','Tente novamente.','Réessayez.'],
 'No se muestran ceros ni totales estimados mientras la consulta no sea confiable.':['Zeros or estimated totals aren’t shown until the data is reliable.','Zeros ou totais estimados não são exibidos enquanto a consulta não for confiável.','Aucun zéro ni total estimé n’est affiché tant que les données ne sont pas fiables.'],
 // Datos laborales y resumen
 'Datos laborales':['Employment details','Dados trabalhistas','Données d’emploi'],
 'N.º {x}':['No. {x}','N.º {x}','N° {x}'],
 'Activo':['Active','Ativo','Actif'],
 'Exempleado':['Former employee','Ex-funcionário','Ancien employé'],
 'Ingreso:':['Hired:','Admissão:','Embauche :'],
 'Sin fecha de ingreso confirmada':['No confirmed hire date','Sem data de admissão confirmada','Aucune date d’embauche confirmée'],
 'Baja:':['Left:','Desligamento:','Départ :'],
 '{x} registro(s) caen fuera de la vigencia contractual y no se contabilizan.':['{x} record(s) fall outside the contract dates and aren’t counted.','{x} registro(s) estão fora da vigência do contrato e não são contabilizados.','{x} enregistrement(s) hors de la période du contrat ne sont pas comptabilisés.'],
 'Resumen del periodo':['Period summary','Resumo do período','Résumé de la période'],
 'Resumen':['Summary','Resumo','Résumé'],
 'Horas trabajadas':['Hours worked','Horas trabalhadas','Heures travaillées'],
 'Horas previstas (turnos programados)':['Planned hours (scheduled shifts)','Horas previstas (turnos programados)','Heures prévues (services planifiés)'],
 'Saldo (días cerrados)':['Balance (finished days)','Saldo (dias encerrados)','Solde (jours terminés)'],
 'Horas extra calculadas':['Calculated overtime','Horas extras calculadas','Heures supplémentaires calculées'],
 'Ausencias aprobadas (días)':['Approved absences (days)','Ausências aprovadas (dias)','Absences approuvées (jours)'],
 'Pendientes e incidencias':['Pending items and issues','Pendências e ocorrências','Éléments en attente et incidents'],
 'Retardos':['Late arrivals','Atrasos','Retards'],
 'Anomalías pendientes / resueltas':['Issues pending / resolved','Anomalias pendentes / resolvidas','Anomalies en attente / résolues'],
 'Horas extra solicitadas: pendientes':['Overtime requested: pending','Horas extras solicitadas: pendentes','Heures supplémentaires demandées : en attente'],
 'Aprobadas / rechazadas':['Approved / rejected','Aprovadas / recusadas','Approuvées / refusées'],
 'Correcciones: pendientes / aprobadas / rechazadas':['Corrections: pending / approved / rejected','Correções: pendentes / aprovadas / recusadas','Corrections : en attente / approuvées / refusées'],
 // Gráficas
 'Gráficas del periodo':['Period charts','Gráficos do período','Graphiques de la période'],
 'Horas trabajadas por día':['Hours worked per day','Horas trabalhadas por dia','Heures travaillées par jour'],
 'Horas trabajadas frente a previstas':['Hours worked compared with planned','Horas trabalhadas em relação às previstas','Heures travaillées par rapport aux heures prévues'],
 'de lo previsto':['of planned','do previsto','du prévu'],
 'Restantes':['Remaining','Restantes','Restantes'],
 'Últimos {x} días con turno o jornada registrada. Los días sin marcas se muestran como «—».':['Last {x} days with a shift or recorded workday. Days without records are shown as “—”.','Últimos {x} dias com turno ou jornada registrada. Os dias sem registros aparecem como «—».','{x} derniers jours avec un service ou une journée enregistrée. Les jours sans pointage sont affichés « — ».'],
 // Firma y detalle diario
 'Firma del periodo':['Period sign-off','Assinatura do período','Signature de la période'],
 'No hay periodos de nómina que apliquen a este rango.':['No payroll periods apply to this range.','Não há períodos da folha de pagamento aplicáveis a este intervalo.','Aucune période de paie ne correspond à cette plage.'],
 'firmó {x}':['signed {x}','assinou {x}','signé {x}'],
 'aprobó {x}':['approved {x}','aprovou {x}','approuvé {x}'],
 'Sin firma registrada':['No sign-off recorded','Sem assinatura registrada','Aucune signature enregistrée'],
 'Pendiente de firma':['Waiting to be signed','Pendente de assinatura','En attente de signature'],
 'Firmada por la persona':['Signed by the employee','Assinada pela pessoa','Signée par la personne'],
 'Aprobada por supervisión':['Approved by supervisor','Aprovada pela supervisão','Approuvée par la supervision'],
 'En disputa':['Disputed','Em disputa','En litige'],
 'Detalle diario':['Daily details','Detalhe diário','Détail quotidien'],
 'No hay turnos ni jornadas registradas en el periodo.':['There are no shifts or workdays recorded in this period.','Não há turnos nem jornadas registradas no período.','Aucun service ni aucune journée enregistrés sur la période.'],
 'Día':['Day','Dia','Jour'],
 'Turno':['Shift','Turno','Service'],
 'Marcas':['Records','Registros','Pointages'],
 'Trabajado / Previsto':['Worked / Planned','Trabalhado / Previsto','Travaillé / Prévu'],
 'Correcciones':['Corrections','Correções','Corrections'],
 'hoy':['today','hoje','aujourd’hui'],
 'Sin turno':['No shift','Sem turno','Sans service'],
 'Sin marcas':['No records','Sem registros','Aucun pointage'],
 'Vacaciones / permiso':['Vacation / time off','Férias / licença','Congés / absence'],
 'Ausencia autorizada':['Authorized absence','Ausência autorizada','Absence autorisée'],
 'Pendiente de aprobación':['Waiting for approval','Pendente de aprovação','En attente d’approbation'],
 'Interrumpida por incapacidad':['Interrupted by sick leave','Interrompida por licença médica','Interrompue par un arrêt maladie'],
 'Sin identificar':['Not identified','Não identificado','Non identifié'],
 'App':['App','App','App'],
 'Kiosco':['Kiosk','Quiosque','Borne'],
 'Corrección':['Correction','Correção','Correction'],
 'Cierre automático':['Automatic close','Encerramento automático','Clôture automatique'],
 '{x} calculadas':['{x} calculated','{x} calculadas','{x} calculées'],
 'Aprobada con pago':['Approved with pay','Aprovada com pagamento','Approuvée avec paiement'],
 'Aprobada sin pago':['Approved without pay','Aprovada sem pagamento','Approuvée sans paiement'],
 'Justificada':['Excused','Justificada','Justifiée'],
 'Responsable':['Manager','Responsável','Responsable'],
 'solicitó {x}':['requested by {x}','solicitado por {x}','demandé par {x}'],
 'revisó {x}':['reviewed by {x}','revisado por {x}','examiné par {x}'],
 'Los fichajes originales se conservan; las correcciones se solicitan mediante el flujo autorizado. Periodo: {x} a {y}.':['Original records are kept; corrections are requested through the authorized workflow. Period: {x} to {y}.','Os registros originais são mantidos; as correções são solicitadas pelo fluxo autorizado. Período: {x} a {y}.','Les pointages d’origine sont conservés ; les corrections se demandent par le circuit autorisé. Période : {x} au {y}.'],
 // Carga
 'Cargando historial de asistencia…':['Loading attendance history…','Carregando histórico de presença…','Chargement de l’historique de présence…'],
 'Consultando turnos, marcas y registros del periodo.':['Checking shifts and records for the period.','Consultando turnos, registros e lançamentos do período.','Consultation des services et pointages de la période.'],
 // Descargas
 'Generando Excel…':['Generating Excel…','Gerando Excel…','Génération de l’Excel…'],
 'Generando PDF…':['Generating PDF…','Gerando PDF…','Génération du PDF…'],
 'El archivo supera el límite. Selecciona un periodo más corto.':['The file goes over the limit. Choose a shorter period.','O arquivo ultrapassa o limite. Selecione um período mais curto.','Le fichier dépasse la limite. Choisissez une période plus courte.'],
 'El PDF contiene caracteres no compatibles. Usa «Exportar Excel».':['The PDF contains unsupported characters. Use “Export Excel”.','O PDF contém caracteres não compatíveis. Use «Exportar Excel».','Le PDF contient des caractères non pris en charge. Utilisez « Exporter en Excel ».'],
 'El historial ya no está disponible para tu cuenta. Actualiza la página.':['The history is no longer available for your account. Refresh the page.','O histórico não está mais disponível para sua conta. Atualize a página.','L’historique n’est plus disponible pour votre compte. Actualisez la page.'],
 'No se pudo generar el archivo. Vuelve a intentar.':['The file couldn’t be generated. Try again.','Não foi possível gerar o arquivo. Tente novamente.','Impossible de générer le fichier. Réessayez.'],
 'No se pudo conectar. Vuelve a intentar cuando recuperes la conexión.':['Couldn’t connect. Try again when you’re back online.','Não foi possível conectar. Tente novamente quando recuperar a conexão.','Connexion impossible. Réessayez une fois la connexion rétablie.'],
};
/** Lo único que viaja al navegador para los botones de descarga. */
export const DOWNLOAD_KEYS=['Exportar Excel','Exportar PDF','Generando Excel…','Generando PDF…','El archivo supera el límite. Selecciona un periodo más corto.',
 'El PDF contiene caracteres no compatibles. Usa «Exportar Excel».','Se alcanzó el límite de solicitudes. Espera antes de volver a intentar.',
 'El historial ya no está disponible para tu cuenta. Actualiza la página.','No se pudo generar el archivo. Vuelve a intentar.',
 'No se recibió el archivo esperado. Actualiza la página y vuelve a intentar.','Se inició la descarga.',
 'No se pudo conectar. Vuelve a intentar cuando recuperes la conexión.'] as const;
const translators=new Map<string,ClockText>();
export function historyText(locale:string):ClockText{
 let found=translators.get(locale);
 if(!found){
  const column=COLUMN[locale],shared=teamAttendanceText(locale);
  found=(value,params)=>{
   const own=column===undefined?undefined:HISTORY_COPY[value]?.[column];
   return own===undefined?shared(value,params):fill(own,params);
  };
  translators.set(locale,found);
 }
 return found;
}
