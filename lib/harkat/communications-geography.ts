/** Country and correspondence-language policy for Harkat.
 * Never infer a prospect's location from its email TLD, phone number, name or IP.
 * Country must be explicitly recorded by an owner or supplied by a trusted provider.
 */
export const HARKAT_MAIL_LANGUAGES=['es','en','pt','fr'] as const;
export type HarkatMailLanguage=typeof HARKAT_MAIL_LANGUAGES[number];
export const HARKAT_MAIL_LANGUAGE_NAMES:Record<HarkatMailLanguage,string>={
 es:'Español',en:'Inglés',pt:'Portugués',fr:'Francés'
};
const ISO2=(
 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');
const ISO_CODES=new Set(ISO2);
const ES_COUNTRIES=new Set('AR BO CL CO CR CU DO EC ES GQ GT HN MX NI PA PE PR PY SV UY VE'.split(' '));
const PT_COUNTRIES=new Set('AO BR CV GW MZ PT ST TL'.split(' '));
const FR_COUNTRIES=new Set('BJ BF CD CG CI FR GA GN ML NE SN TG'.split(' '));
export const isHarkatCountryCode=(x:unknown):x is string=>
 typeof x==='string'&&ISO_CODES.has(x);
export const isHarkatMailLanguage=(x:unknown):x is HarkatMailLanguage=>
 typeof x==='string'&&(HARKAT_MAIL_LANGUAGES as readonly string[]).includes(x);

/** English is the fallback for languages Garciloga does not offer;
 * multilingual countries default to English until the owner overrides it.
 */
export function defaultHarkatMailLanguage(countryCode:string):HarkatMailLanguage{
 if(ES_COUNTRIES.has(countryCode))return 'es';
 if(PT_COUNTRIES.has(countryCode))return 'pt';
 if(FR_COUNTRIES.has(countryCode))return 'fr';
 return 'en';
}
export function harkatCountryName(code:string,displayLocale='es'):string{
 if(!isHarkatCountryCode(code))return 'Sin identificar';
 return new Intl.DisplayNames([displayLocale],{type:'region'}).of(code)??code;
}
export function harkatCountryOptions(){
 return ISO2.map(code=>({code,name:harkatCountryName(code)}))
  .sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
const strip=(v:string)=>v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
 .replace(/\s+/g,' ');
/** Accept only a provider's explicit ISO code or known country name.
 * Missing/ambiguous information remains unidentified.
 */
export function countryFromApolloValue(input:unknown):string|null{
 if(typeof input!=='string')return null;
 const s=input.trim().toUpperCase();
 if(ISO_CODES.has(s))return s;
 const aliases:Record<string,string>={
  'usa':'US','united states of america':'US','estados unidos':'US',
  'uk':'GB','great britain':'GB','reino unido':'GB',
  'brasil':'BR','méxico':'MX','mexico':'MX','deutschland':'DE',
  'corea del sur':'KR','south korea':'KR',
  'republica dominicana':'DO','dominican republic':'DO',
  'emiratos arabes unidos':'AE','united arab emirates':'AE'
 };
 const key=strip(input);
 if(aliases[key])return aliases[key];
 for(const locale of ['en','es','pt','fr']){
  const names=new Intl.DisplayNames([locale],{type:'region'});
  for(const code of ISO2)if(strip(names.of(code)??'')===key)return code;
 }
 return null;
}
export type HarkatGeography={
 account_id:string;country_code:string;locale:HarkatMailLanguage;source:'manual'|'apollo';
 updated_at?:string
};
export function chooseHarkatGeoRecipients<T extends {account_id:string;email:string}>(
 recipients:T[],geographies:HarkatGeography[],language:HarkatMailLanguage,country:string|null,
 limit:number
):Array<T&{country_code:string;locale:HarkatMailLanguage}>{
 const index=new Map(geographies.map(x=>[x.account_id,x]));
 return recipients.flatMap(r=>{
  const g=index.get(r.account_id);
  if(!g||g.locale!==language||(country!==null&&g.country_code!==country))return [];
  return [{...r,country_code:g.country_code,locale:g.locale}];
 }).sort((a,b)=>a.email.localeCompare(b.email)||a.account_id.localeCompare(b.account_id)).slice(0,limit);
}
