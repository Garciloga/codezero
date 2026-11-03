// Explicit opt-in, TEST keys only. Never invoked at build, boot, migration or CI.
import {testStripe,provisionTestCatalog} from '../lib/talent/finance/stripe-adapter.ts';
if(!process.argv.includes('--provision-test')){
 console.log(JSON.stringify({status:'dry_run',instruction:'Use --provision-test with an isolated STRIPE_TEST_SECRET_KEY to provision the Talent TEST catalog.'}));
}else{
 try{console.log(JSON.stringify({status:'test_catalog',prices:await provisionTestCatalog(testStripe())},null,2))}
 catch{console.error('TALENT_TEST_CATALOG_UNAVAILABLE: no catalog provisioned or operation requires review');process.exitCode=1}
}
