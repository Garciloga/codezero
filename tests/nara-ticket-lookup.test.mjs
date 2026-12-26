import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNaraTicketNumber} from '../lib/nara-ticket-lookup.mjs';

test('Valid simple support case numbers are accepted',()=>{
  for(const [input,expected] of [['1',1],[' 42 ',42],['900001',900001],['999999999999999',999999999999999]])
    assert.equal(parseNaraTicketNumber(input),expected);
});
test('Only safe positive decimal case numbers may form routes',()=>{
  for(const value of ['', ' ', '0','-9','+1','01','1e3','1.5','1/../../admin','1?user=other',
    '9007199254740992','9999999999999999','abc','١٢٣',null,3,{},'12\\n34']){
    assert.equal(parseNaraTicketNumber(value),null,String(value));
  }
});
test('Ticket number parsing is independent of accounts and cannot grant permissions',()=>{
  const id=parseNaraTicketNumber('19');
  assert.equal(typeof id,'number');
  assert.equal(id,19);
  assert.equal(Object.keys(Object(id)).length,0);
});
