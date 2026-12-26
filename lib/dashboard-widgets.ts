/** Layout preferences only. No names, metrics, evidence or private content is stored. */
export type WidgetLayout={order:string[];hidden:string[]};
export function parseWidgetLayout(value:unknown,ids:readonly string[]):WidgetLayout{
 const available=[...new Set(ids)].slice(0,12),allowed=new Set(available);
 const raw=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const list=(v:unknown)=>Array.isArray(v)?[...new Set(v.filter((id):id is string=>typeof id==='string'&&allowed.has(id)))]:[];
 const order=list(raw.order);
 return {order:[...order,...available.filter(id=>!order.includes(id))],hidden:list(raw.hidden)};
}
export function moveWidget(layout:WidgetLayout,id:string,direction:-1|1):WidgetLayout{
 const order=[...layout.order],at=order.indexOf(id),next=at+direction;
 if(at<0||next<0||next>=order.length)return {...layout,order};
 [order[at],order[next]]=[order[next],order[at]];return {...layout,order};
}
export const widgetStorageKey=(account:string,scope:string)=>'garciloga.dashboard.widgets.v1:'+encodeURIComponent(account)+':'+encodeURIComponent(scope);
