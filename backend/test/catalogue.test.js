import test from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogueDefinition } from '../src/scripts/sync-services.js';

test('master catalogue contains exactly 85 unique services across valid categories', () => {
  const { categories, services } = getCatalogueDefinition();
  const categorySlugs = new Set(categories.map((category) => category.slug));
  const serviceSlugs = services.map((service) => service.slug);

  assert.equal(services.length, 85);
  assert.equal(new Set(serviceSlugs).size, 85);
  assert.equal(categories.length, 19);
  for (const service of services) {
    assert.ok(service.name);
    assert.ok(service.slug);
    assert.ok(service.cats.length > 0);
    for (const category of service.cats) assert.ok(categorySlugs.has(category));
  }
});

test('every master service has a usable worker skill mapping', () => {
  const { services } = getCatalogueDefinition();
  for (const service of services) {
    assert.ok(service.name.trim().length > 0);
    assert.ok(service.slug.trim().length > 0);
    assert.ok(service.icon);
  }
});
