import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDealCoinRedemption } from '../src/utils/dealCoinRedemptionRules.js';

test('requires at least 1,000 coins', () => {
  assert.equal(calculateDealCoinRedemption({ payableAmount: 1000, requestedCoins: 999 }).coins, 0);
});

test('caps redemption at 20 percent of payable amount', () => {
  const result = calculateDealCoinRedemption({ payableAmount: 1000, requestedCoins: 50000 });
  assert.equal(result.coins, 20000);
  assert.equal(result.discountAmount, 200);
});

test('does not allow redemption when 20 percent cap is below ₹10', () => {
  assert.equal(calculateDealCoinRedemption({ payableAmount: 40, requestedCoins: 1000 }).coins, 0);
});

test('accepts an amount between minimum and cap', () => {
  const result = calculateDealCoinRedemption({ payableAmount: 1000, requestedCoins: 1500 });
  assert.equal(result.coins, 1500);
  assert.equal(result.discountAmount, 15);
});
