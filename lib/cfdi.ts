/** CFDI 4.0 helpers. Parsing and drafting only: a CFDI is fiscal only once a PAC stamps it and SAT reports it «Vigente». */
export type CfdiType='I'|'E'|'P';
export type CfdiRecord={
 fiscal_uuid:string|null;cfdi_type:CfdiType;series:string|null;folio:string|null;issued_at:string|null;
 issuer_rfc:string;issuer_name:string;issuer_regime:string;receiver_rfc:string;receiver_name:string;receiver_regime:string;receiver_zip:string;
 cfdi_use:string;payment_method:'PUE'|'PPD'|null;payment_form:string|null;currency:string;exchange_rate:number|null;
 subtotal_cents:number;discount_cents:number;transferred_tax_cents:number;withheld_tax_cents:number;total_cents:number;review_reasons:string[];
};
export const RFC_PATTERN=/^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/;
export const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// SAT catalogue c_RegimenFiscal (current codes) and c_UsoCFDI used for CFDI 4.0.
export const REGIMES=new Set(['601','603','605','606','607','608','610','611','612','614','615','616','620','621','622','623','624','625','626']);
export const CFDI_USES=new Set(['G01','G02','G03','I01','I02','I03','I04','I05','I06','I07','I08','D01','D02','D03','D04','D05','D06','D07','D08','D09','D10','S01','CP01','CN01']);
export const PAYMENT_FORMS=new Set(['01','02','03','04','05','06','08','12','13','14','15','17','23','24','25','26','27','28','29','30','31','99']);
export const rfcOk=(s:string)=>RFC_PATTERN.test(s);
const MAX_XML=1_000_000;

function decode(s:string){
 return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,e:string)=>{const k=e.toLowerCase();
  if(k[0]==='#'){const n=k[1]==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<0x110000?String.fromCodePoint(n):'';}
  return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"} as Record<string,string>)[k];});
}
function tags(xml:string,name:string){
 const out:Record<string,string>[]=[];const re=new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${name}\\b([^>]*?)/?>`,'g');let m:RegExpExecArray|null;
 while((m=re.exec(xml))){const attrs:Record<string,string>={};const a=/([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;let x:RegExpExecArray|null;
  while((x=a.exec(m[1])))attrs[x[1]]=decode(x[3]??x[4]??'');out.push(attrs);}
 return out;
}
/** Exact decimal → integer cents (half up). Rejects exponents, signs and more than six decimals. */
export function decimalCents(s:string|undefined){
 if(s===undefined||!/^\d{1,14}(\.\d{1,6})?$/.test(s))throw Error('INVALID_AMOUNT');
 const [a,b='']=s.split('.');const micro=BigInt(a)*BigInt(1000000)+BigInt(b.padEnd(6,"0"));
 const cents=(micro+BigInt(5000))/BigInt(10000);if(cents>BigInt(Number.MAX_SAFE_INTEGER))throw Error('INVALID_AMOUNT');return Number(cents);
}
const opt=(s:string|undefined)=>s===undefined||s===''?null:s;

/** Reads the fiscal fields of a supplier CFDI 4.0 XML. The XML signature is not verified here: SAT status is the authority. */
export function parseCfdiXml(input:string,{expectedReceiverRfc}:{expectedReceiverRfc?:string}={}):CfdiRecord{
 if(typeof input!=='string'||!input.length||input.length>MAX_XML)throw Error('INVALID_XML');
 const xml=input.replace(/^﻿/,'');
 // No DTDs or entities: blocks XXE and entity expansion before any parsing happens.
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('UNSAFE_XML');
 const [c]=tags(xml,'Comprobante'),[issuer]=tags(xml,'Emisor'),[receiver]=tags(xml,'Receptor');
 if(!c||!issuer||!receiver)throw Error('NOT_CFDI');
 if(c.Version!=='4.0')throw Error('UNSUPPORTED_VERSION');
 const type=c.TipoDeComprobante;if(type!=='I'&&type!=='E'&&type!=='P')throw Error('UNSUPPORTED_TYPE');
 const stamp=tags(xml,'TimbreFiscalDigital')[0];const uuid=stamp?.UUID?.toLowerCase();
 if(!uuid||!UUID_PATTERN.test(uuid))throw Error('NOT_STAMPED');
 const issuerRfc=(issuer.Rfc??'').toUpperCase(),receiverRfc=(receiver.Rfc??'').toUpperCase();
 if(!rfcOk(issuerRfc)||!rfcOk(receiverRfc))throw Error('INVALID_RFC');
 const reasons:string[]=[];
 const taxes=tags(xml,'Impuestos').find(t=>'TotalImpuestosTrasladados' in t||'TotalImpuestosRetenidos' in t);
 const subtotal=decimalCents(c.SubTotal),discount=c.Descuento?decimalCents(c.Descuento):0,total=decimalCents(c.Total);
 const transferred=taxes?.TotalImpuestosTrasladados?decimalCents(taxes.TotalImpuestosTrasladados):0,withheld=taxes?.TotalImpuestosRetenidos?decimalCents(taxes.TotalImpuestosRetenidos):0;
 if(Math.abs(subtotal-discount+transferred-withheld-total)>1)reasons.push('TOTAL_MISMATCH');
 if(/<(?:[\w-]+:)?ImpuestosLocales\b/.test(xml))reasons.push('LOCAL_TAXES');
 const currency=(c.Moneda??'').toUpperCase();if(!/^[A-Z]{3}$/.test(currency)||currency==='XXX'&&type!=='P')throw Error('INVALID_CURRENCY');
 let fx:number|null=null;if(currency!=='MXN'&&currency!=='XXX'){fx=Number(c.TipoCambio);if(!c.TipoCambio||!/^\d{1,4}(\.\d{1,6})?$/.test(c.TipoCambio)||!(fx>0)){fx=null;reasons.push('FX_MISSING');}}
 if(expectedReceiverRfc&&receiverRfc!==expectedReceiverRfc.toUpperCase())reasons.push('RECEIVER_NOT_ENTITY');
 const regime=receiver.RegimenFiscalReceptor??'',use=receiver.UsoCFDI??'',zip=receiver.DomicilioFiscalReceptor??'';
 if(!REGIMES.has(issuer.RegimenFiscal??'')||!REGIMES.has(regime))reasons.push('UNKNOWN_REGIME');
 if(!CFDI_USES.has(use))reasons.push('UNKNOWN_USE');
 const method=c.MetodoPago==='PUE'||c.MetodoPago==='PPD'?c.MetodoPago:null;if(type==='I'&&!method)reasons.push('PAYMENT_METHOD_MISSING');
 const form=opt(c.FormaPago);if(form&&!PAYMENT_FORMS.has(form))reasons.push('UNKNOWN_PAYMENT_FORM');
 const issuedAt=c.Fecha&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(c.Fecha)?c.Fecha+'-06:00':null;if(!issuedAt)reasons.push('INVALID_DATE');
 const text=(s:string|undefined,max:number)=>(s??'').trim().slice(0,max);
 return {fiscal_uuid:uuid,cfdi_type:type,series:opt(text(c.Serie,25)),folio:opt(text(c.Folio,40)),issued_at:issuedAt,
  issuer_rfc:issuerRfc,issuer_name:text(issuer.Nombre,300)||issuerRfc,issuer_regime:/^\d{3}$/.test(issuer.RegimenFiscal??'')?issuer.RegimenFiscal:'000',
  receiver_rfc:receiverRfc,receiver_name:text(receiver.Nombre,300)||receiverRfc,receiver_regime:/^\d{3}$/.test(regime)?regime:'000',receiver_zip:/^\d{5}$/.test(zip)?zip:'00000',
  cfdi_use:/^([A-Z]{1,2}\d{2})$/.test(use)?use:'S01',payment_method:method,payment_form:form&&/^\d{2}$/.test(form)?form:null,
  currency:currency==='XXX'?'MXN':currency,exchange_rate:currency==='MXN'||currency==='XXX'?null:fx,
  subtotal_cents:subtotal,discount_cents:discount,transferred_tax_cents:transferred,withheld_tax_cents:withheld,total_cents:total,review_reasons:reasons};
}

export type Issuer={rfc:string;name:string;regime:string;zip:string};
export type DraftConcept={product_code:string;description:string;quantity:number;unit_price_cents:number;iva_rate:0|0.16};
export type DraftInput={receiver_rfc:string;receiver_name:string;receiver_regime:string;receiver_zip:string;cfdi_use:string;payment_method:'PUE'|'PPD';payment_form:string;series:string|null;source_reference:string|null;concepts:DraftConcept[]};
export function issuerFromEnv(env:Record<string,string|undefined>=process.env):Issuer|null{
 const issuer={rfc:(env.GARCILOGA_CFDI_ISSUER_RFC??'').toUpperCase(),name:(env.GARCILOGA_CFDI_ISSUER_NAME??'').trim(),regime:env.GARCILOGA_CFDI_ISSUER_REGIME??'',zip:env.GARCILOGA_CFDI_ISSUER_ZIP??''};
 return rfcOk(issuer.rfc)&&issuer.name.length>=2&&REGIMES.has(issuer.regime)&&/^\d{5}$/.test(issuer.zip)?issuer:null;
}
/** Builds an issued CFDI draft in MXN with integer arithmetic. Totals are per concept, as the PAC recomputes them. */
export function buildCfdiDraft(issuer:Issuer,input:DraftInput){
 const receiverRfc=input.receiver_rfc.toUpperCase();
 if(!rfcOk(receiverRfc)||input.receiver_name.trim().length<1||input.receiver_name.length>300||!REGIMES.has(input.receiver_regime)||!/^\d{5}$/.test(input.receiver_zip)||!CFDI_USES.has(input.cfdi_use)||!['PUE','PPD'].includes(input.payment_method)||!PAYMENT_FORMS.has(input.payment_form))throw Error('INVALID_RECEIVER');
 // SAT rule: PPD invoices are issued with payment form 99 «Por definir».
 if(input.payment_method==='PPD'&&input.payment_form!=='99'||input.payment_method==='PUE'&&input.payment_form==='99')throw Error('INVALID_PAYMENT_FORM');
 if(!input.concepts.length||input.concepts.length>20)throw Error('INVALID_CONCEPTS');
 let subtotal=0,tax=0;
 const items=input.concepts.map(c=>{
  if(!/^\d{8}$/.test(c.product_code)||c.description.trim().length<3||c.description.length>1000||!Number.isInteger(c.quantity)||c.quantity<1||c.quantity>10000||!Number.isSafeInteger(c.unit_price_cents)||c.unit_price_cents<1||!(c.iva_rate===0||c.iva_rate===0.16))throw Error('INVALID_CONCEPT');
  const base=c.unit_price_cents*c.quantity,iva=c.iva_rate?Math.round(base*16/100):0;subtotal+=base;tax+=iva;
  return {...c,description:c.description.trim(),base_cents:base,iva_cents:iva,total_cents:base+iva};
 });
 const record:CfdiRecord={fiscal_uuid:null,cfdi_type:'I',series:input.series,folio:null,issued_at:null,issuer_rfc:issuer.rfc,issuer_name:issuer.name,issuer_regime:issuer.regime,
  receiver_rfc:receiverRfc,receiver_name:input.receiver_name.trim(),receiver_regime:input.receiver_regime,receiver_zip:input.receiver_zip,cfdi_use:input.cfdi_use,
  payment_method:input.payment_method,payment_form:input.payment_form,currency:'MXN',exchange_rate:null,subtotal_cents:subtotal,discount_cents:0,transferred_tax_cents:tax,withheld_tax_cents:0,total_cents:subtotal+tax,review_reasons:[]};
 return {record,items};
}
const amount=(c:number)=>Number((c/100).toFixed(2));
/** Facturama API 3 (CFDI 4.0) request body for an issued draft. */
export function facturamaPayload(issuer:Issuer,draft:ReturnType<typeof buildCfdiDraft>){
 const r=draft.record;
 return {Serie:r.series??undefined,Currency:'MXN',ExpeditionPlace:issuer.zip,PaymentForm:r.payment_form,PaymentMethod:r.payment_method,CfdiType:'I',
  Receiver:{Rfc:r.receiver_rfc,Name:r.receiver_name,CfdiUse:r.cfdi_use,FiscalRegime:r.receiver_regime,TaxZipCode:r.receiver_zip},
  Items:draft.items.map(i=>({ProductCode:i.product_code,Description:i.description,UnitCode:'E48',Unit:'Unidad de servicio',Quantity:i.quantity,UnitPrice:amount(i.unit_price_cents),Subtotal:amount(i.base_cents),
   TaxObject:'02',Taxes:[{Name:'IVA',Rate:i.iva_rate,Base:amount(i.base_cents),Total:amount(i.iva_cents),IsRetention:false}],Total:amount(i.total_cents)}))};
}
export function satExpression(r:{issuer_rfc:string;receiver_rfc:string;total_cents:number;fiscal_uuid:string}){
 // Sent inside CDATA: separators stay literal; an «&» inside an RFC is escaped as SAT requires.
 const esc=(s:string)=>s.replaceAll('&','&amp;');
 return `?re=${esc(r.issuer_rfc)}&rr=${esc(r.receiver_rfc)}&tt=${(r.total_cents/100).toFixed(2)}&id=${r.fiscal_uuid.toUpperCase()}`;
}
export function satStatusFromResponse(xml:string):'vigente'|'cancelado'|'no_encontrado'|'error'{
 const m=/<(?:[\w-]+:)?Estado>([^<]{1,40})<\//.exec(xml);const v=(m?.[1]??'').trim().toLowerCase();
 if(v==='vigente')return 'vigente';if(v==='cancelado')return 'cancelado';if(v.startsWith('no encontrado'))return 'no_encontrado';return 'error';
}
export const REVIEW_LABELS:Record<string,string>={TOTAL_MISMATCH:'Total no cuadra con subtotal e impuestos',LOCAL_TAXES:'Incluye impuestos locales',FX_MISSING:'Sin tipo de cambio',RECEIVER_NOT_ENTITY:'El receptor no es la entidad configurada',UNKNOWN_REGIME:'Régimen fiscal no reconocido',UNKNOWN_USE:'Uso CFDI no reconocido',PAYMENT_METHOD_MISSING:'Sin método de pago',UNKNOWN_PAYMENT_FORM:'Forma de pago no reconocida',INVALID_DATE:'Fecha no válida'};
