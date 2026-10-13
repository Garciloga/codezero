import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {classifySignupLogs, report} from '../scripts/garciloga-local-signup-diagnostic.mjs';

const secret=['qa','secret','local','do','not','print'].join('-');
const mail='qa.person@example.invalid';

test('classifies invalid address and DB trigger failures without exposing log contents',()=>{
  const logs='email_address_invalid email='+mail+' password='+secret+'\n' +
    'Database error saving new user: on_auth_user_created status=500 token='+secret;
  const codes=classifySignupLogs(logs);
  assert.deepEqual(codes,['EMAIL_ADDRESS_REJECTED','PROFILE_TRIGGER_OR_DATABASE_ERROR']);
  const summary=JSON.stringify(report('LOCAL_AUTH_LOGS_CLASSIFIED',codes));
  assert.doesNotMatch(summary,/qa.person|password|token|secret|saving new user|500/);
  assert.equal(JSON.parse(summary).database_modified,false);
  assert.equal(JSON.parse(summary).raw_logs_exposed,false);
});

test('constrains errors to enum labels and refuses arbitrary errors as response',()=>{
  assert.deepEqual(classifySignupLogs('hello '+mail+' token='+secret),[]);
  const result=JSON.stringify(report('LOCAL_AUTH_LOGS_CLASSIFIED',classifySignupLogs('hello '+secret)));
  assert.doesNotMatch(result,/qa-secret-local|@example/);
});

test('categorizes rate limiting, mail delivery and invalid password',()=>{
  assert.deepEqual(classifySignupLogs('over_email_send_rate_limit; error sending email; weak_password'),
    ['EMAIL_SEND_FAILED','PASSWORD_REJECTED','RATE_LIMITED']);
});

test('no CLI flag cannot inspect docker or leak data',()=>{
  const p=fileURLToPath(new URL('../scripts/garciloga-local-signup-diagnostic.mjs',import.meta.url));
  const out=spawnSync(process.execPath,[p],{encoding:'utf8',timeout:8000});
  assert.equal(out.status,2);
  const data=JSON.parse(out.stdout);
  assert.equal(data.code,'EXPLICIT_READ_ONLY_RUN_REQUIRED');
  assert.equal(data.credentials_exposed,false);
  assert.equal(data.users_created,false);
  assert.equal(data.e2e_certified,false);
});
