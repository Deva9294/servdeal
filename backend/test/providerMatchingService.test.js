import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_RADIUS_KM,
  buildProviderPriceQuote,
  distanceKm,
  isProviderDiscoverable,
  isWithinProviderRadius,
} from '../src/services/providerMatchingService.js';

const eligibleProvider = () => ({
  verificationStatus: 'verified',
  shopLocationVerificationStatus: 'verified',
  shopLocationVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  isOnline: true,
  currentLocation: { coordinates: [77.5946, 12.9716] },
});

test('platform provider matching radius is capped at 20 km', () => {
  assert.equal(PLATFORM_RADIUS_KM, 20);
  assert.equal(isWithinProviderRadius({ serviceRadiusKm: 50 }, 20), true);
  assert.equal(isWithinProviderRadius({ serviceRadiusKm: 50 }, 20.01), false);
});

test('provider-specific smaller radius is respected', () => {
  assert.equal(isWithinProviderRadius({ serviceRadiusKm: 5 }, 5), true);
  assert.equal(isWithinProviderRadius({ serviceRadiusKm: 5 }, 5.01), false);
});

test('only admin-verified, shop-location-verified, online providers with valid GPS are discoverable', () => {
  assert.equal(isProviderDiscoverable(eligibleProvider()), true);

  assert.equal(isProviderDiscoverable({ ...eligibleProvider(), isOnline: false }), false);
  assert.equal(isProviderDiscoverable({ ...eligibleProvider(), verificationStatus: 'pending_verification' }), false);
  assert.equal(isProviderDiscoverable({ ...eligibleProvider(), shopLocationVerificationStatus: 'pending' }), false);
  assert.equal(isProviderDiscoverable({ ...eligibleProvider(), shopLocationVerifiedAt: null }), false);
  assert.equal(isProviderDiscoverable({
    ...eligibleProvider(),
    currentLocation: { coordinates: [0, 0] },
  }), false);
  assert.equal(isProviderDiscoverable({
    ...eligibleProvider(),
    currentLocation: { coordinates: [NaN, 77] },
  }), false);
});

test('distance calculation returns zero for the same point and a realistic road-independent distance', () => {
  assert.equal(distanceKm({ lat: 22.7196, lng: 75.8577 }, { lat: 22.7196, lng: 75.8577 }), 0);
  const distance = distanceKm(
    { lat: 22.7196, lng: 75.8577 },
    { lat: 22.7296, lng: 75.8577 },
  );
  assert.ok(distance > 1 && distance < 1.2);
});

test('provider-specific service price, labour and travel charges form the quote', () => {
  const provider = {
    servicePricing: [{ service: 'service-1', serviceFee: 250, labourCharge: 100 }],
    travelRatePerKm: 10,
  };
  const quote = buildProviderPriceQuote(provider, { _id: 'service-1' }, 4.25);
  assert.equal(quote.isPricingConfigured, true);
  assert.deepEqual(quote.pricingQuote, {
    serviceFee: 250,
    labourCharge: 100,
    travelRatePerKm: 10,
    travelDistanceKm: 4.25,
    travelCharge: 42.5,
    estimatedTotal: 392.5,
  });
});

test('unconfigured service pricing is never represented as configured', () => {
  const quote = buildProviderPriceQuote({
    servicePricing: [],
    travelRatePerKm: 0,
  }, { _id: 'service-1' }, 2);
  assert.equal(quote.isPricingConfigured, false);
  assert.equal(quote.pricingQuote.estimatedTotal, 0);
});
