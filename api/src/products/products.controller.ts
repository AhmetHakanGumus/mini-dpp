import { Controller, Get, Inject } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export interface ProductSummary {
  gtin: string;
  modelName: string;
  batchCount: number;
  passportUrl: string;
  jsonLdUrl: string;
  qrUrl: string;
}

@Controller("api/products")
export class ProductsController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  /** Kayıtlı ürünleri ve çıktı adreslerini listeler. Karbon değeri içermez. */
  @Get()
  async list(): Promise<ProductSummary[]> {
    const models = await this.db.productModel.findMany({
      orderBy: { gtin: "asc" },
      select: { gtin: true, name: true, _count: { select: { batches: true } } },
    });
    return models.map((p) => ({
      gtin: p.gtin,
      modelName: p.name,
      batchCount: p._count.batches,
      passportUrl: `/dpp/${p.gtin}`,
      jsonLdUrl: `/dpp/${p.gtin}.jsonld`,
      qrUrl: `/dpp/${p.gtin}/qr.png`,
    }));
  }
}
