import http from 'node:http';
import os from 'node:os';
/** Local, synthetic QA only. No production import and no mutation forwarding. */
export async function serveDevices({host,origin,org,sessions}){
 const addresses=Object.values(os.networkInterfaces()).flat().filter(Boolean).map(a=>a.address);
 if(!addresses.includes(host)||!(/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)))throw Error('Use a private address of this computer');
 const roles={learner:[2,'/inicio'],manager:[1,'/teams/'+org+'/evidence'],skills:[1,'/teams/'+org+'/skills'],bi:[5,'/bi/'+org+'?mode=simulated'],owner:[3,'/admin']};
 const gateway=http.createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('Local QA: mutations disabled');}
   const url=new URL(req.url,'http://'+host+':3261');
   if(url.pathname==='/qa'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    return res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><title>Garciloga · Prueba local</title><main style="max-width:40rem;margin:2rem auto;padding:1rem;font:20px system-ui"><h1>Prueba local con datos ficticios</h1><p>Sin cuentas ni servicios reales. Las escrituras están deshabilitadas.</p>'+Object.keys(roles).map(role=>'<p><a style="display:block;padding:16px" href="/qa/'+role+'">'+role+'</a></p>').join('')+'</main>');
   }
   if(url.pathname.startsWith('/qa/')){
    const role=roles[url.pathname.slice(4)];if(!role){res.writeHead(404);return res.end();}
    const value='base64-'+Buffer.from(JSON.stringify(sessions[role[0]-1])).toString('base64url');
    res.writeHead(303,{'Location':role[1],'Set-Cookie':'sb-127-auth-token='+value+'; Path=/; HttpOnly; SameSite=Lax','Cache-Control':'no-store'});return res.end();
   }
   const headers={};for(const key of ['cookie','accept','accept-language','user-agent','rsc','next-router-state-tree','next-url'])if(req.headers[key])headers[key]=req.headers[key];
   const result=await fetch(origin+url.pathname+url.search,{method:req.method,headers,redirect:'manual'});
   const output=Object.fromEntries(result.headers.entries());delete output['content-encoding'];delete output['content-length'];output['cache-control']='no-store';
   res.writeHead(result.status,output);res.end(req.method==='HEAD'?undefined:Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(502);res.end('Local QA unavailable');}
 });
 await new Promise((resolve,reject)=>{gateway.once('error',reject);gateway.listen(3261,host,resolve);});
 console.log('DEVICE_QA_URL http://'+host+':3261/qa');
 await new Promise(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);});gateway.closeAllConnections();await new Promise(resolve=>gateway.close(resolve));
}
