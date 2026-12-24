/** Acciones rápidas de Pocket (móvil): atajos a herramientas existentes de /mobile. */
export const POCKET_TOOLS=['learn','capture','scan','voice'] as const;
export type PocketTool=typeof POCKET_TOOLS[number];
export const pocketTool=(value:string|null|undefined):PocketTool|null=>POCKET_TOOLS.find(tool=>tool===value)??null;
export const QUICK_ACTIONS=[
 {id:'scan',href:'/mobile?accion=scan',icon:'scan',tone:'green'},
 {id:'capture',href:'/mobile?accion=capture',icon:'camera',tone:'coral'},
 {id:'voice',href:'/mobile?accion=voice',icon:'mic',tone:'green'},
 {id:'learn',href:'/mobile?accion=learn',icon:'learning',tone:'coral'},
] as const satisfies readonly {id:PocketTool;href:string;icon:string;tone:'green'|'coral'}[];
const COPY={
 es:{title:'Acciones rápidas',open:'Acciones rápidas y soporte',help:'¿Necesitas ayuda?',scan:'Escanear',capture:'Foto',voice:'Mi voz',learn:'Practicar'},
 en:{title:'Quick actions',open:'Quick actions and support',help:'Need help?',scan:'Scan',capture:'Photo',voice:'My voice',learn:'Practice'},
 pt:{title:'Ações rápidas',open:'Ações rápidas e suporte',help:'Precisa de ajuda?',scan:'Escanear',capture:'Foto',voice:'Minha voz',learn:'Praticar'},
 fr:{title:'Actions rapides',open:'Actions rapides et assistance',help:'Besoin d’aide ?',scan:'Scanner',capture:'Photo',voice:'Ma voix',learn:'S’exercer'},
} as const;
export type QuickActionsCopy=Record<keyof typeof COPY['es'],string>;
export const quickActionsCopy=(locale:string):QuickActionsCopy=>COPY[locale as keyof typeof COPY]??COPY.es;
