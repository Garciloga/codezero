import test from 'node:test'; import assert from 'node:assert/strict';
import {classify, prioritize, monthlyTrend} from '../lib/features/business-intelligence/domain/voice.ts';
const rules = [{theme:'facturacion',keywords:['factura','cobro'],active:true},{theme:'acceso',keywords:['contraseña','login'],active:true},{theme:'off',keywords:['factura'],active:false}];
test('rule classification without AI, accent-insensitive, whole words', () => {
 assert.deepEqual(classify('No llegó la FACTURA ni el cobro', rules), {theme:'facturacion',matched:['factura','cobro']});
 assert.equal(classify('olvidé mi contrasena', rules).theme, 'acceso');
 assert.equal(classify('facturacionx', rules).theme, null);
 assert.equal(classify('(.*) regex', [{theme:'x',keywords:['(.*)'],active:true}]).theme, null);
});
test('explainable prioritization and trends', () => {
 const p = prioritize([{theme:'a',impact:5,account_id:'1'},{theme:'a',impact:3,account_id:'2'},{theme:null,impact:1,account_id:null}]);
 assert.deepEqual(p[0], {theme:'a',count:2,avgImpact:4,accounts:2,priority:24}); assert.equal(p[1].theme, 'sin_clasificar');
 assert.deepEqual(monthlyTrend([{theme:'a',created_at:'2026-10-03T00:00:00Z'}]), [{theme:'a',month:'2026-10',count:1}]);
});
