import test from 'node:test';
import assert from 'node:assert/strict';
import {disposablePostgresTarget} from '../lib/p0/disposable-postgres-target.mjs';
const url='postgresql://postgres:localpass@127.0.0.1:5433/garciloga_p0_disposable_concurrency';
test('only explicit local disposable database with confirmation can be used',()=>{
 assert.deepEqual(disposablePostgresTarget(url,'1'),{
  host:'127.0.0.1',port:'5433',username:'postgres',password:'localpass',
  database:'garciloga_p0_disposable_concurrency'
 });
 assert.equal(disposablePostgresTarget(url.replace('127.0.0.1','localhost'),'1').host,'localhost');
});
test('remote hosts, production names, socket and URI overrides are forbidden',()=>{
 for(const candidate of [
  url.replace('127.0.0.1','db.supabase.co'),
  url.replace('127.0.0.1','192.168.1.15'),
  url.replace('garciloga_p0_disposable_concurrency','postgres'),
  url.replace('garciloga_p0_disposable_concurrency','garciloga_prod'),
  url+'?sslmode=require',
  url+'?hostaddr=192.168.1.15',
  url.replace('postgresql:','file:'),
  url+'#private'
 ])assert.throws(()=>disposablePostgresTarget(candidate,'1'));
});
test('missing confirmation or credentials is never a default PASS',()=>{
 for(const confirmation of [undefined,null,'0','true'])
  assert.throws(()=>disposablePostgresTarget(url,confirmation),/DISPOSABLE_CONFIRMATION_REQUIRED/);
 assert.throws(()=>disposablePostgresTarget(null,'1'),/DISPOSABLE_DATABASE_REQUIRED/);
 assert.throws(()=>disposablePostgresTarget('postgresql://postgres@localhost/garciloga_p0_disposable_concurrency','1'),/DISPOSABLE_LOCAL_ONLY/);
});
