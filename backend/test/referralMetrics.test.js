import test from 'node:test';
import assert from 'node:assert/strict';
import { countUniqueReferees } from '../src/utils/referralMetrics.js';

test('counts one referred customer once across signup and first-booking milestones', () => {
  assert.equal(countUniqueReferees([
    { referee: { _id: 'customer-1' }, trigger: 'signup' },
    { referee: { _id: 'customer-1' }, trigger: 'first_booking' },
    { referee: { _id: 'customer-2' }, trigger: 'signup' },
  ]), 2);
});

test('supports populated and unpopulated referee references', () => {
  assert.equal(countUniqueReferees([
    { referee: 'customer-1' },
    { referee: { _id: 'customer-2' } },
    { referee: 'customer-1' },
  ]), 2);
});

test('empty or missing reward list returns zero', () => {
  assert.equal(countUniqueReferees([]), 0);
  assert.equal(countUniqueReferees(), 0);
});
