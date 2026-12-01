import { describe, expect, it } from "vitest";
import { mergeSettingsPreferences } from "./settings";

describe("settings preferences", () => {
  it("merges partial profile and privacy updates without dropping other fields", () => {
    const merged = mergeSettingsPreferences(
      {
        profile: { location: "Nairobi", timezone: "Africa/Nairobi" },
        privacySecurity: {
          accountVisibility: "private",
          showEmailInProfile: true,
        },
        appearance: { theme: "dim" },
      },
      {
        profile: { location: "Mombasa" },
        privacySecurity: { accountVisibility: "public" },
      },
    );

    expect(merged).toEqual({
      profile: { location: "Mombasa", timezone: "Africa/Nairobi" },
      privacySecurity: {
        accountVisibility: "public",
        showEmailInProfile: true,
      },
      appearance: { theme: "dim" },
    });
  });

  it("replaces non-profile preference groups and handles invalid stored data", () => {
    expect(mergeSettingsPreferences(null, { notifications: { inApp: false } }))
      .toEqual({ notifications: { inApp: false } });
  });

  it("does not allow general settings updates to change server-managed 2FA status", () => {
    expect(mergeSettingsPreferences(
      { privacySecurity: { twoFactorEnabled: true, accountVisibility: "private" } },
      { privacySecurity: { twoFactorEnabled: false, accountVisibility: "public" } },
    )).toEqual({
      privacySecurity: { twoFactorEnabled: true, accountVisibility: "public" },
    });
  });
});
