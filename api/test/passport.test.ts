import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { VALID_ROW, createToken, startApp, type TestApp } from "./helpers.js";

const GTIN = "08690000000012";
const CHANGED_CARBON_ROW = "08690000000012,Slim Denim 501,B2027-01,98,2,Denizli,10.1";
let app: TestApp;
beforeEach(async () => (app = await startApp()));
afterEach(() => app.close());

async function body(path: string) {
  const token = path.includes("rol=yetkili") ? await createToken("yetkili") : undefined;
  const response = await app.get(path, token);
  assert.equal(response.status, 200, path);
  return response.text();
}

const property = (product: any, id: string) => product.additionalProperty.find((p: any) => p.propertyID === id);

test("HTML sayfası temel ürün bilgisini gösterir", async () => {
  await app.importSample();
  const response = await app.get(`/dpp/${GTIN}`);
  const html = await response.text();
  assert.match(response.headers.get("content-type")!, /^text\/html/);
  for (const text of ["Slim Denim 501", GTIN, "%98", "%2", "B2027-01", "Denizli"]) assert.ok(html.includes(text), text);
});

test("JSON-LD aynı kayıttan schema.org Product üretir", async () => {
  await app.importSample();
  const response = await app.get(`/dpp/${GTIN}.jsonld`);
  const json = await response.text();
  const product = JSON.parse(json);
  assert.match(response.headers.get("content-type")!, /^application\/ld\+json/);
  assert.equal(product["@context"], "https://schema.org");
  assert.equal(product["@type"], "Product");
  assert.equal(product.name, "Slim Denim 501");
  assert.equal(product.gtin14, GTIN);
  assert.equal(property(product, "elyaf_pamuk_yuzde").value, 98);
  assert.match(json, /"value": 98,/);
  const batch = property(product, "batch_no");
  assert.equal(batch.value, "B2027-01");
  assert.deepEqual(batch.valueReference.map((p: any) => p.value), ["Denizli"]);
});

test("karbon varsayılan olarak iki çıktıda da gizlidir", async () => {
  await app.importSample();
  for (const query of ["", "?rol=tuketici", "?rol=YETKILI", "?rol="]) {
    for (const path of [`/dpp/${GTIN}${query}`, `/dpp/${GTIN}.jsonld${query}`]) {
      const text = await body(path);
      assert.ok(!text.includes("12.4") && !text.includes("12,4"), path);
      assert.ok(!/karbon/i.test(text), path);
    }
  }
});

test("yetkili rolde karbon iki çıktıda da görünür", async () => {
  await app.importSample();
  assert.ok((await body(`/dpp/${GTIN}?rol=yetkili`)).includes("<td>12.4</td>"));
  const product = JSON.parse(await body(`/dpp/${GTIN}.jsonld?rol=yetkili`));
  const carbon = property(product, "batch_no").valueReference.find((p: any) => p.propertyID === "karbon_kg_co2e");
  assert.equal(carbon.value, 12.4);
});

test("HTML'e gömülü JSON-LD uç noktayla birebir aynıdır", async () => {
  await app.importSample();
  for (const query of ["", "?rol=yetkili"]) {
    const html = await body(`/dpp/${GTIN}${query}`);
    const json = await body(`/dpp/${GTIN}.jsonld${query}`);
    const embedded = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
    assert.equal(embedded, json);
  }
});

test("CSV'deki HTML karakterleri kaçışlanır", async () => {
  const result = await app.importRows("08690000000012,<script>alert(1)</script>,B1,98,2,Denizli,1");
  assert.equal(result.rejected.length, 0);
  assert.ok(!(await body(`/dpp/${GTIN}`)).includes("<script>alert"));
});

test("Türkçe karakterler okunur kalır", async () => {
  await app.importRows("08690000000012,Şık Kot Üçlü,B1,98,2,Muğla,1");
  assert.ok((await body(`/dpp/${GTIN}`)).includes("Şık Kot Üçlü"));
  assert.ok((await body(`/dpp/${GTIN}.jsonld`)).includes("Şık Kot Üçlü"));
});

test("bilinmeyen ve reddedilen ürünler 404 döner", async () => {
  await app.importSample();
  for (const path of ["/dpp/08690000000099", "/dpp/08690000000099.jsonld", "/dpp/8690000000012", "/dpp/08690000000043"]) {
    assert.equal((await app.get(path)).status, 404, path);
  }
});

test("modelin tüm batch'leri iki çıktıda da görünür", async () => {
  await app.importRows(VALID_ROW, "08690000000012,Slim Denim 501,B2027-99,98,2,Bursa,9.5");
  const html = await body(`/dpp/${GTIN}`);
  const json = await body(`/dpp/${GTIN}.jsonld`);
  for (const value of ["B2027-01", "B2027-99", "Denizli", "Bursa"]) {
    assert.ok(html.includes(value) && json.includes(value), value);
  }
});

test("her geçerli ürünün PNG QR kodu vardır", async () => {
  await app.importSample();
  for (const gtin of ["08690000000012", "08690000000029", "08690000000050"]) {
    const response = await app.get(`/dpp/${gtin}/qr.png`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  assert.equal((await app.get("/dpp/08690000000099/qr.png")).status, 404);
});

test("ürün listesi yalnızca kaydedilenleri çıktı adresleriyle döner", async () => {
  await app.importSample();
  const products = await (await app.get("/api/products")).json();
  assert.deepEqual(products.map((p: any) => p.gtin), ["08690000000012", "08690000000029", "08690000000050"]);
  assert.deepEqual(products[0], {
    gtin: GTIN,
    modelName: "Slim Denim 501",
    batchCount: 1,
    passportUrl: `/dpp/${GTIN}`,
    jsonLdUrl: `/dpp/${GTIN}.jsonld`,
    qrUrl: `/dpp/${GTIN}/qr.png`,
  });
});

// --- Sürümleme ---

const versions = () => app.db.prepare("SELECT * FROM ProductVersion ORDER BY versionNumber").all() as any[];
const model = () => app.db.prepare("SELECT * FROM ProductModel WHERE gtin = ?").get(GTIN) as any;

test("yeni ürün sürüm 1'dir ve geçmişi yoktur", async () => {
  await app.importRows(VALID_ROW);
  assert.equal(model().version, 1);
  assert.equal(versions().length, 0);
});

test("güncelleme önceki değerleri sürüm numarası ve tarihle saklar", async () => {
  await app.importRows(VALID_ROW);
  const before = Date.now();
  const result = await app.importRows(CHANGED_CARBON_ROW);
  assert.equal(result.saved[0].status, "Updated");
  assert.equal(model().version, 2);
  const [previous] = versions();
  assert.equal(previous.versionNumber, 1);
  // SQLite tarihi metin ya da sayı olarak tutabilir; Date her ikisini de çözer.
  const updatedAt = new Date(previous.updatedAt).getTime();
  assert.ok(updatedAt >= before - 1000 && updatedAt <= Date.now() + 1000, String(previous.updatedAt));
  assert.equal(JSON.parse(previous.snapshotJson).batches[0].carbonKgCo2e, "12.4");
});

test("her değişiklik bir sürüm ekler, aynı içerik eklemez", async () => {
  await app.importRows(VALID_ROW);
  await app.importRows(CHANGED_CARBON_ROW);
  await app.importRows(CHANGED_CARBON_ROW);
  await app.importRows("08690000000012,Slim Denim 501 V2,B2027-01,98,2,Denizli,10.1");
  assert.equal(model().version, 3);
  assert.deepEqual(versions().map((v) => v.versionNumber), [1, 2]);
});

test("yeni batch de yeni sürümdür", async () => {
  await app.importRows(VALID_ROW);
  await app.importRows("08690000000012,Slim Denim 501,B2027-99,98,2,Bursa,9.5");
  assert.equal(model().version, 2);
  assert.deepEqual(JSON.parse(versions()[0].snapshotJson).batches.map((b: any) => b.batchNo), ["B2027-01"]);
});

test("eski karbon değeri yalnızca yetkiliye görünür", async () => {
  await app.importRows(VALID_ROW);
  await app.importRows(CHANGED_CARBON_ROW);
  for (const path of [`/dpp/${GTIN}`, `/dpp/${GTIN}.jsonld`]) {
    const publicBody = await body(path);
    const authorizedBody = await body(`${path}?rol=yetkili`);
    assert.ok(!publicBody.includes("12.4") && !publicBody.includes("10.1"), path);
    assert.ok(authorizedBody.includes("12.4") && authorizedBody.includes("10.1"), path);
  }
});

test("çıktılar sürümü ve önceki model adını gösterir", async () => {
  await app.importRows(VALID_ROW);
  await app.importRows("08690000000012,Yeni Ad,B2027-01,98,2,Denizli,12.4");
  const today = new Date().toISOString().slice(0, 10);
  for (const path of [`/dpp/${GTIN}`, `/dpp/${GTIN}.jsonld`]) {
    const text = await body(path);
    assert.ok(text.includes("Yeni Ad") && text.includes("Slim Denim 501") && text.includes(today), path);
  }
});
