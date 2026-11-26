import manifest from './pricing-360-v21-live-bindings.json' with {type:'json'};
import {liveCheckoutConfigured} from './pricing-360-v21-live-checkout.mjs';

const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const scope = 'garciloga_pricing_v2_1_live';

export function liveCustomerSetupConfigured(env) {
  return liveCheckoutConfigured(env) && env.GARCILOGA_PRICING_V21_LIVE_CUSTOMER_SETUP === '1';
}

export async function setupLiveCustomer({env,stripe,store,actor,organizationId,postalCode,now}) {
  if (!liveCustomerSetupConfigured(env)) throw Error('V21_CUSTOMER_SETUP_DISABLED');
  if (!uuid(actor?.id) || !uuid(organizationId) || typeof postalCode !== 'string' || !/^\d{5}$/.test(postalCode)
    || !Number.isSafeInteger(now)) throw Error('V21_CUSTOMER_INPUT_INVALID');

  const setup = await store.reserve({organizationId,actorId:actor.id,postalCode});
  if (setup?.outcome === 'already_bound' && setup.organizationId === organizationId) return {ready:true};
  if (!uuid(setup?.id) || setup.organizationId !== organizationId || setup.postalCode !== postalCode
    || !Number.isSafeInteger(setup.createdAt) || setup.createdAt > now+10 || now-setup.createdAt >= 19*3600) {
    throw Error('V21_CUSTOMER_REVIEW_REQUIRED');
  }
  const account = await stripe.accounts.retrieve();
  if (account?.id !== manifest.account) throw Error('V21_CUSTOMER_PROVIDER_MISMATCH');
  const metadata = {scope,catalog_version:manifest.catalogVersion,organization_id:organizationId,billing_setup_id:setup.id};
  const customer = await stripe.customers.create({
    address:{country:'MX',postal_code:postalCode},metadata,preferred_locales:['es-MX'],
  },{idempotencyKey:'gc-v21-live-customer-'+setup.id});
  if (typeof customer?.id !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(customer.id)
    || customer.livemode !== true || customer.deleted === true || customer.address?.country !== 'MX'
    || customer.address.postal_code !== postalCode
    || Object.entries(metadata).some(([key,value]) => customer.metadata?.[key] !== value)) {
    throw Error('V21_CUSTOMER_PROVIDER_MISMATCH');
  }
  const result = await store.bind({organizationId,actorId:actor.id,setupId:setup.id,customerId:customer.id});
  if (!['bound','already_bound'].includes(result)) throw Error('V21_CUSTOMER_NOT_BOUND');
  return {ready:true};
}
