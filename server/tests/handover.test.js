// Check the handover files against the local API contract and configuration.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Read a project document from the same checkout as this test.
function read(path) {
  return readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
}
// Return setting names only so test errors never dump values.
function keys(path) {
  const names = [];
  for (const match of read(path).matchAll(/^([A-Z][A-Z0-9_]+)=/gm)) names.push(match[1]);
  return names.sort();
}
// Require a placeholder for every server setting and public Vite variable.
function examples() {
  const server = [],
    client = [];
  for (const match of read('server/src/config/env.js').matchAll(/^ {2}([A-Z_]+):/gm))
    server.push(match[1]);
  for (const match of read('client/src/config.js').matchAll(/env\.(VITE_[A-Z_]+)/g))
    client.push(match[1]);
  expect(server.length).toBeGreaterThan(20);
  expect(client.length).toBe(6);
  expect(keys('server/.env.example')).toEqual(server.sort());
  expect(keys('client/.env.example')).toEqual(client.sort());
  for (const name of ['MONGO_URI', 'JWT_SECRET'])
    expect(new RegExp('^' + name + '=\\r?$', 'm').test(read('server/.env.example'))).toBe(
      true,
    );
}
// Compare the route and HTTP method of each request, ignoring example query parameters.
function collection() {
  const docs = read('API_AND_SOCKET_CONTRACT.md');
  const expected = [];
  for (const match of docs.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| .([^\s`]+). \|/gm)) {
    const path = match[2].split('?')[0].replace(/:\w+/g, ':id');
    expected.push(match[1] + ' ' + path);
  }
  const data = JSON.parse(read('docs/postman_collection.json'));
  const variables = new Map();
  for (const field of data.variable) variables.set(field.key, field.value);
  for (const field of ['token', 'password', 'newPassword', 'lat', 'lng'])
    expect(!variables.get(field)).toBe(true);
  const actual = [];
  for (const folder of data.item)
    for (const { request } of folder.item) {
      const path = request.url.raw
        .split('?')[0]
        .replace('{{baseUrl}}', '')
        .replace(/{{\w+}}/g, ':id');
      actual.push(request.method + ' ' + path);
      const params = JSON.stringify(request).matchAll(/{{(\w+)}}/g);
      for (const match of params) expect(variables.has(match[1])).toBe(true);
      // Replace numeric placeholders only. String variables already have JSON quotes.
      if (request.body) JSON.parse(request.body.raw.replace(/{{(lat|lng)}}/g, '0'));
    }
  expect(expected.length).toBeGreaterThan(50);
  expect(actual.sort()).toEqual(expected.sort());
}
test('both example files cover the application settings', examples);
test('Postman covers every REST endpoint with valid JSON templates', collection);
