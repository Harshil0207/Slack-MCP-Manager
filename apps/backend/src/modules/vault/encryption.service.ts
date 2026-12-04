import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';

export interface EncryptedPayload {
  ciphertext: string;
  nonce: string;
  authTag: string;
  version: number;
}

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export class EncryptionService {
  private parseKey(raw: string): Buffer {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    const base64Buf = Buffer.from(raw, 'base64');
    if (base64Buf.length === 32) {
      return base64Buf;
    }
    // Derive a deterministic 32-byte key if a passphrase was supplied
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }

  private getKeyForVersion(version: number): Buffer {
    const env = getEnv();
    const envRecord = process.env as Record<string, string | undefined>;
    const specific = envRecord[`VAULT_ENCRYPTION_KEY_V${version}`];
    if (specific) {
      return this.parseKey(specific);
    }
    if (version === 1) {
      return this.parseKey(env.VAULT_ENCRYPTION_KEY_V1);
    }
    if (version === 2 && env.VAULT_ENCRYPTION_KEY_V2) {
      return this.parseKey(env.VAULT_ENCRYPTION_KEY_V2);
    }
    throw new Error(`Encryption key for version ${version} is not configured`);
  }

  getActiveVersion(): number {
    return getEnv().VAULT_ACTIVE_KEY_VERSION;
  }

  encrypt(plaintext: string, version = this.getActiveVersion()): EncryptedPayload {
    const key = this.getKeyForVersion(version);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      ciphertext: encrypted.toString('base64'),
      nonce: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      version,
    };
  }

  decrypt(payload: EncryptedPayload): string {
    const key = this.getKeyForVersion(payload.version);
    const iv = Buffer.from(payload.nonce, 'base64');
    const authTag = Buffer.from(payload.authTag, 'base64');
    const ciphertext = Buffer.from(payload.ciphertext, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  }
}

export const encryptionService = new EncryptionService();
