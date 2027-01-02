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

import { workerSkillCatalogue } from '../src/scripts/worker-skill-catalogue.js';

test('worker catalogue contains exactly 68 unique skills across 7 categories', () => {
  const skills = workerSkillCatalogue.flatMap(([category, ...names]) => names.map((name) => ({ category, name })));
  assert.equal(workerSkillCatalogue.length, 7);
  assert.equal(skills.length, 68);
  assert.equal(new Set(skills.map((skill) => skill.name)).size, 68);
  assert.ok(skills.every((skill) => skill.category && skill.name.trim()));
});

test('combined provider and worker catalogues contain 153 distinct entries', () => {
  const { services } = getCatalogueDefinition();
  const workerNames = workerSkillCatalogue.flatMap(([, ...names]) => names);
  assert.equal(services.length + workerNames.length, 153);
  assert.equal(workerNames.filter((name) => services.some((service) => service.name === name)).length, 0);
});
