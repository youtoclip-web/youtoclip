const INDIAN_NATIONAL_NUMBER = /^[6-9]\d{9}$/;
const E164_NUMBER = /^[1-9]\d{7,14}$/;

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

export function indianNationalNumber(value: string) {
  const digits = digitsOnly(value);
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits;
}

/** Normalizes Indian national input and existing international E.164 input. */
export function normalizePhoneNumber(value: string): string | null {
  const raw = value.trim();
  if (!raw || !/^[+\d\s().-]+$/.test(raw)) return null;

  const international = raw.startsWith("+") || raw.startsWith("00");
  const digits = digitsOnly(international && raw.startsWith("00") ? raw.slice(2) : raw);

  if (international) {
    if (!E164_NUMBER.test(digits)) return null;
    if (digits.startsWith("91") && !INDIAN_NATIONAL_NUMBER.test(digits.slice(2))) return null;
    return `+${digits}`;
  }

  if (INDIAN_NATIONAL_NUMBER.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91") && INDIAN_NATIONAL_NUMBER.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return null;
}
