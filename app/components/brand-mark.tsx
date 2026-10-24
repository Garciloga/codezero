// Garciloga · approved Proposal F (2026-10-24), vectorized from the owner's exact G.
// The glyph replaces the first letter of the wordmark; do not duplicate it.
export function BrandGlyph(){return <>
<defs><linearGradient id="garciloga-f-forest" x1="0%" y1="100%" x2="100%" y2="0%"><stop stop-color="#003629"/><stop offset=".52" stop-color="#005a46"/><stop offset="1" stop-color="#006e53"/></linearGradient><linearGradient id="garciloga-f-mint" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="#b6ffdf"/><stop offset=".4" stop-color="#81f3bd"/><stop offset="1" stop-color="#45d99b"/></linearGradient></defs>
<path fill="url(#garciloga-f-forest)" fillRule="evenodd" d="M216,1 L172,10 L122,31 L82,59 L53,89 L25,132 L9,172 L0,221 L1,267 L9,305 L30,354 L58,393 L93,425 L141,453 L174,465 L225,474 L270,473 L314,464 L368,441 L414,408 L447,372 L461,351 L461,212 L291,212 L221,277 L345,277 L353,283 L356,291 L356,418 L353,426 L345,433 L334,433 L302,424 L228,395 L180,369 L141,340 L117,310 L105,278 L104,157 L76,190 L54,233 L61,201 L76,169 L99,137 L124,112 L153,92 L176,81 L226,69 L207,79 L192,94 L187,110 L187,147 L203,130 L223,119 L242,114 L272,113 L311,122 L335,135 L355,152 L431,86 L388,46 L361,29 L330,15 L272,1Z"/>
<path fill="url(#garciloga-f-mint)" fillRule="evenodd" d="M200,84 L196,88 L171,98 L148,114 L130,133 L124,148 L124,282 L127,294 L139,315 L155,331 L171,342 L202,355 L193,356 L146,343 L153,349 L158,347 L160,352 L156,351 L163,354 L165,358 L163,356 L167,353 L170,358 L167,359 L180,368 L239,399 L302,423 L334,432 L345,432 L352,426 L355,418 L354,287 L350,298 L331,321 L309,343 L287,356 L249,361 L215,359 L199,353 L188,340 L186,110 L191,94Z"/>
</>;}
export default function BrandMark({label,className}:{label?:string;className?:string}){
 return <svg className={"brand-mark"+(className?" "+className:"")} viewBox="0 0 463 475" role={label?"img":undefined} aria-label={label} aria-hidden={label?undefined:true} focusable="false"><BrandGlyph/></svg>;
}
