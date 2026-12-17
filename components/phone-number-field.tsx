"use client";

import { useState } from "react";
import { indianNationalNumber, normalizePhoneNumber } from "@/lib/phone-number";

type Props = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
};

export function PhoneNumberField({ value, onChange, required = true }: Props) {
  const [international, setInternational] = useState(false);

  function switchToInternational() {
    const normalized = normalizePhoneNumber(value);
    onChange(normalized || "");
    setInternational(true);
  }

  function switchToIndia() {
    const normalized = normalizePhoneNumber(value);
    onChange(normalized?.startsWith("+91") ? normalized.slice(3) : "");
    setInternational(false);
  }

  return (
    <div className="phone-number-control">
      {international ? (
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required={required}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="+44 20 1234 5678"
          aria-label="International phone number with country code"
        />
      ) : (
        <div className="phone-national-input">
          <span aria-hidden="true">+91</span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            required={required}
            pattern="[6-9][0-9]{9}"
            maxLength={12}
            value={indianNationalNumber(value)}
            onChange={(event) => onChange(indianNationalNumber(event.target.value))}
            placeholder="98765 43210"
            aria-label="10-digit Indian mobile number"
          />
        </div>
      )}
      <button
        type="button"
        className="phone-country-toggle"
        onClick={international ? switchToIndia : switchToInternational}
      >
        {international ? "Use India (+91)" : "Use another country code"}
      </button>
      <small className="field-hint">
        {international
          ? "Enter the complete international number, including + and its country calling code."
          : "Enter your 10-digit Indian mobile number; +91 is added automatically."}
      </small>
    </div>
  );
}
