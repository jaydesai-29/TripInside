/**
 * Client-side security utilities matching TripInside Web / Cloudflare Pages backend policy 1:1.
 */

const COMMON_WEAK = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "qwerty123",
  "admin123",
  "welcome123",
  "tripinside",
]);

export function isValidEmail(email: string): boolean {
  const clean = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) && clean.length <= 160;
}

export function checkPasswordPolicy(password: string): string | null {
  if (password.length < 8 || password.length > 128) {
    return "Password must be 8–128 characters.";
  }
  if (COMMON_WEAK.has(password.toLowerCase())) {
    return "Choose a less common password.";
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Password must include uppercase, lowercase, and a number.";
  }
  return null;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Weak" | "Fair" | "Good" | "Strong";
  hasLen: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
}

export function getPasswordStrength(password: string): PasswordStrength {
  const hasLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const notWeak = !COMMON_WEAK.has(password.toLowerCase());

  let pts = 0;
  if (hasLen) pts += 1;
  if (hasUpper && hasLower) pts += 1;
  if (hasDigit) pts += 1;
  if (hasSpecial || password.length >= 12) pts += 1;
  if (!notWeak && password.length > 0) pts = Math.min(pts, 1);

  const score = Math.max(0, Math.min(4, pts)) as 0 | 1 | 2 | 3 | 4;
  const label = score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : "Strong";
  return { score, label, hasLen, hasUpper, hasLower, hasDigit, hasSpecial };
}

/**
 * Strips invisible control / zero-width characters before storing or sending user text.
 */
export function sanitizeUserInput(raw: string, maxLen = 200): string {
  return raw.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, "").trim().slice(0, maxLen);
}

/**
 * Blocks dangerous URI schemes (javascript:, data:, file:) before invoking Linking.openURL.
 */
export function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "tel:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}
