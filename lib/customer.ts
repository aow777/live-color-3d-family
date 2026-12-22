import type { Customer } from "./types";
import { HttpError } from "./http";

function text(raw: Record<string, unknown>, key: string, min: number, max: number, label: string): string {
  const value = String(raw[key] ?? "").trim();
  if (value.length < min || value.length > max) {
    throw new HttpError(400, `${label} needs ${min}–${max} characters.`);
  }
  return value;
}

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function looksLikePhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[+0-9().\-\s]+$/.test(value);
}

export function parseCustomer(input: unknown): Customer {
  if (!input || typeof input !== "object") throw new HttpError(400, "Add your name and a way to reach you.");
  const raw = input as Record<string, unknown>;
  const contact = text(raw, "contact", 5, 120, "Phone or email");
  if (!looksLikeEmail(contact) && !looksLikePhone(contact)) {
    throw new HttpError(400, "Use a phone number or an email address William can reply to.");
  }
  return {
    name: text(raw, "name", 2, 80, "Name"),
    contact,
    notes: String(raw.notes ?? "").trim().slice(0, 2000),
    paymentNote: String(raw.paymentNote ?? "").trim().slice(0, 200),
  };
}
