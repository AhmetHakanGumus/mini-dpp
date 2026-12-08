import { Inject, Injectable } from "@nestjs/common";
import { AUTHORIZED_ROLE } from "../auth/jwt.js";
import type { ProductSnapshot } from "../import/import.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

/**
 * HTML ve JSON-LD çıktılarının ortak kaynağı. Karbon değeri yetkisiz görünümde bu modele hiç
 * girmez; böylece iki çıktı rol ayrımı konusunda birbirinden farklılaşamaz.
 */
export interface Passport {
  gtin: string;
  modelName: string;
  cottonPercent: number;
  elastanePercent: number;
  batches: PassportBatch[];
  version: number;
  updatedAt: Date;
  previousVersions: PassportVersion[];
  showsCarbon: boolean;
}

export interface PassportBatch {
  batchNo: string;
  productionPlace: string;
  carbonKgCo2e: number | null;
}

export interface PassportVersion {
  versionNumber: number;
  updatedAt: Date;
  modelName: string;
  cottonPercent: number;
  elastanePercent: number;
  batches: PassportBatch[];
}

@Injectable()
export class PassportService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  /** Rolün JWT ile doğrulanması DppController'da yapılır; buraya yalnızca doğrulanmış rol gelir. */
  async get(gtin: string, role: string | null): Promise<Passport | null> {
    const model = await this.db.productModel.findUnique({
      where: { gtin },
      include: {
        batches: { orderBy: { id: "asc" } },
        previousVersions: { orderBy: { versionNumber: "desc" } },
      },
    });
    if (!model) return null;

    const showsCarbon = role === AUTHORIZED_ROLE;
    const toBatch = (b: { batchNo: string; productionPlace: string; carbonKgCo2e: string }): PassportBatch => ({
      batchNo: b.batchNo,
      productionPlace: b.productionPlace,
      carbonKgCo2e: showsCarbon ? Number(b.carbonKgCo2e) : null,
    });

    return {
      gtin: model.gtin,
      modelName: model.name,
      cottonPercent: Number(model.cottonPercent),
      elastanePercent: Number(model.elastanePercent),
      batches: model.batches.map(toBatch),
      version: model.version,
      updatedAt: model.updatedAt,
      previousVersions: model.previousVersions.map((v) => {
        const snapshot = JSON.parse(v.snapshotJson) as ProductSnapshot;
        return {
          versionNumber: v.versionNumber,
          updatedAt: v.updatedAt,
          modelName: snapshot.modelName,
          cottonPercent: Number(snapshot.cottonPercent),
          elastanePercent: Number(snapshot.elastanePercent),
          batches: snapshot.batches.map(toBatch),
        };
      }),
      showsCarbon,
    };
  }
}
