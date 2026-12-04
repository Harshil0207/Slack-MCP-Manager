import { describe, it, expect } from 'vitest';
import { EncryptionService } from '../src/modules/vault/encryption.service.js';

describe('EncryptionService (AES-256-GCM Token Vault)', () => {
  const service = new EncryptionService();

  it('encrypts and decrypts a Slack token round-trip', () => {
    const token = 'xoxb-1234567890-abcdefg';
    const encrypted = service.encrypt(token, 1);

    expect(encrypted.ciphertext).not.toContain('xoxb-');
    expect(encrypted.nonce).toBeTruthy();
    expect(encrypted.authTag).toBeTruthy();
    expect(encrypted.version).toBe(1);

    const decrypted = service.decrypt(encrypted);
    expect(decrypted).toBe(token);
  });

  it('uses a unique nonce for every encryption operation', () => {
    const token = 'xoxp-same-token-value';
    const enc1 = service.encrypt(token, 1);
    const enc2 = service.encrypt(token, 1);

    expect(enc1.nonce).not.toBe(enc2.nonce);
    expect(enc1.ciphertext).not.toBe(enc2.ciphertext);
  });

  it('supports key rotation between v1 and v2', () => {
    const token = 'xoxb-rotated-secret';
    const encV1 = service.encrypt(token, 1);
    const encV2 = service.encrypt(token, 2);

    expect(service.decrypt(encV1)).toBe(token);
    expect(service.decrypt(encV2)).toBe(token);
  });

  it('rejects tampered ciphertext via GCM authTag verification', () => {
    const encrypted = service.encrypt('xoxb-sensitive-token', 1);
    const tampered = {
      ...encrypted,
      ciphertext: Buffer.from('tampered-payload').toString('base64'),
    };
    expect(() => service.decrypt(tampered)).toThrow();
  });
});
