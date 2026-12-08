import "server-only";
import type { ProductSummary } from "./api";

// Sunucu tarafında (Server Component) veri API'sine doğrudan, iç ağ adresiyle gidilir.
// Docker'da bu adres http://api:8080'dir; tarayıcı bu adresi hiç görmez.
const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:5031";

export async function getProducts(): Promise<ProductSummary[]> {
  const response = await fetch(`${apiUrl}/api/products`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Ürün listesi alınamadı (HTTP ${response.status}).`);
  return response.json();
}
