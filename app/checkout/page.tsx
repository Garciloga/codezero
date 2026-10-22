import CheckoutClient from "./checkout-client";
import {usdPriceOffer} from "../../lib/billing-interval";

/** Only publish approved USD amounts; Stripe secret and price IDs stay server-side. */
export default function CheckoutPage() {
  const usdQuotes = {
    starter: {
      month: usdPriceOffer("starter", "month", process.env)?.amountCents ?? null,
      year: usdPriceOffer("starter", "year", process.env)?.amountCents ?? null,
    },
    pro: {
      month: usdPriceOffer("pro", "month", process.env)?.amountCents ?? null,
      year: usdPriceOffer("pro", "year", process.env)?.amountCents ?? null,
    },
  };
  return <CheckoutClient usdQuotes={usdQuotes}/>;
}
