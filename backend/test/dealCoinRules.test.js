import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDealCoins, dealCoinWalletValue } from '../src/utils/dealCoinRules.js';

test('awards 10 coins per ₹100 proportionally using whole coins', () => {
  assert.equal(calculateDealCoins(100), 10);
  assert.equal(calculateDealCoins(299), 29);
  assert.equal(calculateDealCoins(99), 9);
});

test('does not award coins for invalid or non-positive amounts', () => {
  assert.equal(calculateDealCoins(0), 0);
  assert.equal(calculateDealCoins(-100), 0);
  assert.equal(calculateDealCoins('invalid'), 0);
});

test('100 Deal Coins equal ₹1 wallet credit value', () => {
  assert.equal(dealCoinWalletValue(100), 1);
  assert.equal(dealCoinWalletValue(250), 2.5);
  assert.equal(dealCoinWalletValue(-5), 0);
});
