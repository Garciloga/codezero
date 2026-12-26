import {ImageResponse} from "next/og";
import type {EditorialTopic} from "../nara/editorial-intelligence";

export type NaraVisualChannel = "linkedin"|"facebook"|"instagram"|"tiktok";
export type NaraVisualLocale = "es"|"en";
export type NaraVisualVariant = "statement"|"question"|"path";

const creative = {
  decisions:{
    es:{title:"El futuro se construye con decisiones.",subtitle:"Explora caminos y reflexiona sobre las consecuencias de cada elección.",label:"MAPA DE DECISIONES"},
    en:{title:"Your future is shaped by decisions.",subtitle:"Explore paths and reflect on the consequences of every choice.",label:"DECISION MAP"}
  },
  teams:{
    es:{title:"Un equipo que aprende, evoluciona.",subtitle:"Conversa sobre fortalezas, colaboración y nuevas oportunidades de crecimiento.",label:"DESARROLLO DE EQUIPOS"},
    en:{title:"Teams evolve when they learn.",subtitle:"Start conversations about strengths, collaboration and new growth opportunities.",label:"TEAM DEVELOPMENT"}
  },
  growth:{
    es:{title:"Cada avance cuenta.",subtitle:"Reconoce pequeños logros y descubre nuevas formas de seguir creciendo.",label:"CRECIMIENTO PROFESIONAL"},
    en:{title:"Every step forward matters.",subtitle:"Recognize small wins and explore new ways to keep growing.",label:"PROFESSIONAL GROWTH"}
  },
  talent:{
    es:{title:"El talento es más que un currículum.",subtitle:"Descubre experiencias y capacidades que hacen única cada trayectoria.",label:"TALENTO Y TRAYECTORIAS"},
    en:{title:"Talent is more than a résumé.",subtitle:"Discover the experiences and capabilities behind every career journey.",label:"TALENT AND CAREERS"}
  }
} as const;
const questions={
  decisions:{es:"¿Qué decisión abrirá tu próximo camino?",en:"What decision will open your next path?"},
  teams:{es:"¿Cómo aprende tu equipo?",en:"How does your team learn?"},
  growth:{es:"¿Qué has aprendido esta semana?",en:"What have you learned this week?"},
  talent:{es:"¿Qué habilidades te distinguen?",en:"Which skills make you stand out?"}
} as const;
const branches={
  es:["EXPLORAR","APRENDER","EVOLUCIONAR"],
  en:["EXPLORE","LEARN","GROW"]
};
export function naraVisualDimensions(channel:NaraVisualChannel):{width:number;height:number}{
  if(channel==="tiktok")return {width:1080,height:1920};
  if(channel==="instagram")return {width:1080,height:1350};
  return {width:1200,height:675};
}
export function naraVisualAssetUrl(input:{
  topic:EditorialTopic;locale:NaraVisualLocale;
  channel:NaraVisualChannel;variant?:NaraVisualVariant
}):string{
  const {topic,locale,channel,variant="statement"}=input;
  if(!creative[topic]?.[locale]||!["linkedin","facebook","instagram","tiktok"].includes(channel)||
     !["statement","question","path"].includes(variant))
    throw Error("INVALID_NARA_VISUAL");
  return "/api/marketing/media/nara?"+new URLSearchParams({topic,locale,channel,variant}).toString();
}
export function renderNaraVisualAsset(input:{
  topic:EditorialTopic;locale:NaraVisualLocale;channel:NaraVisualChannel;
  variant:NaraVisualVariant
}):ImageResponse{
  const {topic,locale,channel,variant}=input;
  const copy=creative[topic]?.[locale];
  if(!copy||!["linkedin","facebook","instagram","tiktok"].includes(channel)||
     !["statement","question","path"].includes(variant))throw Error("INVALID_NARA_VISUAL");
  const {width,height}=naraVisualDimensions(channel);
  const portrait=height>width,short=height<1000;
  const title=variant==="question"?questions[topic][locale]:copy.title;
  const subtitle=variant==="path"
    ? locale==="es"?"Tu siguiente camino comienza con una conversación.":"Your next path starts with a conversation."
    : copy.subtitle;
  const titleSize=short?67:portrait?94:84;
  return new ImageResponse(
    <div style={{
      display:"flex",flexDirection:"column",width:"100%",height:"100%",
      position:"relative",overflow:"hidden",
      padding:short?"49px 60px":portrait?"85px 70px":"65px 68px",
      fontFamily:"Arial, sans-serif",color:"#f1fff8",
      background:"linear-gradient(145deg,#041f1a 0%,#074936 54%,#0c7150 100%)"
    }}>
      <div style={{display:"flex",position:"absolute",width:660,height:660,
        border:"4px solid rgba(151,255,180,0.12)",borderRadius:400,
        top:portrait?470:200,right:-240}}/>
      <div style={{display:"flex",position:"absolute",width:430,height:430,
        border:"4px solid rgba(151,255,180,0.16)",borderRadius:400,
        top:portrait?585:295,right:-95}}/>
      <div style={{display:"flex",alignItems:"center",gap:22}}>
        <div style={{display:"flex",justifyContent:"center",alignItems:"center",
          width:short?81:99,height:short?81:99,
          background:"#eafff0",borderRadius:26}}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 463 475" width={short?60:74} height={short?62:76}>
            <path fill="#005a46" fillRule="evenodd" d="M216,1 L172,10 L122,31 L82,59 L53,89 L25,132 L9,172 L0,221 L1,267 L9,305 L30,354 L58,393 L93,425 L141,453 L174,465 L225,474 L270,473 L314,464 L368,441 L414,408 L447,372 L461,351 L461,212 L291,212 L221,277 L345,277 L353,283 L356,291 L356,418 L353,426 L345,433 L334,433 L302,424 L228,395 L180,369 L141,340 L117,310 L105,278 L104,157 L76,190 L54,233 L61,201 L76,169 L99,137 L124,112 L153,92 L176,81 L226,69 L207,79 L192,94 L187,110 L187,147 L203,130 L223,119 L242,114 L272,113 L311,122 L335,135 L355,152 L431,86 L388,46 L361,29 L330,15 L272,1Z"/>
            <path fill="#81f3bd" fillRule="evenodd" d="M200,84 L196,88 L171,98 L148,114 L130,133 L124,148 L124,282 L127,294 L139,315 L155,331 L171,342 L202,355 L193,356 L146,343 L153,349 L158,347 L160,352 L156,351 L163,354 L165,358 L163,356 L167,353 L170,358 L167,359 L180,368 L239,399 L302,423 L334,432 L345,432 L352,426 L355,418 L354,287 L350,298 L331,321 L309,343 L287,356 L249,361 L215,359 L199,353 L188,340 L186,110 L191,94Z"/>
          </svg>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:4}}>
          <div style={{display:"flex",fontSize:short?57:65,fontWeight:800,letterSpacing:-2}}>Garciloga</div>
          <div style={{display:"flex",fontSize:short?18:23,color:"#bddccc"}}>
            {locale==="es"?"DECISIONES · EQUIPOS · DESARROLLO":"DECISIONS · TEAMS · GROWTH"}
          </div>
        </div>
      </div>
      <div style={{display:"flex",height:4,background:"#9cf7a1",marginTop:short?26:43}}/>
      <div style={{display:"flex",flexDirection:"column",marginTop:short?35:portrait?132:85}}>
        <div style={{display:"flex",alignSelf:"flex-start",fontSize:short?19:24,
          color:"#133b2c",background:"#aeffa2",padding:"12px 20px",
          fontWeight:800,borderRadius:15,letterSpacing:2}}>{copy.label}</div>
        <div style={{display:"flex",fontSize:titleSize,fontWeight:800,lineHeight:1.06,
          letterSpacing:-3,marginTop:short?29:42,maxWidth:1000}}>{title}</div>
        <div style={{display:"flex",fontSize:short?30:portrait?46:40,
          lineHeight:1.28,color:"#d5f2e1",marginTop:short?22:40,maxWidth:930}}>
          {subtitle}
        </div>
      </div>
      <div style={{
        display:"flex",flexDirection:"column",marginTop:"auto",
        padding:short?"22px 28px":"38px 38px",
        borderRadius:28,border:"2px solid rgba(170,255,201,.3)",
        background:"rgba(0,27,23,.63)",gap:short?18:33
      }}>
        <div style={{display:"flex",flexDirection:"row",justifyContent:"space-between",gap:10}}>
          {branches[locale].map((label)=><div key={label} style={{display:"flex",
            flex:1,justifyContent:"center",alignItems:"center",textAlign:"center",
            borderRadius:16,border:"2px solid rgba(165,255,186,.4)",
            background:"rgba(14,111,69,.55)",minHeight:short?64:portrait?132:100,
            fontSize:short?23:portrait?29:27,fontWeight:800,color:"#eefff2"}}>{label}</div>)}
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16}}>
          <div style={{display:"flex",fontSize:short?24:portrait?36:29,
            color:"#aaff97",fontWeight:800}}>
            {locale==="es"?"Descubre nuevas posibilidades":"Explore new possibilities"}
          </div>
          <div style={{display:"flex",fontSize:short?27:portrait?38:33,fontWeight:800}}>garciloga.com</div>
        </div>
      </div>
      <div style={{display:"flex",fontSize:short?15:20,color:"#c6e1cf",marginTop:short?15:24}}>
        {locale==="es"
          ?"Contenido informativo. No promete resultados profesionales específicos."
          :"Informational content. No guaranteed professional outcomes."}
      </div>
    </div>,
    {width,height,headers:{
      "Cache-Control":"public, max-age=3600, s-maxage=86400",
      "X-Content-Type-Options":"nosniff"
    }}
  );
}
