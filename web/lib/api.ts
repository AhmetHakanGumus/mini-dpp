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
  errors: { field: string; message: string }[];
}

export interface ImportResult {
  totalRows: number;
  saved: SavedRow[];
  rejected: RejectedRow[];
}

export interface ProductSummary {
  gtin: string;
  modelName: string;
  batchCount: number;
  passportUrl: string;
  jsonLdUrl: string;
  qrUrl: string;
}

export type Role = "tuketici" | "yetkili";

/** Giriş yapan kullanıcı. Token MCP sunucusunun /auth/login ucundan gelir. */
export interface Session {
  token: string;
  role: Role;
  username: string;
  expiresAt: number; // ms cinsinden zaman damgası
}

export interface BatchCarbon {
  batchNo: string;
  productionPlace: string;
  carbonKgCo2e: number;
}

/** Token geçersiz ya da süresi dolmuşsa fırlatılır; arayüz bunu görünce oturumu kapatır. */
export class UnauthorizedError extends Error {
  constructor(message = "Oturumun süresi doldu, tekrar giriş yap.") {
    super(message);
  }
}

const authHeader = (session: Session | null): HeadersInit =>
  session ? { Authorization: `Bearer ${session.token}` } : {};

export async function login(username: string, password: string): Promise<Session> {
  const response = await fetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (response.status === 401) {
    throw new Error("Kullanıcı adı veya şifre hatalı.");
  }
  if (!response.ok) {
    throw new Error("Giriş servisine ulaşılamadı.");
  }
  const data = (await response.json()) as { access_token: string; expires_in: number; role: Role };
  return {
    token: data.access_token,
    role: data.role,
    username,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

export async function fetchProducts(): Promise<ProductSummary[]> {
  const response = await fetch("/api/products");
  if (!response.ok) {
    throw new Error("Ürün listesi alınamadı.");
  }
  return response.json();
}

export async function importCsv(file: File, session: Session | null): Promise<ImportResult> {
  const body = new FormData();
  body.append("file", file);

  const response = await fetch("/api/import", { method: "POST", body, headers: authHeader(session) });
  if (response.status === 401) throw new UnauthorizedError();
  if (response.status === 403) throw new Error("CSV yüklemek için yetkili rolü gerekli.");
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.detail ?? "Dosya içe aktarılamadı.");
  }
  return response.json();
}

// JSON-LD içindeki schema.org PropertyValue (api/src/passports/passport-json-ld.ts ile aynı yapı).
interface PropertyValue {
  propertyID: string;
  value: unknown;
  valueReference?: PropertyValue[];
}

/** Yetkili görünümdeki JSON-LD'den batch'leri karbon değeriyle birlikte çıkarır. */
export async function fetchBatchCarbon(gtin: string, session: Session): Promise<BatchCarbon[]> {
  const response = await fetch(`/dpp/${encodeURIComponent(gtin)}.jsonld?rol=yetkili`, {
    headers: authHeader(session),
  });
  if (response.status === 401) throw new UnauthorizedError();
  if (response.status === 403) throw new Error("Karbon verisi yalnızca yetkili rolüne açık.");
  if (!response.ok) throw new Error("Pasaport alınamadı.");

  const passport = (await response.json()) as { additionalProperty: PropertyValue[] };
  const ref = (batch: PropertyValue, id: string) => batch.valueReference?.find((p) => p.propertyID === id)?.value;
  return passport.additionalProperty
    .filter((p) => p.propertyID === "batch_no")
    .map((batch) => ({
      batchNo: String(batch.value),
      productionPlace: String(ref(batch, "uretim_yeri") ?? "—"),
      carbonKgCo2e: Number(ref(batch, "karbon_kg_co2e")),
    }));
}
