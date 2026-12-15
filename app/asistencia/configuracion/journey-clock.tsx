import styles from "./journey-workspace.module.css";

/** Static decorative illustration — not a timer, no third-party request or animation. */
export function JourneyClock(){
 return <svg className={styles.clockArt} viewBox="0 0 330 260" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id="journey-rim" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#04372d"/><stop offset=".23" stopColor="#1c9877"/><stop offset=".48" stopColor="#c2ffe8"/><stop offset=".65" stopColor="#14795f"/><stop offset="1" stopColor="#65ffc5"/></linearGradient>
   <radialGradient id="journey-face" cx=".35" cy=".22" r=".9"><stop stopColor="#2e8e75" stopOpacity=".65"/><stop offset=".55" stopColor="#073c34" stopOpacity=".92"/><stop offset="1" stopColor="#041c18"/></radialGradient>
   <linearGradient id="journey-wave"><stop stopColor="#0e8a68" stopOpacity="0"/><stop offset=".65" stopColor="#61ffbb" stopOpacity=".8"/><stop offset="1" stopColor="#05a46f" stopOpacity="0"/></linearGradient>
   <linearGradient id="journey-shine" x2=".8" y2="1"><stop stopColor="#d0fff0" stopOpacity=".35"/><stop offset="1" stopColor="#92ffd0" stopOpacity="0"/></linearGradient>
   <filter id="journey-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
   <filter id="journey-shadow" x="-40%" y="-40%" width="190%" height="190%"><feDropShadow dx="4" dy="13" stdDeviation="10" floodColor="#001b13" floodOpacity=".8"/></filter>
  </defs>
  <g fill="none">
   <path d="M-30 195 C40 110 89 220 164 173 S262 43 345 80" stroke="url(#journey-wave)" strokeWidth="32" opacity=".3" filter="url(#journey-glow)"/>
   <path d="M-30 195 C40 110 89 220 164 173 S262 43 345 80" stroke="url(#journey-wave)" strokeWidth="2.2"/>
   <path d="M-25 70 C54 32 89 102 170 88 S259 32 345 44" stroke="url(#journey-wave)" strokeWidth="1.2" opacity=".62"/>
  </g>
  <g transform="translate(172 129) rotate(27) scale(.9 1)" filter="url(#journey-shadow)">
   <ellipse cx="12" cy="8" rx="101" ry="101" fill="#06392d" stroke="#159c74" strokeWidth="4"/>
   <circle r="102" fill="url(#journey-rim)" opacity=".6" filter="url(#journey-glow)"/>
   <circle r="101" fill="url(#journey-rim)" stroke="#8affd7" strokeWidth="1"/>
   <circle r="92" fill="url(#journey-face)" stroke="#35b993" strokeWidth="2"/>
   <circle r="87" fill="none" stroke="#9fffe0" strokeOpacity=".24"/>
   {Array.from({length:60},(_,i)=><line key={i} x1="0" y1={i%5===0?-80:-84} x2="0" y2="-88" transform={`rotate(${i*6})`} stroke={i%5===0?"#b0ffdc":"#5fb8a0"} strokeOpacity={i%5===0?.95:.45} strokeWidth={i%5===0?2.2:1} strokeLinecap="round"/>)}
   <path d="M-82 -32 A88 88 0 0 1 70 -52 Q-6 -69 -82 -32" fill="url(#journey-shine)"/>
   <g strokeLinecap="round" fill="none"><path d="M0 0 L-34 -26" stroke="#83ffcd" strokeWidth="5"/><path d="M0 0 L30 -67" stroke="#dbffed" strokeWidth="3"/><path d="M0 0 L30 -67" stroke="#8dffcf" strokeWidth="6" opacity=".25" filter="url(#journey-glow)"/></g>
   <circle r="9" fill="#54ffd0" opacity=".7" filter="url(#journey-glow)"/><circle r="5" fill="#d1ffea"/>
  </g>
 </svg>;
}
