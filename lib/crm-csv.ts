/** Safe, Excel-friendly CSV. Leading spreadsheet formulas are made inert. */
export function csvCell(value:unknown):string{
 const raw=value==null?'':String(value).replace(/\r\n?|\n/g,' ');
 const valueSafe=/^[\s\uFEFF\u200B]*[=+@\-]/.test(raw)?"'"+raw:raw;
 return '"'+valueSafe.replace(/"/g,'""')+'"';
}
export function toCsv(rows:readonly (readonly unknown[])[]):string{
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export function csvResponse(rows:readonly (readonly unknown[])[],filename:string):Response{
 if(!/^[a-z0-9_-]+\.csv$/.test(filename))throw Error('INVALID_FILENAME');
 return new Response(toCsv(rows),{status:200,headers:{
  'Content-Type':'text/csv; charset=utf-8',
  'Content-Disposition':'attachment; filename="'+filename+'"',
  'Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'"
 }});
}
