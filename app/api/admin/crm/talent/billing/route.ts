// Legacy one-invoice-per-request endpoint removed in favor of capped milestone billing.
// All new B2B invoices are created manually by the owner through /api/admin/crm/talent/finance.
export const runtime='nodejs';
export async function POST(){return Response.json({code:'TALENT_USE_MILESTONE_BILLING'},{status:410,headers:{'Cache-Control':'no-store'}});}
