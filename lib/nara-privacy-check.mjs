// Local-only privacy warning before an optional Nara -> support ticket handoff.
// This is a precaution, not a substitute for server-side validation or data redaction.
import {normalizeNaraText} from './nara-guidance.mjs';

export function inspectNaraSensitiveDetails(turns) {
  if(!Array.isArray(turns) || turns.length>4 ||
      turns.some(x=>typeof x!=='string' || x.length>280)) return Object.freeze(['Datos inválidos']);
  const text=turns.join('\n');
  const normalized=normalizeNaraText(text);
  const reasons=[];
  const credentialAssignment=/(?:^|[^a-z])(?:contrasena|password|clave(?: de acceso)?|token|api[\s_-]?key|secret(?:o)?|cvv|cvc|otp|codigo de verificacion)\s*(?::|=|\bes\b)\s*["']?([^\s"'<>]{4,})/i;
  const tokenPattern=/(?:\bBearer\s+[a-z0-9._\-]{12,}\b|\b(?:sk|rk)_(?:live|test)_[a-z0-9]{10,}\b|\beyJ[a-z0-9_-]{8,}\.eyJ[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\b)/i;
  if(credentialAssignment.test(normalized) || tokenPattern.test(text))
    reasons.push('Posible contraseña, código o clave de acceso');
  const possibleCards=text.match(/(?:\d[ -]?){13,19}/g)??[];
  if(possibleCards.some(value=>{
    const digits=value.replace(/\D/g,'');
    if(digits.length<13 || digits.length>19) return false;
    let sum=0, double=false;
    for(let i=digits.length-1;i>=0;i--){
      let number=Number(digits[i]);
      if(double){number*=2;if(number>9)number-=9;}
      sum+=number;double=!double;
    }
    return sum%10===0;
  })) reasons.push('Posible número de tarjeta de pago');
  return Object.freeze(reasons);
}
