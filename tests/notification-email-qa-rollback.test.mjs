import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
test('QA script stays isolated and always explicitly rolls back',()=>{
 const source=execFileSync(process.execPath,[new URL('./notification-email-qa-rollback.mjs',import.meta.url).pathname],{encoding:'utf8'});
 assert.match(source,/^BEGIN;/);
 assert.match(source,/ROLLBACK;\s*SELECT to_regnamespace\('f8_notification_rollback_probe'\) IS NULL/);
 assert.doesNotMatch(source,/\bpublic\.notification_email_/);
 assert.match(source,/CREATE SCHEMA f8_notification_rollback_probe/);
 assert.match(source,/SET LOCAL statement_timeout='25s'/);
 assert.match(source,/SET LOCAL lock_timeout='1500ms'/);
});
test('QA script covers critical delivery and tenant security without sending mail',()=>{
 const source=execFileSync(process.execPath,[new URL('./notification-email-qa-rollback.mjs',import.meta.url).pathname],{encoding:'utf8'});
 for(const phrase of ['SEND_OUTCOME_UNKNOWN','provider fence not started','opt-out not enforced',
  'ambiguous provider response requeued','known rejection not retryable','receipt not recorded',
  'duplicate receipt accepted','future job not cancelled','cross-user preferences visible',
  'authenticated can read outbox'])assert.ok(source.includes(phrase),phrase);
 assert.doesNotMatch(source,/api\.resend\.com|\bcurl\b|\bfetch\(/);
});
