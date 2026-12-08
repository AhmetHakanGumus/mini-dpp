import { parse } from "csv-parse/sync";
import { Columns, REQUIRED_COLUMNS, type FieldError, type RawProductRow } from "../validation/product-row.js";

/** Satır numarası, başlık satırı 1 sayılarak fiziksel CSV satırını gösterir. */
export type CsvRow =
  | { rowNumber: number; raw: RawProductRow; structureError: null }
  | { rowNumber: number; raw: null; structureError: FieldError };

/** Dosya hiç işlenemiyorsa (boş, eksik sütun) fırlatılır; API bunu 400 olarak döner. */
export class InvalidCsvFileError extends Error {}

export function readCsv(content: Buffer | string): CsvRow[] {
  const records = parse(content, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true, // sütun sayısı satır bazında kontrol edilir
    relax_quotes: true,
    info: true,
  }) as unknown as { record: string[]; info: { lines: number } }[];

  const [headerRecord, ...dataRecords] = records;
  if (!headerRecord) {
    throw new InvalidCsvFileError("CSV dosyası boş.");
  }

  const headers = headerRecord.record.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    throw new InvalidCsvFileError(`CSV dosyasında eksik sütunlar var: ${missing.join(", ")}.`);
  }

  const field = (record: string[], column: string) => record[headers.indexOf(column)];

  return dataRecords.map(({ record, info }): CsvRow => {
    const rowNumber = info.lines;
    if (record.length !== headers.length) {
      // Tırnaksız "12,4" gibi değerler sütunları kaydırır; yanlış sütunu okumak yerine satırı reddederiz.
      return {
        rowNumber,
        raw: null,
        structureError: {
          field: "satir",
          message: `Satırdaki sütun sayısı başlıkla uyuşmuyor (beklenen: ${headers.length}, gelen: ${record.length}).`,
        },
      };
    }
    return {
      rowNumber,
      structureError: null,
      raw: {
        gtin: field(record, Columns.gtin),
        modelName: field(record, Columns.modelName),
        batchNo: field(record, Columns.batchNo),
        cottonPercent: field(record, Columns.cotton),
        elastanePercent: field(record, Columns.elastane),
        productionPlace: field(record, Columns.productionPlace),
        carbonKgCo2e: field(record, Columns.carbon),
      },
    };
  });
}
