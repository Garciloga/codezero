import { ImageResponse } from 'next/og';

// Public, no-login organic media served from Garciloga's own domain.
// The G mark uses the same vector geometry as public/brand-g.svg.
const brandG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 463 475"><path fill="#005a46" fill-rule="evenodd" d="M216,1 L172,10 L122,31 L82,59 L53,89 L25,132 L9,172 L0,221 L1,267 L9,305 L30,354 L58,393 L93,425 L141,453 L174,465 L225,474 L270,473 L314,464 L368,441 L414,408 L447,372 L461,351 L461,212 L291,212 L221,277 L345,277 L353,283 L356,291 L356,418 L353,426 L345,433 L334,433 L302,424 L228,395 L180,369 L141,340 L117,310 L105,278 L104,157 L76,190 L54,233 L61,201 L76,169 L99,137 L124,112 L153,92 L176,81 L226,69 L207,79 L192,94 L187,110 L187,147 L203,130 L223,119 L242,114 L272,113 L311,122 L335,135 L355,152 L431,86 L388,46 L361,29 L330,15 L272,1Z"/><path fill="#81f3bd" fill-rule="evenodd" d="M200,84 L196,88 L171,98 L148,114 L130,133 L124,148 L124,282 L127,294 L139,315 L155,331 L171,342 L202,355 L193,356 L146,343 L153,349 L158,347 L160,352 L156,351 L163,354 L165,358 L163,356 L167,353 L170,358 L167,359 L180,368 L239,399 L302,423 L334,432 L345,432 L352,426 L355,418 L354,287 L350,298 L331,321 L309,343 L287,356 L249,361 L215,359 L199,353 L188,340 L186,110 L191,94Z"/></svg>';
const logoSrc = 'data:image/svg+xml,' + encodeURIComponent(brandG);

export function renderOrganicMarketingAsset(kind: 'instagram' | 'tiktok') {
  const portrait = kind === 'tiktok';
  const width = 1080;
  const height = portrait ? 1920 : 1350;
  const headline = portrait ? '¿Qué pasa después de una decisión?' : 'Una decisión puede abrir nuevas rutas.';
  const body = portrait
    ? 'En PRISMA puedes explorar escenarios, consecuencias simuladas y habilidades por desarrollar.'
    : 'Conecta tus decisiones, competencias y caminos de desarrollo profesional con Garciloga PRISMA.';

  return new ImageResponse(
    <div style={{
      width:'100%',height:'100%',display:'flex',flexDirection:'column',
      padding:portrait?'88px 78px':'66px 70px',
      color:'#f6fff8',fontFamily:'Arial, sans-serif',
      background:'linear-gradient(145deg, #021e18 0%, #003c2d 53%, #0c704a 100%)',
      position:'relative',overflow:'hidden'
    }}>
      <div style={{position:'absolute',right:-180,top:portrait?350:230,width:660,height:660,border:'3px solid rgba(137,255,179,0.11)',borderRadius:400,display:'flex'}}/>
      <div style={{position:'absolute',right:-40,top:portrait?470:310,width:390,height:390,border:'3px solid rgba(137,255,179,0.13)',borderRadius:400,display:'flex'}}/>
      <div style={{display:'flex',alignItems:'center',gap:22}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'center',width:102,height:102,borderRadius:24,background:'#eafff0'}}>
          <img src={logoSrc} width="72" height="74" alt="G de Garciloga"/>
        </div>
        <div style={{display:'flex',flexDirection:'column',gap:2}}>
          <div style={{fontSize:54,fontWeight:800,letterSpacing:-2}}>Garciloga</div>
          <div style={{fontSize:22,color:'#c2e8d3'}}>WORKFORCE DEVELOPMENT &amp; SKILLS INTELLIGENCE</div>
        </div>
      </div>
      <div style={{height:4,background:'#80f4a7',opacity:0.8,marginTop:portrait?48:36,display:'flex'}}/>
      <div style={{display:'flex',flexDirection:'column',marginTop:portrait?120:78}}>
        <div style={{display:'flex',alignSelf:'flex-start',background:'#b8ffa9',padding:'14px 22px',borderRadius:14,color:'#0b3623',fontSize:26,fontWeight:800,letterSpacing:2}}>MAPA DE DECISIONES · PRISMA</div>
        <div style={{display:'flex',fontSize:portrait?105:87,fontWeight:800,letterSpacing:-4,lineHeight:1.08,marginTop:34,maxWidth:920}}>
          {headline}
        </div>
        <div style={{display:'flex',fontSize:portrait?42:36,lineHeight:1.29,color:'#d2f7df',marginTop:35,maxWidth:920}}>{body}</div>
      </div>
      <div style={{display:'flex',flexDirection:'column',marginTop:portrait?110:82,background:'rgba(3,33,25,.74)',border:'2px solid rgba(170,255,201,.26)',borderRadius:32,padding:portrait?'54px 45px':'35px 35px',gap:portrait?42:23}}>
        <div style={{display:'flex',alignSelf:'center',justifyContent:'center',padding:'20px 50px',borderRadius:20,background:'#95f98b',color:'#103527',fontWeight:800,fontSize:portrait?45:39}}>TU DECISIÓN</div>
        <div style={{display:'flex',justifyContent:'center',fontSize:portrait?57:43,color:'#8ef29c'}}>↓</div>
        <div style={{display:'flex',justifyContent:'space-between',gap:14}}>
          {['CONSECUENCIAS','COMPETENCIAS','NUEVAS RUTAS'].map((label)=>(
            <div key={label} style={{display:'flex',flex:1,minHeight:portrait?150:115,alignItems:'center',justifyContent:'center',textAlign:'center',padding:'14px 8px',border:'2px solid rgba(174,255,201,.42)',borderRadius:20,background:'rgba(24,112,74,.5)',color:'#eaffed',fontSize:portrait?28:25,fontWeight:800}}>{label}</div>
          ))}
        </div>
      </div>
      <div style={{display:'flex',flexDirection:'column',marginTop:'auto',gap:17,paddingTop:36}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div style={{display:'flex',fontSize:portrait?47:42,fontWeight:800,color:'#b6ff94'}}>Explora tu siguiente paso.</div>
          <div style={{display:'flex',fontSize:portrait?33:31,fontWeight:700}}>garciloga.com</div>
        </div>
        <div style={{display:'flex',fontSize:portrait?24:20,color:'#c7ddce'}}>Escenarios ilustrativos. Los resultados simulados no predicen el desempeño laboral.</div>
      </div>
    </div>,
    {width,height,headers:{'Cache-Control':'public, max-age=3600, s-maxage=86400','X-Content-Type-Options':'nosniff'}}
  );
}
