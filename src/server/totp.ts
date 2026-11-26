import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import process from "node:process";

export class TotpEncryptionConfigError extends Error {
  constructor() {
    super("MUSE_TOTP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
    this.name = "TotpEncryptionConfigError";
  }
}

export type EncryptedTotpSecret = {
  secret_ciphertext: Buffer;
  secret_iv: Buffer;
  secret_auth_tag: Buffer;
};

function getEncryptionKey(): Buffer {
  const encodedKey = process.env.MUSE_TOTP_ENCRYPTION_KEY;
  if (!encodedKey) throw new TotpEncryptionConfigError();

  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32 || key.toString("base64") !== encodedKey) {
    throw new TotpEncryptionConfigError();
  }
  return key;
}

export function encryptTotpSecret(secret: string): EncryptedTotpSecret {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return {
    secret_ciphertext: ciphertext,
    secret_iv: iv,
    secret_auth_tag: cipher.getAuthTag(),
  };
}

export function decryptTotpSecret(
  encrypted: EncryptedTotpSecret,
): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    encrypted.secret_iv,
  );
  decipher.setAuthTag(encrypted.secret_auth_tag);
  return Buffer.concat([
    decipher.update(encrypted.secret_ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
