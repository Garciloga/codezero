// Approved Garciloga isotype ("camino abierto"): the ring is the starting point, the leaf the next step.
// Same outlines as BrandLogo; used alone for app icons, the footer seal and decorative marks.
export default function BrandMark({label,className}:{label?:string;className?:string}){
  return <svg className={"brand-mark"+(className?" "+className:"")} viewBox="9.5 8 77 81" role={label?"img":undefined} aria-label={label} aria-hidden={label?undefined:true} focusable="false">
    <path fill="currentColor" d="M78.64 19.86A40.5 40.5 0 1 0 62.5 87V67.8A23 23 0 1 1 66.26 32.24Z"/><path className="brand-logo-leaf" d="M59.6 40H85A1.5 1.5 0 0 1 86.5 41.5V66A40.5 40.5 0 0 1 66 85.7V56H45.6A1.6 1.6 0 0 1 44.5 53.3L57.5 40.9A3 3 0 0 1 59.6 40Z"/>
  </svg>;
}
