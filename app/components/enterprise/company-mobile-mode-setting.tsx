import type {CompanyMobileExperience} from '../../../lib/company-mobile-experience';
import {mobileToolboxPaused} from '../../../lib/mobile-release';
import styles from './company-mobile-mode.module.css';
import { Button } from "../../ui";

export default function CompanyMobileModeSetting({
 organizationId,companyName,current,returnTo='settings',status
}:{
 organizationId:string;companyName:string;current:CompanyMobileExperience;
 returnTo?:'settings'|'profile';status?:string;
}){
 const paused=mobileToolboxPaused();
 return <section className={styles.panel} id={'experiencia-movil-'+organizationId}
   aria-labelledby={'mobile-preference-title-'+organizationId}>
   <div className={styles.heading}>
    <div><p className={styles.eyebrow}>MODALIDAD DE ACCESO · EMPLEADOS</p>
     <h2 id={'mobile-preference-title-'+organizationId}>Asignar experiencia a empleados</h2>
     <p>La modalidad elegida es obligatoria para los empleados de <strong translate="no">{companyName}</strong> en cualquier dispositivo. La elección es independiente para cada empresa.</p>
    </div>
    <span className={styles.selection}>Actual: {current==='classic'?'Clásico':'Pocket'}</span>
   </div>
   {status==='saved'&&<p role="status" className={styles.feedback}>Se guardó la experiencia móvil para esta empresa.</p>}
   {status==='error'&&<p role="alert" className={styles.feedback}>No se pudo guardar. Comprueba que la configuración de empresa esté disponible y vuelve a intentarlo.</p>}
   {paused&&<p role="status" className={styles.feedback}>La experiencia experimental está pausada globalmente; la selección Pocket surtirá efecto cuando se reactive.</p>}
   <form action="/api/company/mobile-experience" method="post" className={styles.form}>
    <input type="hidden" name="organization_id" value={organizationId}/>
    <input type="hidden" name="return_to" value={returnTo}/>
    <fieldset className={styles.options}>
     <legend>Perfil que se mostrará a tus empleados</legend>
     <label className={styles.option}>
       <input type="radio" name="experience" value="classic" defaultChecked={current==='classic'} required/>
       <span className={styles.optionBody}>
        <strong>Clásico · Experiencia actual</strong>
        <small>Conserva el diseño y la navegación móvil que ya conocen tus empleados.</small>
        <span className={styles.detail}>Ideal para mantener la experiencia actual sin cambios.</span>
       </span>
     </label>
     <label className={styles.option}>
       <input type="radio" name="experience" value="pocket" defaultChecked={current==='pocket'} required/>
       <span className={styles.optionBody}>
        <strong>Pocket · Nueva experiencia operativa</strong>
        <small>Pocket obligatorio para empleados: acceso directo a Mi día, Clock In, decisiones y módulos, sin selector Clásico.</small>
        <span className={styles.detail}>Time Off y Documentos aparecen como áreas principales; seguirán pendientes hasta que sean funcionales.</span>
       </span>
     </label>
    </fieldset>
    <div className={styles.footer}>
     <p>Los empleados no podrán cambiar a Clásico mientras Pocket esté asignado. Los dueños y administradores conservan la gestión empresarial y pueden cambiar esta configuración. No modifica permisos, licencias, datos ni cobros.</p>
     <Button type="submit">Guardar experiencia móvil</Button>
    </div>
   </form>
  </section>;
}
