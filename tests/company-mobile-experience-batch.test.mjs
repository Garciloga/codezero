import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {loadTs} from './helpers/load-typescript.mjs';

const {readCompanyMobileExperience, readCompanyMobileExperiences} = loadTs('lib/company-mobile-experience.ts');
const id = n => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;

function fixture({cap = 1000, failOffset = null} = {}) {
  const requests = [], rows = Array.from({length: 205}, (_, index) => ({organization_id: id(index + 1),
    experience: index % 2 ? 'classic' : 'pocket'}));
  const client = createClient('https://example.supabase.co', 'validation-placeholder', {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: async input => {
      const url = new URL(String(input)); requests.push(url);
      assert.equal(url.pathname, '/rest/v1/organization_mobile_experience');
      const filter = url.searchParams.get('organization_id');
      let selected;
      if (filter.startsWith('eq.')) selected = rows.filter(row => row.organization_id === filter.slice(3));
      else {
        assert.ok(filter.startsWith('in.(') && filter.endsWith(')'));
        const ids = filter.slice(4, -1).split(',');
        assert.ok(ids.length <= 100);
        selected = rows.filter(row => ids.includes(row.organization_id));
      }
      const offset = Number(url.searchParams.get('offset') ?? 0);
      if (offset === failOffset) return Response.json({message: 'controlled read failure'}, {status: 503});
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), cap);
      const data = selected.slice(offset, offset + limit).map(row => url.searchParams.get('select') === 'experience'
        ? {experience: row.experience} : row);
      return Response.json(data, {headers: {'Content-Range': `${offset}-${offset + Math.max(0, data.length - 1)}/${selected.length}`}});
    }},
  });
  return {client, requests};
}

test('profile modes replace one request per company with one scoped batch and preserve outcomes', async t => {
  const x = fixture(), ids = Array.from({length: 20}, (_, index) => id(index + 1));
  const before = await Promise.all(ids.map(org => readCompanyMobileExperience(x.client, org)));
  assert.equal(x.requests.length, 20);
  x.requests.length = 0;
  const after = await readCompanyMobileExperiences(x.client, ids);
  assert.deepEqual(ids.map(org => after.get(org)), before);
  assert.equal(x.requests.length, 1);
  assert.equal(x.requests[0].searchParams.get('select'), 'organization_id,experience');
  t.diagnostic('20-company profile fixture: mobile-mode HTTP requests 20→1, identical per-company results.');
});

test('low Data API caps and batches above 100 companies never truncate presentation choices', async () => {
  const x = fixture({cap: 2}), ids = Array.from({length: 205}, (_, index) => id(index + 1));
  const result = await readCompanyMobileExperiences(x.client, ids);
  assert.equal(result.size, 205);
  for (let index = 0; index < ids.length; index++) assert.equal(result.get(ids[index]), index % 2 ? 'classic' : 'pocket');
  assert.equal(x.requests.length, 103);
});

test('empty/invalid choices never query; one unique company preserves the single-row fast path', async () => {
  const x = fixture();
  assert.equal((await readCompanyMobileExperiences(x.client, [])).size, 0);
  assert.equal((await readCompanyMobileExperiences(x.client, ['invalid'])).get('invalid'), 'classic');
  assert.equal(x.requests.length, 0);
  const result = await readCompanyMobileExperiences(x.client, [id(1), id(1), 'invalid']);
  assert.equal(x.requests.length, 1);
  assert.equal(x.requests[0].searchParams.get('organization_id'), `eq.${id(1)}`);
  assert.equal(result.get(id(1)), 'pocket');
});

test('missing rows and failed pagination keep conservative fallbacks; future reads are not cached', async () => {
  const failed = fixture({cap: 1, failOffset: 1});
  const result = await readCompanyMobileExperiences(failed.client, [id(1), id(2)]);
  assert.deepEqual([...result.values()], ['classic', 'classic']);
  const x = fixture();
  const missing = await readCompanyMobileExperiences(x.client, [id(1), id(999)]);
  assert.equal(missing.get(id(1)), 'pocket');
  assert.equal(missing.get(id(999)), 'classic');
  await readCompanyMobileExperiences(x.client, [id(1), id(999)]);
  assert.equal(x.requests.length, 2);
});
