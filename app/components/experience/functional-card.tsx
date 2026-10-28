import Link from 'next/link';

/** Solo datos y rutas autorizadas por el servidor. No infiere progreso ni permisos. */
export type FunctionalCardProps = {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  action: string;
  metric?: string;
  tone?: 'default' | 'prisma';
};

export default function FunctionalCard({
  eyebrow,title,description,href,action,metric,tone='default',
}:FunctionalCardProps){
  return <article className={'gx-function-card'+(tone==='prisma'?' gx-function-card--prisma':'')}>
    <div className="gx-function-card-head">
      <span className="gx-function-card-eyebrow">{eyebrow}</span>
      {metric ? <span className="gx-function-card-metric">{metric}</span> : null}
    </div>
    <h3>{title}</h3>
    <p>{description}</p>
    <Link prefetch={false} href={href} className="gx-function-card-link">
      <span>{action}</span><span aria-hidden="true">→</span>
    </Link>
  </article>;
}
