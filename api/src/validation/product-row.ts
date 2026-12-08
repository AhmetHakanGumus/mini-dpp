import { Decimal } from "decimal.js";
import { computeCheckDigit, isFourteenDigits } from "./gtin.js";

export const Columns = {
  gtin: "gtin",
  modelName: "model_adi",
  batchNo: "batch_no",
  cotton: "elyaf_pamuk_yuzde",
  elastane: "elyaf_elastan_yuzde",
  productionPlace: "uretim_yeri",
  carbon: "karbon_kg_co2e",
} as const;

export const REQUIRED_COLUMNS = Object.values(Columns);

/** CSV'den okunan, henüz doğrulanmamış ham satır. */
export interface RawProductRow {
  gtin?: string;
  modelName?: string;
  batchNo?: string;
  cottonPercent?: string;
  elastanePercent?: string;
  productionPlace?: string;
  carbonKgCo2e?: string;
}

/** Tüm kurallardan geçmiş, sayıları çözülmüş satır. */
export interface ValidProductRow {
  gtin: string;
  modelName: string;
  batchNo: string;
  cottonPercent: Decimal;
  elastanePercent: Decimal;
  productionPlace: string;
  carbonKgCo2e: Decimal;
}

export interface FieldError {
  field: string;
  message: string;
}

export type RowValidationResult =
  | { valid: true; row: ValidProductRow; errors: [] }
  | { valid: false; row: null; errors: FieldError[] };

// Yalnızca "12.4", "-1", ".5" biçimi. "12,4", "1e3", "1 000" reddedilir.
const NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

export function validateProductRow(raw: RawProductRow): RowValidationResult {
  const errors: FieldError[] = [];

  const gtin = raw.gtin?.trim() ?? "";
  validateGtin(gtin, errors);

  const modelName = required(raw.modelName, Columns.modelName, "Model adı", errors);
  const batchNo = required(raw.batchNo, Columns.batchNo, "Batch numarası", errors);
  const place = required(raw.productionPlace, Columns.productionPlace, "Üretim yeri", errors);

  const cotton = parsePercent(raw.cottonPercent, Columns.cotton, "Pamuk oranı", errors);
  const elastane = parsePercent(raw.elastanePercent, Columns.elastane, "Elastan oranı", errors);
  if (cotton && elastane && !cotton.plus(elastane).eq(100)) {
    errors.push({
      field: `${Columns.cotton}+${Columns.elastane}`,
      message: `Pamuk ve elastan oranlarının toplamı %100 olmalıdır (toplam: %${format(cotton.plus(elastane))}).`,
    });
  }

  const carbon = parseCarbon(raw.carbonKgCo2e, errors);

  if (errors.length > 0) {
    return { valid: false, row: null, errors };
  }
  return {
    valid: true,
    row: {
      gtin,
      modelName,
      batchNo,
      cottonPercent: cotton!,
      elastanePercent: elastane!,
      productionPlace: place,
      carbonKgCo2e: carbon!,
    },
    errors: [],
  };
}

function validateGtin(gtin: string, errors: FieldError[]) {
  if (gtin.length === 0) {
    errors.push({ field: Columns.gtin, message: "GTIN boş olamaz." });
  } else if (!isFourteenDigits(gtin)) {
    errors.push({ field: Columns.gtin, message: `GTIN 14 haneli sayısal bir metin olmalıdır (gelen: '${gtin}').` });
  } else {
    const expected = computeCheckDigit(gtin);
    const actual = Number(gtin[gtin.length - 1]);
    if (actual !== expected) {
      errors.push({
        field: Columns.gtin,
        message: `GTIN kontrol basamağı geçersiz (gelen: ${actual}, beklenen: ${expected}).`,
      });
    }
  }
}

function required(value: string | undefined, column: string, label: string, errors: FieldError[]): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed.length === 0) {
    errors.push({ field: column, message: `${label} boş olamaz.` });
  }
  return trimmed;
}

function parsePercent(value: string | undefined, column: string, label: string, errors: FieldError[]) {
  const number = parseNumber(value, column, label, errors);
  if (number && (number.lt(0) || number.gt(100))) {
    errors.push({ field: column, message: `${label} 0 ile 100 arasında olmalıdır (gelen: ${format(number)}).` });
    return null;
  }
  return number;
}

function parseCarbon(value: string | undefined, errors: FieldError[]) {
  const number = parseNumber(value, Columns.carbon, "Karbon değeri", errors);
  if (number?.isNegative() && !number.isZero()) {
    errors.push({ field: Columns.carbon, message: `Karbon değeri negatif olamaz (gelen: ${format(number)}).` });
    return null;
  }
  return number;
}

function parseNumber(value: string | undefined, column: string, label: string, errors: FieldError[]): Decimal | null {
  const trimmed = value?.trim() ?? "";
  if (NUMBER_PATTERN.test(trimmed)) {
    return new Decimal(trimmed);
  }
  errors.push({
    field: column,
    message: trimmed.length === 0 ? `${label} boş olamaz.` : `${label} sayısal olmalıdır (gelen: '${trimmed}').`,
  });
  return null;
}

/** Ondalığı bilimsel gösterim olmadan, sondaki sıfırlar atılmış yazar: 98.0 → "98". */
export const format = (value: Decimal): string => value.toFixed();
