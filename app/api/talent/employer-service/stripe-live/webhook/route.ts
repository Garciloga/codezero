import {reconcileEmployerInvoiceWebhook} from '../../../../../../lib/talent/employer-service-webhook';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req:Request){return reconcileEmployerInvoiceWebhook(req,'live');}
