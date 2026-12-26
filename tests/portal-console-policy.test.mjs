import {test} from "node:test";
import assert from "node:assert/strict";
import {isKnownVercelFeedbackNoise} from "../scripts/portal-console-policy.mjs";

const feedback="https://vercel.live/_next-live/feedback/feedback.js";
test("se ignora exclusivamente el bloqueo CSP conocido de comentarios de Vercel",()=>{
  assert.equal(isKnownVercelFeedbackNoise("Loading the script '"+feedback+"' violates Content Security Policy directive: script-src 'self'"),true);
});
test("el 401 de feedback Vercel se reconoce por origen de recurso, nunca por el código solo",()=>{
  assert.equal(isKnownVercelFeedbackNoise("Failed to load resource: the server responded with a status of 401 ()",feedback),true);
  assert.equal(isKnownVercelFeedbackNoise("Failed to load resource: the server responded with a status of 401 ()","https://codezero-qa.vercel.app/api/health"),false);
  assert.equal(isKnownVercelFeedbackNoise("Failed to load resource: the server responded with a status of 401 ()"),false);
});
test("TypeError de la aplicación nunca se oculta",()=>{
  assert.equal(isKnownVercelFeedbackNoise("Uncaught TypeError: Cannot read properties of null","https://codezero-qa.vercel.app/_next/static/chunk.js"),false);
  assert.equal(isKnownVercelFeedbackNoise("Uncaught TypeError: render failed",feedback),false);
});
test("CSP, 401 y recursos bloqueados de cualquier URL ajena permanecen visibles",()=>{
  for(const url of ["https://codezero-qa.vercel.app/_next/app.js","https://stripe.com/resource.js","https://vercel.live/other-script.js"]){
    assert.equal(isKnownVercelFeedbackNoise("Loading the script '"+url+"' violates Content Security Policy directive: script-src 'self'"),false);
  }
});
