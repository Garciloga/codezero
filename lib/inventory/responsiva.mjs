// Content of asset documents. Generic responsibilities; each company's policy prevails. Never states it is signed.
const TITLES={delivery:"Carta responsiva de entrega de equipo",loan:"Carta de préstamo de equipo",return:"Acuse de devolución de equipo",damage:"Acta de daños de equipo",retirement:"Acta de baja patrimonial"};
const COND={new:"Nuevo",good:"Bueno",fair:"Regular",damaged:"Dañado",lost:"Extraviado",maintenance:"Requiere mantenimiento"};
const SIGN_KIND={delivery:"SIGN",loan:"SIGN",return:"ACKNOWLEDGE",damage:"SIGN",retirement:"ACKNOWLEDGE"};
const KINDS=Object.keys(TITLES);
const v=x=>typeof x==="string"&&x.trim()?x.trim():"No registrado";
const day=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toLocaleDateString("es-MX",{timeZone:"America/Mexico_City",day:"numeric",month:"long",year:"numeric"}):"No registrada"};
function validateSource(s,kind){
 if(!KINDS.includes(kind)||!s||s.kind!==kind||typeof s.signer_id!=="string"||typeof s.signer_name!=="string"||!s.asset||typeof s.asset.tag!=="string"||typeof s.asset.name!=="string"||!Array.isArray(s.accessories))throw Error("Datos del documento inválidos.");
 return s;
}
function responsivaBlocks(kind,src,{issuedAt=new Date().toISOString(),damageNote=""}={}){
 const s=validateSource(src,kind),a=s.asset;
 const b=[{text:TITLES[kind],size:16,bold:true},{text:v(s.organization_name),size:11,gap:2},{text:`Fecha de emisión: ${day(issuedAt)}`,size:9}];
 const sec=t=>b.push({text:t,size:11,bold:true,gap:10});const line=t=>b.push({text:t});
 sec("Datos");
 line(`Empresa: ${v(s.organization_name)}`);line(`${kind==="retirement"?"Persona que aprobó la baja":"Colaborador"}: ${v(s.signer_name)}`);line(`Ubicación: ${v(s.location_name)}`);
 sec("Equipo");
 line(`Equipo: ${a.name} (código ${a.tag})`);line(`Marca: ${v(a.manufacturer)} · Modelo: ${v(a.model)}`);line(`Número de serie: ${v(a.serial)}`);
 line(`Condición física: ${COND[a.condition]??"No registrada"}`);
 line(`${kind==="return"?"Fecha de devolución":kind==="retirement"?"Fecha de baja":"Fecha de entrega"}: ${day(s.event_at)}`);
 if(kind==="loan")line(`Fecha límite de devolución: ${a.due_at?day(a.due_at):"No registrada"}`);
 sec("Accesorios");
 if(!s.accessories.length)line("Sin accesorios vinculados.");
 for(const x of s.accessories)line(`• ${v(x.name)} · código ${v(x.tag)} · serie ${v(x.serial)} · condición ${COND[x.condition]??"No registrada"}`);
 if(kind==="damage"){sec("Descripción del daño");line(damageNote.trim()||"Sin descripción.");}
 if(s.event_reason&&kind!=="damage"){sec("Observaciones");line(String(s.event_reason).slice(0,500));}
 sec("Responsabilidades");
 const resp={delivery:["Recibo el equipo y los accesorios descritos en la condición indicada.","Me comprometo a usarlos para actividades de trabajo, cuidarlos razonablemente y avisar de inmediato cualquier daño, falla, pérdida o robo.","Los devolveré cuando la empresa lo solicite o al terminar mi relación laboral, conforme a la política de la empresa."],
  loan:["Recibo el equipo en préstamo temporal y lo devolveré a más tardar en la fecha límite indicada.","Me comprometo a cuidarlo y avisar cualquier daño, falla, pérdida o robo."],
  return:["Confirmo la devolución del equipo y los accesorios descritos, en la condición registrada por la persona responsable de inventario.","Cualquier diferencia queda registrada como incidencia y se atiende conforme a la política de la empresa."],
  damage:["Se deja constancia de la condición y del daño descritos.","Este documento no determina responsabilidades ni descuentos; cualquier seguimiento se atiende conforme a la política de la empresa y la legislación aplicable."],
  retirement:["Se deja constancia de la baja autorizada del equipo descrito.","La baja fue aprobada por una persona distinta de quien la solicitó, según el registro de Inventory 360°."]}[kind];
 for(const r of resp)line(r);
 sec(SIGN_KIND[kind]==="SIGN"?"Firma":"Acuse");
 line(`Este documento queda pendiente de ${SIGN_KIND[kind]==="SIGN"?"firma electrónica simple":"acuse de recibo"} de ${v(s.signer_name)} en Garciloga (Mis firmas y acuses). No se considera firmado mientras esa confirmación no se registre.`);
 line("Garciloga registra la versión exacta del archivo (SHA-256), la fecha y el consentimiento al confirmar. Es una firma electrónica simple, no e.firma.");
 return b;
}
export {TITLES,SIGN_KIND,KINDS,responsivaBlocks,validateSource};
