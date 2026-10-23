import { translatedMetadata } from '../../../lib/localization/metadata';
import type { ReactNode } from "react";
import { publicMetadata } from "../../../lib/public-metadata";
import LocalizedContent from "../../components/localization/server";
import { ssoEnabled } from "../../../lib/integrations-core";

export async function generateMetadata() { return translatedMetadata(publicMetadata("Entrar o crear cuenta", "Accede a Garciloga o crea tu cuenta para empezar gratis con el Nivel 1.", "/login")); }

export default function LoginLayout({ children }: { children: ReactNode }) {
  if (!ssoEnabled()) return children;
  // RV-3 SSO: only rendered when the platform switch is on; the API also checks the verified domain.
  return <>{children}<LocalizedContent><section className="wrap"><form className="card" method="post" action="/api/auth/sso" style={{maxWidth:480,margin:'0 auto 40px'}}>
    <h2>Entrar con la cuenta de tu empresa</h2><label>Correo de trabajo<input type="email" name="email" required maxLength={200} autoComplete="email"/></label>
    <button className="btn secondary">Continuar con SSO</button></form></section></LocalizedContent></>;
}
