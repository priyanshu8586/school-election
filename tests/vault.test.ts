import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
process.env.PASSWORD_VAULT_KEY = "test-key-for-vault";
const { encryptPassword, decryptPassword } = await import("@/lib/security/vault");

describe("password vault", () => {
  it("round-trips and does not store plaintext", () => {
    const blob = encryptPassword("Abcd1234wxyz")!;
    expect(blob).not.toContain("Abcd1234wxyz");
    expect(decryptPassword(blob)).toBe("Abcd1234wxyz");
  });
  it("uses a fresh IV each time and rejects tampering", () => {
    expect(encryptPassword("same")).not.toBe(encryptPassword("same"));
    const raw = Buffer.from(encryptPassword("secret")!, "base64"); raw[raw.length - 1] ^= 1;
    expect(decryptPassword(raw.toString("base64"))).toBeNull();
  });
});
