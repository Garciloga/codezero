import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('only recorded Garciloga social accounts are linked',()=>{
  const source=read('lib/garciloga-social-links.ts');
  for(const value of [
    'https://www.instagram.com/garciloga',
    'https://www.facebook.com/share/1EXisVq64c/',
    'https://www.tiktok.com/@garciloga',
    'https://www.linkedin.com/company/144046481/',
  ])assert.ok(source.includes(value),value);
  assert.equal((source.match(/key: "/g)||[]).length,4);
  assert.ok(!source.includes('/admin/dashboard/'));
});

test('social links are secure, keyboard accessible and available to guests and users',()=>{
  const component=read('app/components/garciloga-social-links.tsx');
  assert.match(component,/target="_blank"/);
  assert.match(component,/rel="noopener noreferrer"/);
  assert.match(component,/aria-label/);
  for(const path of [
    'app/components/public-footer.tsx',
    'app/(public)/contact/page.tsx',
    'app/profile/page.tsx',
  ])assert.match(read(path),/<GarcilogaSocialLinks(?:\s|\/>)/,path);
});
