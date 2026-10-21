import {operationsEnabled} from '../../../../../../lib/operations-feature';
import {IMPORT_TEMPLATE_CSV} from '../../../../../../lib/team-import';
export function GET(){
 if(!operationsEnabled())return new Response(null,{status:404});
 return new Response(IMPORT_TEMPLATE_CSV,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="plantilla-equipo-garciloga.csv"','Cache-Control':'private, no-store'}});
}
