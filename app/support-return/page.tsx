import LocalizedContent from '../components/localization/server';
import { Button } from "../ui";
export default function SupportReturn(){return <LocalizedContent><main className="wrap"><h1>Finalizar revisión de soporte</h1><p>La sesión de revisión terminó. Regresa a tu cuenta de propietario para continuar.</p><form method="post" action="/api/admin/users/return"><Button type="submit">Volver a mi cuenta de propietario</Button></form></main></LocalizedContent>;}
