import {redirect} from "next/navigation";
import {getServerUser} from "../../lib/supabase-server";
import MobileToolkit from "./mobile-toolkit";
import "./mobile.css";
export const metadata = {title:"Centro móvil",robots:{index:false,follow:false}};
export const dynamic = "force-dynamic";
export default async function MobilePage() {
  const {data:{user}} = await getServerUser();
  if(!user) redirect("/login");
  return <main className="wrap mobile-lab-page"><MobileToolkit/></main>;
}
