import {createHmac} from 'node:crypto';

// Separate browser context: no existing device or personal payment sessions.
export async function runProviderJourney({browser,fixture,person,target,secret,headers={}}){
 if(target.origin!=='https://codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app')throw Error('QA_PROVIDER_HOST_REQUIRED');
 const ids=Object.fromEntries(fixture.roles.map(r=>[r.role,r.id]));let state,checkout;
 const call=async(action,extra={})=>{
  const body={action,runId:fixture.runId,owner:ids.owner,learner:ids.learner,...extra};
  const timestamp=String(Math.floor(Date.now()/1000));
  const signature=createHmac('sha256',secret).update(timestamp+'.'+JSON.stringify(body)).digest('hex');
  const r=await person('owner').ctx.request.post(target.origin+'/api/qa-master/integrations',{data:body,headers:{...headers,Origin:target.origin,'x-nara-qa-timestamp':timestamp,'x-nara-qa-signature':signature},timeout:180000,maxRedirects:0});
  const data=await r.json();if(!r.ok()||!data.ok)throw Error(/^[A-Z_0-9]+$/.test(data.code)?data.code:'QA_PROVIDER_HTTP_'+r.status());return data;
 };
 let result,stage='PREPARE',checkoutPage,emailEvidence;const blockedHosts=new Set();
 try{
  ({state}=await call('prepare'));
  stage='VERIFY_EMAIL';emailEvidence=await call('email',{state});
  stage='CREATE_CHECKOUT';
  const r=await person('learner').ctx.request.post(target.origin+'/api/stripe/checkout',{data:{plan:'starter',paymentAuthorization:true,interval:'month',currency:'mxn'},headers:{...headers,Origin:target.origin},maxRedirects:0});
  const data=await r.json();if(!r.ok())throw Error('QA_CHECKOUT_HTTP_'+r.status());
  const url=new URL(data.url),session=url.pathname.match(/cs_test_[A-Za-z0-9]+/)?.[0];
  if(url.hostname!=='checkout.stripe.com'||!session)throw Error('TEST_CHECKOUT_HOST_REQUIRED');
  checkout=await browser.newContext();
  await checkout.addCookies(await person('learner').ctx.cookies(target.origin));
  await checkout.route('**/*',route=>{const u=new URL(route.request().url());const allowed=u.origin===target.origin||u.hostname==='stripe.com'||u.hostname.endsWith('.stripe.com')||u.hostname==='stripe.network'||u.hostname.endsWith('.stripe.network');if(!allowed)blockedHosts.add(u.hostname);return allowed?route.continue():route.abort();});
  const page=await checkout.newPage();checkoutPage=page;stage='OPEN_STRIPE_CHECKOUT';await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
  stage='FILL_TEST_CARD';
  await page.locator('#cardNumber').fill('4242424242424242',{timeout:45000});
  await page.locator('#cardExpiry').fill('1230');await page.locator('#cardCvc').fill('123');
  const email=page.locator('#email');if(await email.isVisible())await email.fill('qa-checkout@example.invalid');
  const name=page.locator('#billingName');if(await name.isVisible())await name.fill('Nara QA');
  const country=page.locator('#billingCountry');if(await country.isVisible())await country.selectOption('MX');
  const postal=page.locator('#billingPostalCode');if(await postal.isVisible())await postal.fill('01000');
  const submit=page.locator('[data-testid="hosted-payment-submit-button"]');
  stage='SUBMIT_TEST_PAYMENT';
  await submit.click();await page.waitForURL(u=>u.origin===target.origin&&u.searchParams.get('checkout')==='success',{timeout:90000});
  stage='VERIFY_RENEWAL_EMAIL';
  result={status:'PASS',...(await call('verify',{state,checkoutSession:session})),email:emailEvidence.email};
 }catch(e){result={status:'FAIL',stage,reason:/^[A-Z_0-9]+$/.test(e.message)?e.message:'QA_PROVIDER_BROWSER_FAILURE',...(emailEvidence?{email:emailEvidence.email}:{})};
  if(checkoutPage&&new URL(checkoutPage.url()).hostname==='checkout.stripe.com')result.fieldHints=await checkoutPage.locator('input').evaluateAll(nodes=>nodes.map(n=>({id:n.id,type:n.type,name:n.name}))).catch(()=>[]);
  if(checkoutPage&&new URL(checkoutPage.url()).hostname==='checkout.stripe.com'){
   result.fieldStatus=await checkoutPage.locator('input:not([type=hidden])').evaluateAll(nodes=>nodes.map(n=>({id:n.id,empty:!n.value,invalid:n.getAttribute('aria-invalid')==='true'}))).catch(()=>[]);
   result.alerts=await checkoutPage.getByRole('alert').allTextContents().then(a=>a.map(s=>s.replace(/[^\s@]+@[^\s@]+/g,'[QA_EMAIL]').slice(0,240))).catch(()=>[]);
   result.blockedHosts=[...blockedHosts];
  }
 }
 finally{
  await checkout?.close();
  if(state){try{await call('cleanup',{state});result.cleanup='PASS';}catch(e){result.cleanup='FAIL';result.cleanupReason=/^[A-Z_0-9]+$/.test(e.message)?e.message:'QA_PROVIDER_CLEANUP_FAILURE';result.status='FAIL';}}
 }
 return result;
}
