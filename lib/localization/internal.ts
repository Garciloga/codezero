import es from './internal-es.json';
import en from './internal-en.json';
import pt from './internal-pt.json';
import fr from './internal-fr.json';
export function internalCopy(locale:string){
 switch(locale){case 'en':return en;case 'pt':return pt;case 'fr':return fr;default:return es;}
}
