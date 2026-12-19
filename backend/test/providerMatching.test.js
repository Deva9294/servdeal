import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProviderScore } from '../src/services/rankingService.js';
import { distanceKm } from '../src/services/providerMatchingService.js';

const providerAt = (lng, lat) => ({
  _id: 'provider-test',
  currentLocation: { type: 'Point', coordinates: [lng, lat] },
  serviceRadiusKm: 20,
  isOnline: true,
  rating: 4.8,
  reviewCount: 40,
  completedJobs: 90,
  cancelledJobs: 5,
  avgResponseTimeMinutes: 8,
  acceptedJobs: 95,
  totalJobRequests: 100,
});

test('provider matching distance uses a geographic distance in kilometres', () => {
  const km = distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
  assert.ok(km > 110 && km < 112);
});

test('provider score stays normalized and rewards closer qualified providers', () => {
  const near = calculateProviderScore(providerAt(77.4, 23.2), 23.2, 77.4);
  const far = calculateProviderScore(providerAt(77.6, 23.2), 23.2, 77.4);

  assert.ok(near.finalScore >= 0 && near.finalScore <= 1);
  assert.ok(far.finalScore >= 0 && far.finalScore <= 1);
  assert.ok(near.finalScore > far.finalScore);
  assert.equal(near.distanceKm, 0);
  assert.ok(near.breakdown.distanceScore > far.breakdown.distanceScore);
});
