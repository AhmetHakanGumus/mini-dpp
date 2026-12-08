import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { VALID_ROW, createToken, startApp, type TestApp } from "./helpers.js";

const VIEW = "/dpp/08690000000012?rol=yetkili";
let app: TestApp;
beforeEach(async () => {
  app = await startApp();
  await app.importRows(VALID_ROW);
});
afterEach(() => app.close());

test("token olmadan CSV yükleme 401", async () => {
  const response = await app.upload(VALID_ROW, null);
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate")!, /^Bearer/);
});

test("tüketici token'ıyla CSV yükleme 403", async () => {
  assert.equal((await app.upload(VALID_ROW, await createToken("tuketici"))).status, 403);
});

test("token olmadan yetkili görünüm 401", async () => {
  assert.equal((await app.get(VIEW)).status, 401);
  assert.equal((await app.get("/dpp/08690000000012.jsonld?rol=yetkili")).status, 401);
});

test("tüketici token'ıyla yetkili görünüm 403", async () => {
  assert.equal((await app.get(VIEW, await createToken("tuketici"))).status, 403);
});

test("başka anahtarla imzalanmış token reddedilir", async () => {
  const token = await createToken("yetkili", "baska-bir-gizli-anahtar-en-az-otuz-iki-karakter");
  assert.equal((await app.get(VIEW, token)).status, 401);
});

test("süresi dolmuş token reddedilir", async () => {
  const token = await createToken("yetkili", undefined, "-5m");
  assert.equal((await app.get(VIEW, token)).status, 401);
});

test("herkese açık pasaport ve ürün listesi token istemez", async () => {
  assert.equal((await app.get("/dpp/08690000000012")).status, 200);
  assert.equal((await app.get("/dpp/08690000000012.jsonld")).status, 200);
  assert.equal((await app.get("/api/products")).status, 200);
});

test("/health 200, kök adres 404", async () => {
  assert.deepEqual(await (await app.get("/health")).json(), { status: "ok" });
  assert.equal((await app.get("/")).status, 404);
});
