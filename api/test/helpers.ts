// Her test kendi geçici SQLite dosyasıyla, rastgele portta gerçek bir uygulama açar.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import Database from "better-sqlite3";
import { SignJWT } from "jose";

export const JWT_SECRET = "test-secret-en-az-otuz-iki-karakter-uzunlugunda";
export const HEADER = "gtin,model_adi,batch_no,elyaf_pamuk_yuzde,elyaf_elastan_yuzde,uretim_yeri,karbon_kg_co2e";
export const VALID_ROW = "08690000000012,Slim Denim 501,B2027-01,98,2,Denizli,12.4";
export const SAMPLE_CSV = readFileSync(new URL("../../samples/urunler_duzeltilmis_test.csv", import.meta.url));

export async function createToken(role: string, secret = JWT_SECRET, expiresIn = "10m") {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("test-kullanici")
    .setIssuer("mini-dpp")
    .setAudience("mini-dpp-mcp")
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

export interface TestApp {
  get(path: string, token?: string): Promise<Response>;
  upload(csv: string | Buffer, token?: string | null): Promise<Response>;
  importRows(...rows: string[]): Promise<any>;
  importSample(): Promise<any>;
  db: Database.Database;
  close(): Promise<void>;
}

function migrate(file: string) {
  const db = new Database(file);
  const dir = new URL("../prisma/migrations/", import.meta.url);
  for (const name of readdirSync(dir).filter((n) => !n.endsWith(".toml")).sort()) {
    db.exec(readFileSync(new URL(`${name}/migration.sql`, dir), "utf8"));
  }
  return db;
}

export async function startApp(): Promise<TestApp> {
  const dir = mkdtempSync(join(tmpdir(), "mini-dpp-"));
  const file = join(dir, "test.db");
  const db = migrate(file);

  process.env.DATABASE_URL = `file:${file}`;
  process.env.JWT_SECRET = JWT_SECRET;
  delete process.env.PUBLIC_BASE_URL;

  const { createApp } = await import("../src/app.js");
  const app = await createApp();
  await app.listen(0, "127.0.0.1");
  const { port } = app.getHttpServer().address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  const authorized = await createToken("yetkili");

  const auth = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

  const upload = (csv: string | Buffer, token: string | null | undefined = authorized) => {
    const body = new FormData();
    body.append("file", new Blob([csv], { type: "text/csv" }), "urunler.csv");
    return fetch(`${base}/api/import`, { method: "POST", body, headers: auth(token) });
  };

  return {
    db,
    get: (path, token) => fetch(base + path, { headers: auth(token) }),
    upload,
    async importRows(...rows) {
      const response = await upload([HEADER, ...rows].join("\n"));
      if (response.status !== 200) throw new Error(`import ${response.status}: ${await response.text()}`);
      return response.json();
    },
    async importSample() {
      const response = await upload(SAMPLE_CSV);
      return response.json();
    },
    async close() {
      await app.close();
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
