/** A single customer-success evaluation must never blend evidence from two tenants.
 * Fail closed if the CRM deal and requested enterprise organization differ.
 * This is a scope check, not an entitlement to contact customers or alter billing.
 */
export type CustomerSuccessAccountScope={
 id:string;stage:string;organization_id:string|null;
};
export type CustomerSuccessOrganizationScope={id:string;active:boolean};

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function assertCustomerSuccessAccountScope(
 account:CustomerSuccessAccountScope|null|undefined,
 organization:CustomerSuccessOrganizationScope|null|undefined,
 accountId:string,
 requestedOrganizationId:string,
):asserts account is CustomerSuccessAccountScope{
 if(!UUID.test(accountId)||!UUID.test(requestedOrganizationId)||
  !account||account.id!==accountId||account.stage!=='won'||
  !account.organization_id||account.organization_id!==requestedOrganizationId||
  !organization||organization.id!==requestedOrganizationId||organization.active!==true
 )throw new Error('CUSTOMER_SUCCESS_ACCOUNT_SCOPE_MISMATCH');
}
