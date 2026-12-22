import assert from "node:assert/strict";
import test from "node:test";
import { parseCustomer } from "../lib/customer";
import { CMYKW_PALETTE, isCmykwPalette } from "../lib/cmykw";
import { isShopPrinterId } from "../lib/printers";
import { galleryFor } from "../lib/mixer";

test("direct-pay checkout accepts a phone or an email and keeps the payment note", () => {
  const email = parseCustomer({
    name: "Ada Family",
    contact: "ada@example.com",
    notes: "Print for Sunday",
    paymentNote: "Venmo",
  });
  assert.equal(email.contact, "ada@example.com");
  assert.equal(email.paymentNote, "Venmo");
  const phone = parseCustomer({
    name: "Ada Family",
    contact: "912-555-0148",
    notes: "",
    paymentNote: "Cash",
  });
  assert.equal(phone.contact, "912-555-0148");
});

test("direct-pay checkout rejects a missing name or unusable contact", () => {
  assert.throws(() => parseCustomer({ name: "A", contact: "ada@example.com" }), /Name/);
  assert.throws(() => parseCustomer({ name: "Ada Family", contact: "not-a-contact" }), /phone number or an email/);
});

test("the family rack is Bambu PLA Palette CMYKW only", () => {
  assert.equal(CMYKW_PALETTE.length, 5);
  assert.deepEqual(
    CMYKW_PALETTE.map((filament) => filament.hex),
    ["#0090DA", "#E24585", "#FCE300", "#000000", "#FFFFFF"],
  );
  assert.equal(isCmykwPalette(CMYKW_PALETTE), true);
  assert.equal(
    isCmykwPalette([...CMYKW_PALETTE, { name: "Red", hex: "#C12E1F", line: "PLA Basic" }]),
    false,
  );
});

test("Bambu measured mixing still builds CMYKW gallery colors", () => {
  const gallery = galleryFor(CMYKW_PALETTE.map((filament, index) => ({ slot: index + 1, hex: filament.hex })));
  assert.ok(gallery.length > 20);
  assert.ok(gallery.every((mix) => mix.measured));
});

test("the shop printer list stays on Bambu machines", () => {
  assert.equal(isShopPrinterId("u1"), false);
  assert.equal(isShopPrinterId("h3c"), false);
  assert.equal(isShopPrinterId("p3c"), true);
});
