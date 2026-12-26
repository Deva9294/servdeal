import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProviderScore } from '../src/services/rankingService.js';
import { buildProviderPriceQuote, distanceKm, isProviderDiscoverable, isWithinProviderRadius, canShareLiveLocation } from '../src/services/providerMatchingService.js';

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


test('provider quote combines provider service fee, per-service labour and distance-based travel', () => {
  const provider = {
    travelRatePerKm: 12,
    labourCharge: 80,
    servicePricing: [{ service: 'service-1', serviceFee: 299, labourCharge: 50 }],
  };
  const quote = buildProviderPriceQuote(provider, { _id: 'service-1', basePrice: 250 }, 2.5).pricingQuote;

  assert.deepEqual(quote, {
    serviceFee: 299,
    labourCharge: 50,
    travelRatePerKm: 12,
    travelDistanceKm: 2.5,
    travelCharge: 30,
    estimatedTotal: 379,
  });
});

test('provider quote does not silently use catalogue base price when provider pricing is missing', () => {
  const provider = { travelRatePerKm: 0, labourCharge: 75, servicePricing: [] };
  const quote = buildProviderPriceQuote(provider, { _id: 'service-2', basePrice: 299 }, 3).pricingQuote;

  assert.equal(quote.serviceFee, 0);
  assert.equal(quote.labourCharge, 75);
  assert.equal(quote.travelCharge, 0);
  assert.equal(quote.estimatedTotal, 75);
});

test('provider presence remains discoverable after logout while explicit Online status is retained', () => {
  const provider = {
    ...providerAt(77.4, 23.2),
    verificationStatus: 'verified',
    shopLocationVerificationStatus: 'verified',
    shopLocationVerifiedAt: new Date('2026-12-01T00:00:00.000Z'),
    locationUpdatedAt: new Date('2020-01-01T00:00:00.000Z'),
  };

  assert.equal(isProviderDiscoverable(provider), true);
  assert.equal(isProviderDiscoverable({ ...provider, isOnline: false }), false);
  assert.equal(isProviderDiscoverable({ ...provider, verificationStatus: 'pending_verification' }), false);
});


test('provider discovery and booking enforce the same provider-specific radius', () => {
  const provider = { serviceRadiusKm: 5 };
  assert.equal(isWithinProviderRadius(provider, 5), true);
  assert.equal(isWithinProviderRadius(provider, 5.01), false);
  assert.equal(isWithinProviderRadius(provider, 20), false);
  assert.equal(isWithinProviderRadius({ serviceRadiusKm: 40 }, 20), true);
  assert.equal(isWithinProviderRadius({}, 20), true);
  assert.equal(isWithinProviderRadius({}, 20.01), false);
});


test('live GPS is shared only for an approved online provider with an active journey', () => {
  const provider = {
    ...providerAt(77.4, 23.2),
    verificationStatus: 'verified',
    shopLocationVerificationStatus: 'verified',
    shopLocationVerifiedAt: new Date('2026-12-01T00:00:00.000Z'),
  };
  assert.equal(canShareLiveLocation(provider, 1), true);
  assert.equal(canShareLiveLocation(provider, 0), false);
  assert.equal(canShareLiveLocation({ ...provider, isOnline: false }, 1), false);
  assert.equal(canShareLiveLocation({ ...provider, shopLocationVerificationStatus: 'pending' }, 1), false);
});
