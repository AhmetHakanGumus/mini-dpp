import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DppApi } from "./dppApi.js";
import type { Role } from "./auth.js";

// Araç sonucunu MCP'nin beklediği biçime çevirir: yapay zekâ metni okur.
function text(value: unknown) {
  const body = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: "text" as const, text: body }] };
}

function error(message: string) {
  return { ...text(message), isError: true };
}

const YETKI_GEREKLI = "Bu işlem için 'yetkili' rolüyle alınmış bir JWT gerekli.";

/**
 * Mini DPP araçlarını tanımlayan MCP sunucusunu oluşturur.
 * Taşıma katmanından (stdio veya HTTP) bağımsızdır; index.ts hangisinin kullanılacağına karar verir.
 * role: JWT'den gelen rol. "tuketici" karbon verisini göremez ve CSV yükleyemez.
 */
export function createDppServer(api: DppApi, role: Role): McpServer {
  const authorized = role === "yetkili";
  const server = new McpServer({ name: "mini-dpp", version: "1.0.0" });

  server.registerTool(
    "list_products",
    {
      title: "Ürünleri listele",
      description:
        "Mini DPP'de kayıtlı tüm ürünleri (GTIN, model adı, parti sayısı) ve pasaport, JSON-LD, QR adreslerini döner.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const products = await api.listProducts();
      return text(
        products.map((p) => ({
          ...p,
          passportUrl: api.publicUrl(p.passportUrl),
          jsonLdUrl: api.publicUrl(p.jsonLdUrl),
          qrUrl: api.publicUrl(p.qrUrl),
        })),
      );
    },
  );

  server.registerTool(
    "get_passport",
    {
      title: "Ürün pasaportunu getir",
      description:
        "GTIN'i verilen ürünün dijital ürün pasaportunu schema.org JSON-LD olarak döner: malzeme, partiler, üretim yeri, sürüm geçmişi. Karbon ayak izi yalnızca 'yetkili' rolündeki kullanıcıya gösterilir.",
      inputSchema: {
        gtin: z.string().regex(/^\d{14}$/, "GTIN 14 haneli olmalı").describe("14 haneli GTIN, örn. 08690000000012"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ gtin }) => {
      const passport = await api.getPassport(gtin, authorized);
      return passport ? text(passport) : error(`${gtin} GTIN'li ürün bulunamadı.`);
    },
  );

  server.registerTool(
    "carbon_ranking",
    {
      title: "Karbon ayak izi sıralaması",
      description:
        "Tüm ürün partilerini karbon ayak izine (kg CO2e) göre sıralar. 'En çok karbon salan ürün hangisi?' gibi sorular için kullanılır.",
      inputSchema: {
        order: z.enum(["desc", "asc"]).default("desc").describe("desc: en yüksekten, asc: en düşükten"),
        limit: z.number().int().min(1).max(100).default(10),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ order, limit }) => {
      if (!authorized) return error(YETKI_GEREKLI);
      const batches = await api.allBatchCarbon();
      batches.sort((a, b) => (order === "desc" ? b.carbonKgCo2e - a.carbonKgCo2e : a.carbonKgCo2e - b.carbonKgCo2e));
      return text(batches.slice(0, limit));
    },
  );

  server.registerTool(
    "import_csv",
    {
      title: "CSV ile ürün içe aktar",
      description:
        "CSV metnini doğrulayıp geçerli satırları veritabanına KAYDEDER; hatalı satırları alan alan nedenleriyle döner. Başlık: gtin,model_adi,batch_no,elyaf_pamuk_yuzde,elyaf_elastan_yuzde,uretim_yeri,karbon_kg_co2e",
      inputSchema: {
        csv: z.string().min(1).describe("Başlık satırı dahil CSV içeriği"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ csv }) => {
      if (!authorized) return error(YETKI_GEREKLI);
      try {
        return text(await api.importCsv(csv));
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e));
      }
    },
  );

  return server;
}
