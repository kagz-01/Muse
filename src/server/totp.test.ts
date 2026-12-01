import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  TotpEncryptionConfigError,
} from "./totp";

const originalKey = process.env.MUSE_TOTP_ENCRYPTION_KEY;

afterEach(() => {
  if (originalKey === undefined) {
    delete process.env.MUSE_TOTP_ENCRYPTION_KEY;
  } else {
    process.env.MUSE_TOTP_ENCRYPTION_KEY = originalKey;
  }
});

describe("TOTP secret encryption", () => {
  it("encrypts secrets with authenticated encryption and decrypts them", () => {
    process.env.MUSE_TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP");

    expect(encrypted.secret_ciphertext.toString("utf8"))
      .not.toBe("JBSWY3DPEHPK3PXP");
    expect(decryptTotpSecret(encrypted)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("rejects modified ciphertext", () => {
    process.env.MUSE_TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP");
    const modified = Buffer.from(encrypted.secret_ciphertext);
    modified[0] ^= 1;

    expect(() => decryptTotpSecret({
      ...encrypted,
      secret_ciphertext: modified,
    })).toThrow();
  });

  it("requires a valid base64-encoded 32-byte key", () => {
    delete process.env.MUSE_TOTP_ENCRYPTION_KEY;
    expect(() => encryptTotpSecret("secret"))
      .toThrow(TotpEncryptionConfigError);

    process.env.MUSE_TOTP_ENCRYPTION_KEY = "not-a-key";
    expect(() => encryptTotpSecret("secret"))
      .toThrow(TotpEncryptionConfigError);
  });
});
