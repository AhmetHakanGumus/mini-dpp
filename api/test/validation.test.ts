import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCheckDigit, isFourteenDigits } from "../src/validation/gtin.js";
import { validateProductRow, type RawProductRow } from "../src/validation/product-row.js";

const row = (overrides: Partial<RawProductRow> = {}): RawProductRow => ({
  gtin: "08690000000012",
  modelName: "Slim Denim 501",
  batchNo: "B2027-01",
  cottonPercent: "98",
  elastanePercent: "2",
  productionPlace: "Denizli",
  carbonKgCo2e: "12.4",
  ...overrides,
});

const singleError = (raw: RawProductRow) => {
  const { errors } = validateProductRow(raw);
  assert.equal(errors.length, 1, JSON.stringify(errors));
  return errors[0]!;
};

for (const [gtin, digit] of [
  ["08690000000012", 2],
  ["08690000000029", 9],
  ["08690000000043", 3],
  ["08690000000050", 0],
  ["00012345678905", 5],
] as const) {
  test(`GS1 kontrol basamağı ${gtin} → ${digit}`, () => assert.equal(computeCheckDigit(gtin), digit));
}

test("14 hane dışındaki biçimler reddedilir", () => {
  for (const value of ["8690000000012", "086900000000120", "0869000000001A", "٠٨٦٩٠٠٠٠٠٠٠٠١٢"]) {
    assert.equal(isFourteenDigits(value), false, value);
  }
});

test("geçerli satır baştaki sıfırı korur ve sayıları çözer", () => {
  const result = validateProductRow(row());
  assert.ok(result.valid);
  assert.equal(result.row!.gtin, "08690000000012");
  assert.equal(result.row!.cottonPercent.toNumber(), 98);
  assert.equal(result.row!.carbonKgCo2e.toNumber(), 12.4);
});

test("hatalı GTIN raporlanır", () => {
  for (const [gtin, expected] of [
    ["", "boş"],
    ["8690000000012", "14 haneli"],
    ["0869000000001X", "14 haneli"],
    ["08690000000013", "kontrol basamağı"],
  ]) {
    const error = singleError(row({ gtin }));
    assert.equal(error.field, "gtin");
    assert.match(error.message, new RegExp(expected!));
  }
});

test("hatalı oranlar raporlanır", () => {
  for (const [cotton, elastane, field, expected] of [
    ["abc", "2", "elyaf_pamuk_yuzde", "sayısal"],
    ["98", "", "elyaf_elastan_yuzde", "boş"],
    ["-1", "101", "elyaf_pamuk_yuzde", "0 ile 100"],
    ["101", "-1", "elyaf_pamuk_yuzde", "0 ile 100"],
  ]) {
    const { errors } = validateProductRow(row({ cottonPercent: cotton, elastanePercent: elastane }));
    assert.ok(errors.some((e) => e.field === field && e.message.includes(expected!)), JSON.stringify(errors));
  }
});

test("oranların toplamı tam %100 olmalı", () => {
  const error = singleError(row({ cottonPercent: "95", elastanePercent: "3" }));
  assert.match(error.message, /%100/);
  assert.match(error.message, /%98/);
});

test("ondalıklı oranlar yuvarlama hatası olmadan toplanır", () => {
  assert.ok(validateProductRow(row({ cottonPercent: "99.9", elastanePercent: "0.1" })).valid);
});

test("sınır değerler kabul edilir", () => {
  assert.ok(validateProductRow(row({ cottonPercent: "100", elastanePercent: "0" })).valid);
  assert.ok(validateProductRow(row({ cottonPercent: "0", elastanePercent: "100" })).valid);
});

test("zorunlu metin alanları boş olamaz", () => {
  assert.equal(singleError(row({ modelName: undefined })).field, "model_adi");
  assert.equal(singleError(row({ batchNo: "  " })).field, "batch_no");
  assert.equal(singleError(row({ productionPlace: "" })).field, "uretim_yeri");
});

test("hatalı karbon değeri raporlanır", () => {
  for (const [carbon, expected] of [
    ["-0.1", "negatif"],
    ["abc", "sayısal"],
    ["12,4", "sayısal"],
    ["1e3", "sayısal"],
    ["", "boş"],
  ]) {
    const error = singleError(row({ carbonKgCo2e: carbon }));
    assert.equal(error.field, "karbon_kg_co2e");
    assert.match(error.message, new RegExp(expected!));
  }
});

test("sıfır karbon geçerli", () => assert.ok(validateProductRow(row({ carbonKgCo2e: "0" })).valid));

test("bir satırın tüm hataları birlikte döner", () => {
  const { errors } = validateProductRow({
    gtin: "", modelName: "", batchNo: "", cottonPercent: "x", elastanePercent: "y", productionPlace: "", carbonKgCo2e: "z",
  });
  assert.equal(errors.length, 7);
});
