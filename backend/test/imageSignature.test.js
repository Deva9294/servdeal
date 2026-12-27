import test from 'node:test';
import assert from 'node:assert/strict';
import { hasAllowedImageSignature } from '../src/utils/imageSignature.js';

test('accepts genuine JPEG, PNG and WEBP signatures', () => {
  assert.equal(hasAllowedImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00]), 'image/jpeg'), true);
  assert.equal(hasAllowedImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'), true);
  assert.equal(hasAllowedImageSignature(Buffer.from('RIFFxxxxWEBP'), 'image/webp'), true);
});

test('rejects spoofed MIME types, malformed signatures and non-buffer inputs', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  assert.equal(hasAllowedImageSignature(jpeg, 'image/png'), false);
  assert.equal(hasAllowedImageSignature(Buffer.from('not an image'), 'image/jpeg'), false);
  assert.equal(hasAllowedImageSignature(Buffer.from('RIFFxxxxNOPE'), 'image/webp'), false);
  assert.equal(hasAllowedImageSignature('image/jpeg', 'image/jpeg'), false);
  assert.equal(hasAllowedImageSignature(jpeg, 'application/octet-stream'), false);
});
