/** Lote 7.3 · Content-Disposition that every mobile browser saves with a readable name:
 * an ASCII fallback for old WebViews plus the RFC 6266/5987 UTF-8 name. */
export function contentDisposition(filename:string,kind:'attachment'|'inline'='attachment'){
 const clean=filename.replace(/[\r\n"\\/]/g,'').trim()||'archivo';
 const ascii=clean.normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^\x20-\x7e]/g,'-').replace(/\s+/g,'-');
 return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}
export function downloadHeaders(filename:string,type:string,kind:'attachment'|'inline'='attachment'){
 return {'Content-Type':type,'Content-Disposition':contentDisposition(filename,kind),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
}
