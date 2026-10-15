import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Independent flow keys catch an integration replacing one feature's dictionary
// with another branch's dictionary. Translation values stay in the catalogs.
const flows={
 auth:['Recupera tu acceso','Este enlace no es válido o ya venció','Tu correo ha sido verificado. Ya puedes iniciar sesión.'],
 training:['Mis entregas y feedback','Mis actividades asignadas','Enviando…','Comprobar revisión en otra pestaña'],
};
for(const locale of ['en','fr','pt'])test(`${locale} retains Auth and training translations together`,()=>{
 const dictionary=JSON.parse(readFileSync(`lib/localization/${locale}-client-extension.json`,'utf8'));
 for(const keys of Object.values(flows))for(const key of keys){
  assert.ok(typeof dictionary[key]==='string'&&dictionary[key].trim(),`${locale}: missing ${key}`);
 }
});
