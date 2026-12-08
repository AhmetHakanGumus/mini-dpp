import { getProducts } from "@/lib/server-api";
import type { ProductSummary } from "@/lib/api";
import { Dashboard } from "./dashboard";

// Her istekte güncel ürün listesi: sayfa sunucuda (SSR) render edilir,
// ürünler HTML'in içinde gelir; giriş ve karbon gibi etkileşimler tarayıcıda çalışır.
export const dynamic = "force-dynamic";

export default async function Home() {
  let products: ProductSummary[] = [];
  let error: string | null = null;
  try {
    products = await getProducts();
  } catch (e) {
    error = (e as Error).message;
  }
  return <Dashboard initialProducts={products} initialError={error} />;
}
