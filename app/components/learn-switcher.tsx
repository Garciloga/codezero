import LocalizedServer from "./localization/server";
import Link from "next/link";
import {roleTrainingEnabled} from "../../lib/role-training-policy";

/** Rediseño móvil A: selector «Mi ruta · Cursos · Prácticas» arriba de cada sección de Aprender.
 * Solo navegación entre pantallas que ya existen; cada destino conserva sus permisos.
 * En escritorio se oculta (la barra lateral ya cubre estos destinos). */
export default function LearnSwitcher({current}:{current:"route"|"courses"|"practice"}){
  const items=[
    {id:"route",href:roleTrainingEnabled()?"/positions":"/pasaporte",label:"Mi ruta"},
    {id:"courses",href:"/courses",label:"Cursos"},
    {id:"practice",href:"/practicar",label:"Prácticas"},
  ] as const;
  return <LocalizedServer><nav className="gx-learn-switcher" aria-label="Secciones de Aprender">
    {items.map(i=><Link prefetch={false} key={i.id} href={i.href} aria-current={i.id===current?"page":undefined}>{i.label}</Link>)}
  </nav></LocalizedServer>;
}
