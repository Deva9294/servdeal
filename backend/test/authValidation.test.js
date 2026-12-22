import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEmail,
  validateLoginInput,
  validateNewPassword,
  validateRegistrationInput,
} from '../src/utils/authValidation.js';

test('normalizes email addresses before lookup and persistence', () => {
  assert.equal(normalizeEmail('  USER@Example.COM '), 'user@example.com');
  assert.equal(normalizeEmail(null), '');
});

test('registration accepts a valid role and normalizes the email', () => {
  const result = validateRegistrationInput({
    name: '  ServDeal Customer ',
    email: 'CUSTOMER@EXAMPLE.COM',
    password: 'StrongPass123',
    role: 'customer',
  });
  assert.deepEqual(result, {
    name: 'ServDeal Customer',
    email: 'customer@example.com',
    password: 'StrongPass123',
    role: 'customer',
  });
});

test('registration never accepts an administrative role from public input', () => {
  const result = validateRegistrationInput({
    name: 'Test User',
    email: 'test@example.com',
    password: 'StrongPass123',
    role: 'admin',
  });
  assert.equal(result.role, 'customer');
});

test('registration rejects weak passwords and malformed emails', () => {
  assert.throws(() => validateRegistrationInput({
    name: 'Test User', email: 'test@example.com', password: 'short', role: 'customer',
  }), /Password must be between 8 and 72 characters/);
  assert.throws(() => validateRegistrationInput({
    name: 'Test User', email: 'not-an-email', password: 'StrongPass123',
  }), /valid email/);
});

test('login normalizes email and rejects empty credentials', () => {
  assert.deepEqual(validateLoginInput({
    email: ' USER@example.com ', password: 'password123',
  }), { email: 'user@example.com', password: 'password123' });
  assert.throws(() => validateLoginInput({ email: 'user@example.com', password: '' }), /Invalid email or password/);
});

test('new password validation enforces bcrypt-safe length bounds', () => {
  assert.equal(validateNewPassword('StrongPass123'), 'StrongPass123');
  assert.throws(() => validateNewPassword('short'), /8 and 72 characters/);
  assert.throws(() => validateNewPassword('x'.repeat(73)), /8 and 72 characters/);
});

test('password validation enforces the bcrypt UTF-8 byte limit', () => {
  assert.throws(() => validateNewPassword('अ'.repeat(25)), /8 and 72 characters/);
  assert.throws(() => validateLoginInput({
    email: 'user@example.com',
    password: 'अ'.repeat(25),
  }), /Invalid email or password/);
});
