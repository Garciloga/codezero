import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('only recorded Garciloga social accounts are linked', () => {
  const source = read('lib/garciloga-social-links.ts');
  for (const value of [
    'https://www.instagram.com/garciloga',
    'https://www.facebook.com/share/1EXisVq64c/',
    'https://www.tiktok.com/@garciloga',
    'https://www.linkedin.com/company/144046481/',
  ]) assert.ok(source.includes(value), value);
  assert.equal((source.match(/key: "/g) || []).length, 4);
  assert.ok(!source.includes('https://www.linkedin.com/company/144046481/admin/'));
});

test('social links are secure and available to guests and users', () => {
  const component = read('app/components/garciloga-social-links.tsx');
  assert.ok(component.includes('target="_blank"'));
  assert.ok(component.includes('rel="noopener noreferrer"'));
  assert.ok(component.includes('aria-label'));
  for (const path of [
    'app/components/public-footer.tsx',
    'app/(public)/contact/page.tsx',
    'app/profile/page.tsx',
  ]) assert.ok(read(path).includes('<GarcilogaSocialLinks'), path);
});
