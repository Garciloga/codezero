import test from 'node:test';
import assert from 'node:assert/strict';
import {canDeliverSlackAssignment,slackAssignmentMessage,slackRetrySeconds,slackPermanentError} from '../lib/slack-delivery-policy.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const conn={organization_id:a,disconnected_at:null,notifications_enabled:true,access_token_ciphertext:'cipher',
 notification_channel_id:'C123456789',notification_categories:['assignment']};
const job={id:b,organization_id:a,category:'assignment'};
test('tenant and preferences gates: fail closed',()=>{
 assert.equal(canDeliverSlackAssignment(conn,job),true);
 assert.equal(canDeliverSlackAssignment(conn,{...job,organization_id:b}),false);
 assert.equal(canDeliverSlackAssignment({...conn,notifications_enabled:false},job),false);
 assert.equal(canDeliverSlackAssignment({...conn,disconnected_at:'2026-10-30T00:00:00Z'},job),false);
 assert.equal(canDeliverSlackAssignment({...conn,notification_channel_id:'G123456789'},job),false);
 assert.equal(canDeliverSlackAssignment({...conn,notification_categories:['ticket']},job),false);
 assert.equal(canDeliverSlackAssignment({...conn,access_token_ciphertext:null},job),false);
});
test('output has no names, PII or training outcomes, only authenticated company link',()=>{
 const message=slackAssignmentMessage(a,'https://garciloga.com');
 assert.match(message,new RegExp('/teams/'+a+'/courses'));
 assert.doesNotMatch(message,/score|empleado|correo|evaluaci[oó]n/i);
 assert.throws(()=>slackAssignmentMessage(a,'https://evil.example/?inject=1'));
 assert.throws(()=>slackAssignmentMessage('other','https://garciloga.com'));
});
test('429 and bounded retry policy',()=>{
 assert.equal(slackRetrySeconds('SLACK_RATE_LIMITED:120',1),120);
 assert.equal(slackRetrySeconds('SLACK_RATE_LIMITED:99999',1),3600);
 assert.equal(slackRetrySeconds('SLACK_CONNECTION_UNAVAILABLE',9),960);
 assert.equal(slackPermanentError('SLACK_NOT_ALLOWED'),true);
 assert.equal(slackPermanentError('SLACK_RATE_LIMITED:30'),false);
});
