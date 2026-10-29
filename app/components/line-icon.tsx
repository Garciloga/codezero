import {Award,Bell,BookOpen,CircleHelp,ClipboardCheck,House,Settings,Users,Search,X,ArrowUpRight,Inbox,WifiOff,CircleAlert,BrainCircuit,TrendingUp,ChevronRight,Compass,Network,type LucideIcon} from "lucide-react";

const icons:Record<string,LucideIcon>={
  learning:BookOpen,people:Users,home:House,bell:Bell,help:CircleHelp,
  settings:Settings,certificate:Award,task:ClipboardCheck,search:Search,
  close:X,external:ArrowUpRight,empty:Inbox,offline:WifiOff,error:CircleAlert,
  progress:TrendingUp,competency:BrainCircuit,navigate:ChevronRight,
  course:BookOpen,route:Compass,prisma:Network,
};
/** One decorative icon API; accessible names belong to the enclosing control. */
export default function LineIcon({kind="learning",size=20}:{kind?:string;size?:16|20|24}){
  const Icon=icons[kind]??BookOpen;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" focusable="false"/>;
}
