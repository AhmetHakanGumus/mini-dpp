// NestJS uygulamasını gerçek HTTP ile ayağa kaldırıp giriş ve guard davranışını dener.
// veri API'sine ihtiyaç duymayan uçları test eder. Çalıştırma: npm test
import "reflect-metadata";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { hashPassword, verifyToken, loadAuthConfig } from "../src/auth.js";

const PASSWORD = "test-sifre-123";
const { salt, hash } = hashPassword(PASSWORD);
process.env.JWT_SECRET = "test-only-secret-0123456789abcdef0123456789";
process.env.AUTH_USERS = `ayse:yetkili:${salt}:${hash}`;
process.env.ALLOWED_HOSTS = "127.0.0.1,localhost";

const { AppModule } = await import("../src/app.module.js");
const { allowedHosts } = await import("../src/common/allowed-hosts.middleware.js");

let app: INestApplication;
let base: string;

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  app.use(allowedHosts(["127.0.0.1", "localhost"]));
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
});
after(() => app.close());

const login = (body: unknown) =>
  fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /auth/login", () => {
  it("doğru bilgilerle imzalı token döner", async () => {
    const res = await login({ username: "ayse", password: PASSWORD });
    assert.equal(res.status, 200);
    const data = (await res.json()) as { access_token: string; role: string; expires_in: number };
    assert.equal(data.role, "yetkili");
    assert.equal(data.expires_in, 3600);
    const user = await verifyToken(loadAuthConfig(), data.access_token);
    assert.deepEqual(user, { username: "ayse", role: "yetkili" });
  });

  it("yanlış şifrede 401", async () => {
    assert.equal((await login({ username: "ayse", password: "yanlis" })).status, 401);
  });

  it("olmayan kullanıcıda 401", async () => {
    assert.equal((await login({ username: "yok", password: PASSWORD })).status, 401);
  });

  it("bozuk gövdede de 401 (hangi alanın eksik olduğu söylenmez)", async () => {
    assert.equal((await login({ username: 5 })).status, 401);
  });
});

describe("POST /mcp", () => {
  it("token yoksa 401 ve WWW-Authenticate başlığı", async () => {
    const res = await fetch(`${base}/mcp`, { method: "POST" });
    assert.equal(res.status, 401);
    assert.match(res.headers.get("www-authenticate") ?? "", /^Bearer/);
  });

  it("sahte token'da 401", async () => {
    const res = await fetch(`${base}/mcp`, { method: "POST", headers: { Authorization: "Bearer abc.def.ghi" } });
    assert.equal(res.status, 401);
  });

  it("GET /mcp desteklenmez: 405", async () => {
    assert.equal((await fetch(`${base}/mcp`)).status, 405);
  });

  it("geçerli token ile MCP el sıkışması (initialize) çalışır", async () => {
    const { access_token } = (await (await login({ username: "ayse", password: PASSWORD })).json()) as {
      access_token: string;
    };
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
      }),
    });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /mini-dpp/i);
  });
});

describe("Host kontrolü", () => {
  it("izin verilmeyen Host başlığına 403", async () => {
    // fetch Host başlığını değiştirmeye izin vermez; düz http isteği kullanılır.
    const status = await new Promise<number>((resolve, reject) => {
      const url = new URL(`${base}/auth/login`);
      request({ host: url.hostname, port: url.port, path: url.pathname, method: "POST", headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      })
        .on("error", reject)
        .end();
    });
    assert.equal(status, 403);
  });
});
