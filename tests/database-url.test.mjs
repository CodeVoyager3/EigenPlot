import './load-ts.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { normalizeDatabaseUrl } = await import('@/lib/database-url');
const tls = (url) => {
  const q = new URL(normalizeDatabaseUrl(url)).searchParams;
  return [q.get('sslmode'), q.get('uselibpqcompat')];
};
const supabase = 'postgresql://postgres.ref:pw@aws-0-eu-west-1.pooler.supabase.com:6543/postgres';

test('Supabase strings are encrypted exactly as pasted', () => {
  assert.deepEqual(tls(supabase), ['require', 'true']);
  assert.deepEqual(tls(`${supabase}?sslmode=require`), ['require', 'true']);
  assert.deepEqual(tls('postgresql://postgres:pw@db.ref.supabase.co:5432/postgres'), ['require', 'true']);
});

test('a stricter choice and other hosts are left alone', () => {
  assert.deepEqual(tls(`${supabase}?sslmode=verify-full`), ['verify-full', null]);
  assert.deepEqual(tls('postgresql://u:p@ep-x.neon.tech/db?sslmode=require'), ['verify-full', null]);
  assert.deepEqual(tls('postgresql://u:p@evil-supabase.com.example.org/db'), [null, null]);
  assert.deepEqual(tls('postgresql://u:p@localhost/db'), [null, null]);
});

test('special characters in the credentials survive', () => {
  const encoded = encodeURIComponent('@/:#?');
  const url = new URL(supabase);
  url.password = encoded;
  assert.equal(new URL(normalizeDatabaseUrl(url.href)).password, encoded);
  assert.equal(normalizeDatabaseUrl(undefined), '');
});
