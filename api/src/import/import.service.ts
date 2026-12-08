import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "decimal.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { Columns, format, validateProductRow, type FieldError, type ValidProductRow } from "../validation/product-row.js";
import { readCsv } from "./csv-reader.js";

export type SavedRowStatus = "Created" | "Updated" | "Unchanged";

export interface SavedRow {
  row: number;
  gtin: string;
  modelName: string;
  batchNo: string;
  status: SavedRowStatus;
}

export interface RejectedRow {
  row: number;
  gtin: string | null;
  errors: FieldError[];
}

export interface ImportResult {
  totalRows: number;
  saved: SavedRow[];
  rejected: RejectedRow[];
}

/** Önceki sürümün değişmez kopyası (ProductVersion.snapshotJson). */
export interface ProductSnapshot {
  modelName: string;
  cottonPercent: string;
  elastanePercent: string;
  batches: { batchNo: string; productionPlace: string; carbonKgCo2e: string }[];
}

type ModelWithBatches = Prisma.ProductModelGetPayload<{ include: { batches: true } }>;

@Injectable()
export class ImportService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async import(content: Buffer | string): Promise<ImportResult> {
    const rows = readCsv(content);
    const saved: SavedRow[] = [];
    const rejected: RejectedRow[] = [];

    // Dosya içi çelişkiler: aynı GTIN için farklı model bilgisi veya tekrar eden batch.
    const modelsInFile = new Map<string, ValidProductRow>();
    const batchesInFile = new Set<string>();

    for (const row of rows) {
      if (row.structureError) {
        rejected.push({ row: row.rowNumber, gtin: null, errors: [row.structureError] });
        continue;
      }

      const validation = validateProductRow(row.raw);
      const errors = validation.valid ? findConflicts(validation.row, modelsInFile, batchesInFile) : validation.errors;
      if (!validation.valid || errors.length > 0) {
        rejected.push({ row: row.rowNumber, gtin: row.raw.gtin?.trim() || null, errors });
        continue;
      }

      const valid = validation.row;
      if (!modelsInFile.has(valid.gtin)) modelsInFile.set(valid.gtin, valid);
      batchesInFile.add(batchKey(valid));

      try {
        // Her satır kendi işlemiyle yazılır: bir satırın hatası diğerlerini geri almaz.
        const status = await this.save(valid);
        saved.push({ row: row.rowNumber, gtin: valid.gtin, modelName: valid.modelName, batchNo: valid.batchNo, status });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
        rejected.push({
          row: row.rowNumber,
          gtin: valid.gtin,
          errors: [{ field: "satir", message: "Satır veritabanına kaydedilemedi." }],
        });
      }
    }

    return { totalRows: rows.length, saved, rejected };
  }

  private async save(row: ValidProductRow): Promise<SavedRowStatus> {
    const model = await this.db.productModel.findUnique({
      where: { gtin: row.gtin },
      include: { batches: { orderBy: { id: "asc" } } },
    });

    if (!model) {
      await this.db.productModel.create({
        data: {
          gtin: row.gtin,
          name: row.modelName,
          cottonPercent: format(row.cottonPercent),
          elastanePercent: format(row.elastanePercent),
          updatedAt: new Date(),
          batches: { create: [toBatch(row)] },
        },
      });
      return "Created";
    }

    const batch = model.batches.find((b) => b.batchNo === row.batchNo);
    if (!hasChanges(model, batch, row)) {
      return "Unchanged";
    }

    // Önceki hal, alanlar değişmeden önce kopyalanır; kopya ve güncelleme tek işlemde yazılır.
    const now = new Date();
    await this.db.$transaction([
      this.db.productVersion.create({
        data: {
          productModelId: model.id,
          versionNumber: model.version,
          updatedAt: now,
          snapshotJson: JSON.stringify(toSnapshot(model)),
        },
      }),
      this.db.productModel.update({
        where: { id: model.id },
        data: {
          version: { increment: 1 },
          updatedAt: now,
          name: row.modelName,
          cottonPercent: format(row.cottonPercent),
          elastanePercent: format(row.elastanePercent),
          batches: batch
            ? {
                update: {
                  where: { id: batch.id },
                  data: { productionPlace: row.productionPlace, carbonKgCo2e: format(row.carbonKgCo2e) },
                },
              }
            : { create: [toBatch(row)] },
        },
      }),
    ]);
    return "Updated";
  }
}

const batchKey = (row: ValidProductRow) => `${row.gtin}\u0000${row.batchNo}`;

function findConflicts(
  row: ValidProductRow,
  modelsInFile: Map<string, ValidProductRow>,
  batchesInFile: Set<string>,
): FieldError[] {
  if (batchesInFile.has(batchKey(row))) {
    return [{ field: Columns.batchNo, message: `Aynı GTIN ve batch numarası dosyada birden fazla kez geçiyor (${row.batchNo}).` }];
  }
  const first = modelsInFile.get(row.gtin);
  if (
    first &&
    (first.modelName !== row.modelName ||
      !first.cottonPercent.eq(row.cottonPercent) ||
      !first.elastanePercent.eq(row.elastanePercent))
  ) {
    return [{ field: Columns.gtin, message: "Aynı GTIN dosyada farklı model adı veya elyaf oranlarıyla geçiyor." }];
  }
  return [];
}

function hasChanges(model: ModelWithBatches, batch: ModelWithBatches["batches"][number] | undefined, row: ValidProductRow) {
  return (
    !batch ||
    model.name !== row.modelName ||
    !new Decimal(model.cottonPercent).eq(row.cottonPercent) ||
    !new Decimal(model.elastanePercent).eq(row.elastanePercent) ||
    batch.productionPlace !== row.productionPlace ||
    !new Decimal(batch.carbonKgCo2e).eq(row.carbonKgCo2e)
  );
}

const toSnapshot = (model: ModelWithBatches): ProductSnapshot => ({
  modelName: model.name,
  cottonPercent: model.cottonPercent,
  elastanePercent: model.elastanePercent,
  batches: model.batches.map((b) => ({
    batchNo: b.batchNo,
    productionPlace: b.productionPlace,
    carbonKgCo2e: b.carbonKgCo2e,
  })),
});

const toBatch = (row: ValidProductRow) => ({
  batchNo: row.batchNo,
  productionPlace: row.productionPlace,
  carbonKgCo2e: format(row.carbonKgCo2e),
});
