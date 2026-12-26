import { describe, expect, it } from "vitest";
import {
  isValidEmail,
  NEW_PASSWORD_PATH,
  passwordResetRedirectTo,
  recoveryCallbackSearch,
  safeRecoveryNextPath,
  toUserFacingPasswordResetError,
  validateNewPassword,
} from "./recovery";

describe("password recovery helpers", () => {
  it("builds redirectTo on the new-password route for localhost and LAN", () => {
    expect(passwordResetRedirectTo("http://localhost:3000")).toBe(
      "http://localhost:3000/nueva-contrasena",
    );
    expect(passwordResetRedirectTo("http://192.168.18.87:3000/")).toBe(
      "http://192.168.18.87:3000/nueva-contrasena",
    );
  });

  it("rejects open redirects on the callback next path", () => {
    expect(safeRecoveryNextPath("https://evil.example/phish")).toBe(
      NEW_PASSWORD_PATH,
    );
    expect(safeRecoveryNextPath("//evil.example")).toBe(NEW_PASSWORD_PATH);
    expect(safeRecoveryNextPath("/dashboard")).toBe(NEW_PASSWORD_PATH);
    expect(safeRecoveryNextPath(NEW_PASSWORD_PATH)).toBe(NEW_PASSWORD_PATH);
  });

  it("forwards PKCE code and token_hash to the callback", () => {
    expect(recoveryCallbackSearch({ code: "abc" })).toBe(
      "/auth/callback?next=%2Fnueva-contrasena&code=abc",
    );
    expect(
      recoveryCallbackSearch({ tokenHash: "hash", type: "recovery" }),
    ).toBe(
      "/auth/callback?next=%2Fnueva-contrasena&token_hash=hash&type=recovery",
    );
    expect(recoveryCallbackSearch({})).toBeNull();
    expect(recoveryCallbackSearch({ type: "recovery" })).toBeNull();
  });

  it("validates email and matching passwords", () => {
    expect(isValidEmail("dante@example.com")).toBe(true);
    expect(isValidEmail("no-es-email")).toBe(false);
    expect(validateNewPassword("12345678", "12345678")).toBeNull();
    expect(validateNewPassword("corta", "corta")).toMatch(/8 caracteres/);
    expect(validateNewPassword("12345678", "87654321")).toMatch(/no coinciden/);
  });

  it("maps recovery errors to Spanish copy", () => {
    expect(
      toUserFacingPasswordResetError(
        new Error("For security purposes, you can only request this after 60 seconds."),
      ),
    ).toMatch(/Espera un momento/);
    expect(
      toUserFacingPasswordResetError(new Error("Auth session missing!")),
    ).toMatch(/enlace no es válido/);
    expect(
      toUserFacingPasswordResetError(new Error("New password should be different from the old password.")),
    ).toMatch(/distinta/);
  });
});
