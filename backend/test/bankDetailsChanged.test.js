import test from 'node:test';
import assert from 'node:assert/strict';
import { hasBankDestinationChanged } from '../src/utils/bankDetailsChanged.js';

const verifiedBank = {
  accountName: 'Ravi Pradhan',
  accountNumber: '123456789012',
  ifsc: 'SBIN0001234',
  upiId: 'ravi@upi',
  verificationStatus: 'verified',
};

test('unchanged saved destination remains verified when masked account number is omitted', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, {
    accountName: 'Ravi Pradhan', accountNumber: '', ifsc: 'SBIN0001234', upiId: 'ravi@upi',
  }), false);
});

test('changing account holder name requires re-verification', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, { accountName: 'Ravi K Pradhan' }), true);
});

test('changing IFSC requires re-verification', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, { ifsc: 'HDFC0001234' }), true);
});

test('changing UPI ID requires re-verification', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, { upiId: 'new@upi' }), true);
});

test('changing account number requires re-verification', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, { accountNumber: '987654321012' }), true);
});

test('partial updates do not treat omitted fields as changed', () => {
  assert.equal(hasBankDestinationChanged(verifiedBank, { ifsc: 'SBIN0001234' }), false);
});
