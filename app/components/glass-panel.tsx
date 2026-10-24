import type {HTMLAttributes} from 'react';
/** Semantic server/client-safe surface. Business logic and state remain with its caller. */
export default function GlassPanel({as:Tag='section',tone='surface',className='',...props}:HTMLAttributes<HTMLElement>&{as?:'section'|'article'|'div';tone?:'surface'|'quiet'|'critical'}){
 return <Tag {...props} data-glass={tone} className={'card gx-glass-panel '+className}/>;
}
