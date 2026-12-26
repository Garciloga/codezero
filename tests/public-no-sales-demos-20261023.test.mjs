import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const marketingPages = [
  'app/(public)/page.tsx',
  'app/(public)/companies/page.tsx',
  'app/(public)/contact/page.tsx',
  'app/(public)/pricing/page.tsx',
  'app/(public)/programas/page.tsx',
  'app/(public)/como-funciona/page.tsx',
  'app/(public)/ruta/page.tsx',
  'app/guides/companies/page.tsx',
  'app/faq/page.tsx',
  'app/components/public-header.tsx',
  'app/components/public-footer.tsx',
];

test('Las páginas públicas no ofrecen ni agendan demos comerciales', () => {
  for (const path of marketingPages) {
    assert.doesNotMatch(
      read(path),
      /(?:solicita(?:r)?|agenda(?:r)?|reserva(?:r)?|ofrece(?:r)?)\s+(?:una?\s+)?(?:demo|demostraci[oó]n|llamada|cita)/i,
      path,
    );
  }
});

test('Para empresas informa sin presentar demos comerciales', () => {
  const companies = read('app/(public)/companies/page.tsx');
  assert.doesNotMatch(companies, /CompanyDemo|Esta demostraci[oó]n/i);
  assert.match(companies, /Explorar programas/);
  assert.match(companies, /Conocer c[oó]mo funciona/);
  assert.match(companies, /href="\/planes#planes-empresariales"/);
  assert.match(companies, /href="\/contact"/);
});

test('Contacto empresarial usa únicamente canales institucionales', () => {
  const contact = read('app/(public)/contact/page.tsx');
  assert.match(contact, /Enviar correo/);
  assert.match(contact, /WhatsApp Business/);
  assert.match(contact, /Crear ticket/);
  assert.doesNotMatch(contact, /(?:agenda(?:r)?|solicita(?:r)?)\s+(?:una?\s+)?(?:demo|llamada)/i);
});
