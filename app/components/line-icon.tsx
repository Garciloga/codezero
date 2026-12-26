import {CalendarCheck2,Camera,Mic,Plus,ScanLine,Clock,Award,Bell,BookOpen,CircleHelp,ClipboardCheck,House,Settings,Users,Search,X,ArrowUpRight,Inbox,WifiOff,CircleAlert,BrainCircuit,TrendingUp,ChevronRight,Compass,Network,GraduationCap,UserRound,UsersRound,ChartColumnIncreasing,SlidersHorizontal,ShieldCheck,Map,LibraryBig,Presentation,Code2,IdCard,GitFork,ClipboardPen,UserPlus,KeyRound,Database,Boxes,History,CreditCard,Newspaper,LifeBuoy,MessagesSquare,Building2,BriefcaseBusiness,LayoutDashboard,BookMarked,Trophy,MessageCircle,Handshake,ClipboardList,FolderCheck,Download,BookText,GitBranch,PanelLeftClose,PanelLeftOpen,LogIn,LogOut,Coffee,Play,type LucideIcon} from "lucide-react";

const icons:Record<string,LucideIcon>={
  learning:BookOpen,people:Users,home:House,bell:Bell,help:CircleHelp,
  settings:Settings,certificate:Award,task:ClipboardCheck,search:Search,
  close:X,external:ArrowUpRight,empty:Inbox,offline:WifiOff,error:CircleAlert,
  progress:TrendingUp,competency:BrainCircuit,navigate:ChevronRight,
  course:BookOpen,route:Compass,prisma:Network,
  academy:GraduationCap,person:UserRound,team:UsersRound,analytics:ChartColumnIncreasing,
  operation:SlidersHorizontal,administration:ShieldCheck,map:Map,library:LibraryBig,
  presentation:Presentation,code:Code2,passport:IdCard,hierarchy:GitFork,
  assignment:ClipboardPen,invite:UserPlus,permissions:KeyRound,database:Database,
  modules:Boxes,history:History,billing:CreditCard,news:Newspaper,
  support:LifeBuoy,messages:MessagesSquare,company:Building2,
  opportunities:BriefcaseBusiness,dashboard:LayoutDashboard,
  bookmarked:BookMarked,trophy:Trophy,community:MessageCircle,mentoring:Handshake,
  clock:Clock,approval:ClipboardList,review:FolderCheck,download:Download,
  chapters:BookText,decision:GitBranch,
  checkin:LogIn,checkout:LogOut,break:Coffee,resume:Play,
  scan:ScanLine,camera:Camera,mic:Mic,add:Plus,
  "attendance-overview":CalendarCheck2,"team-connection":Network,
  "collapse-sidebar":PanelLeftClose,"expand-sidebar":PanelLeftOpen,
};
/** One decorative icon API; accessible names belong to the enclosing control. */
export default function LineIcon({kind="learning",size=20}:{kind?:string;size?:16|20|24}){
  const Icon=icons[kind]??BookOpen;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" focusable="false"/>;
}
