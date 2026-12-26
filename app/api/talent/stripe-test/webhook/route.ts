import { talentWebhook } from '../../../../../lib/talent/finance/webhook-handler';
import { testStripe } from '../../../../../lib/talent/finance/stripe-adapter';
import { createAdminSupabase } from '../../../../../lib/admin';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) { return talentWebhook(req, { stripe: testStripe, db: createAdminSupabase, secret: () => process.env.STRIPE_TEST_WEBHOOK_SECRET }); }
