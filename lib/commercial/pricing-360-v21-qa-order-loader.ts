import 'server-only';
import {qaOrderLoader} from './pricing-360-v21-qa-db-transport.mjs';
/** Authoritative restricted SQL loader. No Supabase service key. */
export async function loadPricingV21QaOrder(orderId:string,organizationId:string){return qaOrderLoader(process.env)(orderId,organizationId)}
