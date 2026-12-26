export default function Home() {
  const shell = {maxWidth:"880px",margin:"0 auto",padding:"clamp(24px,6vw,80px) 24px"};
  const tile = {display:"block",padding:"24px",borderRadius:"18px",background:"#fff",color:"#153d3b",textDecoration:"none",border:"1px solid #c8dbd2",boxShadow:"0 6px 20px #153d3b0c",flex:"1 1 260px"};
  return <main style={shell}>
    <p style={{fontSize:12,fontWeight:750,letterSpacing:"0.13em",textTransform:"uppercase"}}>Garciloga · Laboratorio visual</p>
    <h1 style={{fontSize:"clamp(32px,6vw,60px)",maxWidth:790,lineHeight:1.07,letterSpacing:"-0.06em",margin:"18px 0"}}>Explora Garciloga antes del lanzamiento</h1>
    <p style={{fontSize:18,lineHeight:1.6,maxWidth:700,color:"#436761"}}>Visita interactiva con información completamente ficticia. No crea cuentas, envía correos, procesa pagos ni conecta con clientes reales.</p>
    <div style={{display:"flex",flexWrap:"wrap",gap:16,marginTop:42}}>
      <a href="/experience-center/index.html" style={tile}><span style={{fontSize:30}}>◈</span><h2 style={{fontSize:23,margin:"12px 0"}}>Experience Center</h2><p style={{lineHeight:1.55,color:"#55736c"}}>Experiencias para conocer el concepto, explorar escenarios y compartir la demostración.</p><strong>Entrar al Experience Center →</strong></a>
      <a href="/recorrido/index.html" style={tile}><span style={{fontSize:30}}>▣</span><h2 style={{fontSize:23,margin:"12px 0"}}>Recorrido de módulos</h2><p style={{lineHeight:1.55,color:"#55736c"}}>Academia, equipos, CRM, finanzas y soporte con controles interactivos sin backend.</p><strong>Explorar los módulos →</strong></a>
    </div>
    <p style={{marginTop:40,fontSize:13,color:"#526f67"}}>Versión conceptual de revisión. Las funciones comerciales, los pagos y el registro real no están habilitados.</p>
  </main>;
}
