// Mini DPP veri API'si (api/, NestJS) için küçük bir istemci.
// MCP sunucusu veriyi kendisi tutmaz; her araç çağrısında bu fonksiyonlarla API'ye gider.

export interface ProductSummary {
  gtin: string;
  modelName: string;
  batchCount: number;
  passportUrl: string;
  jsonLdUrl: string;
  qrUrl: string;
}

export interface ImportResult {
  totalRows: number;
  saved: { row: number; gtin: string; modelName: string; batchNo: string; status: string }[];
  rejected: { row: number; gtin: string | null; errors: { field: string; message: string }[] }[];
}

// JSON-LD içindeki schema.org PropertyValue nesnesi (PassportJsonLd.cs ile aynı yapı).
interface PropertyValue {
  propertyID: string;
  name: string;
  value: unknown;
  unitText?: string;
  valueReference?: PropertyValue[];
}

export interface PassportJsonLd {
  "@id": string;
  name: string;
  gtin14: string;
  material: string;
  additionalProperty: PropertyValue[];
}

export interface BatchCarbon {
  gtin: string;
  modelName: string;
  batchNo: string;
  productionPlace: string;
  carbonKgCo2e: number;
}

export class DppApi {
  /**
   * token verilirse her istekte "Authorization: Bearer" olarak veri API'sine iletilir.
   * Fonksiyon da verilebilir; o zaman her istekte yeni token alınır (süresi dolmasın diye).
   */
  constructor(
    private readonly baseUrl: string,
    private readonly token?: string | (() => Promise<string>),
    /** Kullanıcıya gösterilen linkler için dışarıdan erişilen adres (Docker'da API'nin iç adresinden farklı). */
    private readonly publicBaseUrl: string = baseUrl,
  ) {}

  /** Aynı adrese, verilen token'la giden yeni bir istemci. */
  withToken(token: string | (() => Promise<string>)): DppApi {
    return new DppApi(this.baseUrl, token, this.publicBaseUrl);
  }

  private async headers(): Promise<Record<string, string>> {
    if (!this.token) return {};
    const token = typeof this.token === "string" ? this.token : await this.token();
    return { Authorization: `Bearer ${token}` };
  }

  /** API'ye istek atılan tam adres. */
  url(path: string): string {
    return new URL(path, this.baseUrl).toString();
  }

  /** Araç çıktısındaki linkler: kullanıcının tarayıcıda açabileceği adres. */
  publicUrl(path: string): string {
    return new URL(path, this.publicBaseUrl).toString();
  }

  async listProducts(): Promise<ProductSummary[]> {
    return this.getJson<ProductSummary[]>("/api/products");
  }

  /** Pasaport bulunamazsa null döner. Karbon değeri yalnızca yetkili rolde gelir. */
  async getPassport(gtin: string, authorized: boolean): Promise<PassportJsonLd | null> {
    const query = authorized ? "?rol=yetkili" : "";
    const response = await fetch(this.url(`/dpp/${encodeURIComponent(gtin)}.jsonld${query}`), { headers: await this.headers() });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Pasaport alınamadı (HTTP ${response.status}).`);
    return (await response.json()) as PassportJsonLd;
  }

  /** CSV metnini API'nin /api/import ucuna dosya gibi yükler. Geçerli satırlar kaydedilir. */
  async importCsv(csv: string): Promise<ImportResult> {
    const body = new FormData();
    body.append("file", new Blob([csv], { type: "text/csv" }), "mcp-import.csv");

    const response = await fetch(this.url("/api/import"), { method: "POST", body, headers: await this.headers() });
    if (!response.ok) {
      const problem = (await response.json().catch(() => null)) as { detail?: string } | null;
      throw new Error(problem?.detail ?? `İçe aktarma başarısız (HTTP ${response.status}).`);
    }
    return (await response.json()) as ImportResult;
  }

  /** Tüm ürünlerin tüm partilerini karbon değeriyle birlikte toplar. */
  async allBatchCarbon(): Promise<BatchCarbon[]> {
    const products = await this.listProducts();
    const passports = await Promise.all(products.map((p) => this.getPassport(p.gtin, true)));

    const batches: BatchCarbon[] = [];
    for (const passport of passports) {
      if (!passport) continue;
      for (const property of passport.additionalProperty) {
        if (property.propertyID !== "batch_no") continue;
        const details = property.valueReference ?? [];
        const place = details.find((d) => d.propertyID === "uretim_yeri")?.value;
        const carbon = details.find((d) => d.propertyID === "karbon_kg_co2e")?.value;
        if (typeof carbon !== "number") continue;
        batches.push({
          gtin: passport.gtin14,
          modelName: passport.name,
          batchNo: String(property.value),
          productionPlace: String(place ?? ""),
          carbonKgCo2e: carbon,
        });
      }
    }
    return batches;
  }

  private async getJson<T>(path: string): Promise<T> {
    const response = await fetch(this.url(path), { headers: await this.headers() });
    if (!response.ok) throw new Error(`${path} isteği başarısız (HTTP ${response.status}).`);
    return (await response.json()) as T;
  }
}
