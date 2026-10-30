import {createAdminSupabase} from '../../../lib/admin';
import {slackEnabled} from '../../../lib/slack-tenant-server';

type Connection={slack_team_name:string;slack_team_id:string;connected_at:string;disconnected_at:string|null};
export default async function SlackConnection({organizationId,feedback}:{organizationId:string;feedback?:string}) {
  // The parent page validates the current company admin before rendering this.
  const admin=createAdminSupabase();
  const {data,error}=await admin.from('organization_slack_connections')
    .select('slack_team_name,slack_team_id,connected_at,disconnected_at')
    .eq('organization_id',organizationId).maybeSingle();
  if (error) return null; // Migration is not installed; no broken public UI.
  const conn=data as Connection|null;
  const active=Boolean(conn && !conn.disconnected_at);
  if (!slackEnabled() && !active) return null;
  const status:Record<string,string>={
    connected:'Slack conectado correctamente.',
    disconnected:'Slack desconectado: no se enviarán avisos.',
    conflict:'Este workspace ya está asociado a otra empresa de Garciloga.',
    denied:'La instalación no fue autorizada por Slack.',
    failed:'No se completó la conexión. Inténtalo de nuevo.',
    unavailable:'No había una conexión activa.'
  };
  return <section className="card" aria-labelledby="company-slack-heading">
    <h2 id="company-slack-heading">Integración con Slack</h2>
    <p>Cada empresa administra su propio espacio de trabajo. Garciloga nunca comparte datos entre compañías.</p>
    {feedback && status[feedback] && <p role="status">{status[feedback]}</p>}
    {active ? <>
      <p>Conectado a: <strong translate="no">{conn!.slack_team_name}</strong></p>
      <p>Identificador: <code>{conn!.slack_team_id}</code></p>
      <p>Instalado: <time dateTime={conn!.connected_at}>{new Date(conn!.connected_at).toLocaleDateString('es-MX')}</time></p>
      <p>La mensajería automática y Nara en Slack todavía no están activadas.</p>
      <form method="post" action={'/api/company/'+organizationId+'/slack/disconnect'}>
        <button type="submit" className="btn secondary">Desconectar Slack</button>
      </form>
    </> : <form method="post" action={'/api/company/'+organizationId+'/slack/connect'}>
      <button type="submit" className="btn">Conectar con Slack</button>
    </form>}
  </section>;
}
