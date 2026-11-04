import {createAdminSupabase} from '../../../lib/admin';
import {slackEnabled} from '../../../lib/slack-tenant-server';

type Connection={
 slack_team_name:string;slack_team_id:string;connected_at:string;disconnected_at:string|null;
 notification_channel_id:string|null;notification_channel_name:string|null;
 notification_categories:string[];notifications_enabled:boolean;last_test_at:string|null
};
const categories=[
 ['assignment','Asignaciones de aprendizaje'],
 ['certification','Certificaciones y logros'],
 ['ticket','Actualizaciones de tickets'],
 ['weekly','Resúmenes de progreso'],
 ['recognition','Reconocimientos']
] as const;
export default async function SlackConnection({organizationId,feedback}:{organizationId:string;feedback?:string}){
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('organization_slack_connections')
   .select('slack_team_name,slack_team_id,connected_at,disconnected_at,notification_channel_id,notification_channel_name,notification_categories,notifications_enabled,last_test_at')
   .eq('organization_id',organizationId).maybeSingle();
 if(error)return null;
 const connection=data as Connection|null,active=Boolean(connection&&!connection.disconnected_at);
 if(!slackEnabled()&&!active)return null;
 const status:Record<string,string>={
  connected:'Slack conectado correctamente.',
  disconnected:'Conexión local desconectada y credenciales eliminadas.',
  conflict:'Este workspace ya está asociado a otra empresa.',
  denied:'Slack no autorizó esta instalación.',
  failed:'No se completó la conexión.',
  unavailable:'No había una conexión activa.',
  configured:'Preferencias guardadas. Los avisos automáticos aún no están habilitados.',
  channel_invalid:'No fue posible verificar el canal. Invita primero al bot al canal público.',
  test_sent:'Mensaje de prueba confirmado por Slack.',
  test_failed:'Falló el envío de prueba. Revisa el canal o vuelve a autorizar.'
 };
 return <section className="card" aria-labelledby="company-slack-heading">
  <h2 id="company-slack-heading">Integración con Slack</h2>
  <p>Conecta el espacio de trabajo de tu empresa. No se comparten datos entre compañías.</p>
  {feedback&&status[feedback]&&<p role="status">{status[feedback]}</p>}
  {active ? <>
    <p>Conectado a: <strong translate="no">{connection!.slack_team_name}</strong></p>
    <p>Workspace: <code>{connection!.slack_team_id}</code></p>
    <p>Conectado: <time dateTime={connection!.connected_at}>{new Date(connection!.connected_at).toLocaleDateString('es-MX')}</time></p>
    <section aria-label="Canal de notificaciones empresariales">
     <h3>Canal y preferencias</h3>
     <p>Invita al bot Garciloga a un canal público de Slack. Copia el identificador del canal (comienza con C) y pégalo aquí. No se permiten canales compartidos con organizaciones externas.</p>
     <form method="post" action={'/api/company/'+organizationId+'/slack/preferences'}>
      <label>Identificador del canal
       <input name="channel_id" type="text" placeholder="C0123456789" pattern="C[A-Z0-9]{8,31}"
        maxLength={32} defaultValue={connection!.notification_channel_id??''}/>
      </label>
      {connection!.notification_channel_name&&<p>Canal actual: <strong translate="no">#{connection!.notification_channel_name}</strong></p>}
      <fieldset><legend>Eventos que deseas recibir cuando activemos las notificaciones</legend>
       {categories.map(([id,label])=><label key={id}>
         <input type="checkbox" name="category" value={id}
          defaultChecked={connection!.notification_categories?.includes(id)}/>{label}
       </label>)}
      </fieldset>
      <label><input name="enabled" type="checkbox" value="1"
       defaultChecked={connection!.notifications_enabled}/>Preparar notificaciones para este canal</label>
      <button className="btn secondary" type="submit">Guardar preferencias</button>
     </form>
     <p>Las notificaciones automáticas y Nara dentro de Slack todavía no están habilitadas.</p>
     {process.env.GARCILOGA_SLACK_TEST_SEND_ENABLED==='1'&&connection!.notification_channel_id&&<form method="post" action={'/api/company/'+organizationId+'/slack/test'}>
       <button className="btn secondary" type="submit">Enviar mensaje de prueba</button>
     </form>}
     {connection!.last_test_at&&<p>Última prueba: <time dateTime={connection!.last_test_at}>{new Date(connection!.last_test_at).toLocaleString('es-MX')}</time></p>}
    </section>
    <form method="post" action={'/api/company/'+organizationId+'/slack/disconnect'}>
      <button className="btn secondary" type="submit">Desconectar Slack de Garciloga</button>
    </form>
  </> : <form method="post" action={'/api/company/'+organizationId+'/slack/connect'}>
    <button className="btn" type="submit">Conectar con Slack</button>
  </form>}
 </section>;
}
