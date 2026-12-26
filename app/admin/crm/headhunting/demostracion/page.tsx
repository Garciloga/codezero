import "server-only";
import {notFound} from "next/navigation";
import {operationsStaff} from "../../../../../lib/operations-server";
import {supportSession} from "../../../../../lib/support-session";
import HarkatOwnerShowcase from "./harkat-owner-showcase";
import "../../crm-premium.css";
import "../../crm-owner-premium.css";
import "../headhunting.css";

export const dynamic="force-dynamic";
export const metadata={
 title:"Harkat · Demostración completa de Headhunting · Garciloga",
 description:"Experiencia privada y ficticia de los 15 componentes de Headhunting.",
 robots:{index:false,follow:false},
 referrer:"no-referrer"
};

export default async function HarkatShowcasePage(){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=="owner"||await supportSession())notFound();
 // All view data comes from immutable, synthetic module fixtures.
 // No client records, database writes, billing or outbound notifications.
 return <HarkatOwnerShowcase/>;
}
