import {operationsEnabled} from '../../../../../../lib/operations-feature';
import {writeSpreadsheet} from '../../../../../../lib/spreadsheet-writer.mjs';
export function GET(){
 if(!operationsEnabled())return new Response(null,{status:404});
 const bytes=writeSpreadsheet([['correo','nombre','rol','puesto','equipo','reporta a'],['persona@example.test','Nombre Apellido','colaborador','Analista','','']]);
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="plantilla-equipo-garciloga.xlsx"','Cache-Control':'private, no-store'}});
}
