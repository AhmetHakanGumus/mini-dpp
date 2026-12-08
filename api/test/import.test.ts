import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { HEADER, VALID_ROW, startApp, type TestApp } from "./helpers.js";

let app: TestApp;
beforeEach(async () => (app = await startApp()));
afterEach(() => app.close());

const count = (table: string) => (app.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

test("örnek dosyada 3 satır kaydedilir, 4. ve 5. satır reddedilir", async () => {
  const result = await app.importSample();
  assert.equal(result.totalRows, 5);
  assert.deepEqual(result.saved.map((r: any) => r.row), [2, 3, 6]);
  assert.deepEqual(result.rejected.map((r: any) => r.row), [4, 5]);
  assert.match(result.rejected[0].errors[0].message, /GTIN boş/);
  assert.match(result.rejected[1].errors[0].message, /%100/);
});

test("GTIN baştaki sıfırla, batch ayrı tabloda saklanır", async () => {
  await app.importSample();
  const model = app.db.prepare("SELECT * FROM ProductModel WHERE gtin = ?").get("08690000000012") as any;
  assert.equal(model.name, "Slim Denim 501");
  const batches = app.db.prepare("SELECT * FROM Batch WHERE productModelId = ?").all(model.id) as any[];
  assert.equal(batches.length, 1);
  assert.equal(batches[0].batchNo, "B2027-01");
  assert.equal(batches[0].productionPlace, "Denizli");
  assert.equal(batches[0].carbonKgCo2e, "12.4");
});

test("hatalı satırdan sonraki satırlar yine kaydedilir", async () => {
  const result = await app.importRows("not-a-gtin,Hatalı,B1,98,2,Denizli,1", VALID_ROW);
  assert.deepEqual(result.rejected.map((r: any) => r.row), [2]);
  assert.deepEqual(result.saved.map((r: any) => r.row), [3]);
});

test("boş satırlar satır numaralarını kaydırmaz", async () => {
  const result = await app.importRows("", "", "bad,Hatalı,B1,98,2,Denizli,1");
  assert.deepEqual(result.rejected.map((r: any) => r.row), [4]);
});

test("yanlış sütun sayısı satır hatasıdır", async () => {
  const result = await app.importRows("08690000000012,Slim,B1,98,2,Denizli,12,4");
  assert.match(result.rejected[0].errors[0].message, /sütun sayısı/);
});

test("aynı batch dosyada iki kez geçerse ikincisi reddedilir", async () => {
  const result = await app.importRows(VALID_ROW, VALID_ROW);
  assert.deepEqual(result.saved.map((r: any) => r.row), [2]);
  assert.deepEqual(result.rejected.map((r: any) => r.row), [3]);
});

test("aynı GTIN farklı bileşimle gelirse reddedilir", async () => {
  const result = await app.importRows(VALID_ROW, "08690000000012,Slim Denim 501,B2027-99,97,3,Denizli,12.4");
  assert.match(result.rejected[0].errors[0].message, /elyaf/);
});

test("var olan GTIN'in yeni batch'i aynı modele eklenir", async () => {
  const result = await app.importRows(VALID_ROW, "08690000000012,Slim Denim 501,B2027-99,98,2,Bursa,9.5");
  assert.equal(result.rejected.length, 0);
  assert.equal(count("ProductModel"), 1);
  assert.equal(count("Batch"), 2);
});

test("aynı dosyayı tekrar yüklemek hiçbir şeyi değiştirmez", async () => {
  await app.importSample();
  const second = await app.importSample();
  assert.ok(second.saved.every((r: any) => r.status === "Unchanged"));
  assert.equal(count("Batch"), 3);
});

test("BOM ve CRLF içeren dosya okunur", async () => {
  const response = await app.upload("\uFEFF" + HEADER + "\r\n" + VALID_ROW + "\r\n");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /"saved":\[\{"row":2/);
});

test("kullanılamayan dosyalar 400 döner", async () => {
  for (const csv of [
    "",
    "gtin,model_adi\n08690000000012,Slim",
    "gtin;model_adi;batch_no;elyaf_pamuk_yuzde;elyaf_elastan_yuzde;uretim_yeri;karbon_kg_co2e\n",
  ]) {
    const response = await app.upload(csv);
    assert.equal(response.status, 400, csv);
    assert.ok((await response.json()).detail);
  }
});
