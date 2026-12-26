import type {FlowRow,FlowMode} from "./flow-transport.mjs";
export type FlowProduct={id:string;label:string;unit_scale:number;tracks_lots:boolean};
export function buildFlowCommand(mode:FlowMode,context:{locationId:string;canOperate:boolean;product?:FlowProduct;destinationIds:string[];row?:FlowRow},raw:Record<string,string>):{kind:FlowMode;fields:Record<string,string|number>};
