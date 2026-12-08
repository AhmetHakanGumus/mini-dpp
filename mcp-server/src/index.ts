import "reflect-metadata"; // NestJS'in bağımlılık enjeksiyonu için gerekli
import { NestFactory } from "@nestjs/core";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createToken, loadAuthConfig } from "./auth.js";
import { AppModule } from "./app.module.js";
import { allowedHosts } from "./common/allowed-hosts.middleware.js";
import { APP_CONFIG, type AppConfig } from "./config.js";
import { DppApi } from "./dppApi.js";
import { createDppServer } from "./server.js";

// İki çalışma biçimi:
//  - --http: NestJS uygulaması. /auth/login token verir, /mcp her istekte JWT ister.
//  - stdio (varsayılan): Claude Desktop sunucuyu kendi bilgisayarında alt süreç olarak başlatır.
//    Ağa açık olmadığı için JWT istenmez; rol DPP_ROLE ile verilir (varsayılan: yetkili).
//    Veri API'sinin yetkili uçları için JWT_SECRET verilmelidir.
if (process.argv.includes("--http")) {
  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  const config = app.get<AppConfig>(APP_CONFIG);
  if (config.allowedHosts) app.use(allowedHosts(config.allowedHosts));
  app.enableShutdownHooks(); // docker stop gelince düzgün kapan
  await app.listen(config.port, config.host);
  console.log(`Mini DPP auth/MCP servisi (NestJS) http://${config.host}:${config.port} (API: ${config.apiUrl})`);
} else {
  const apiUrl = process.env.DPP_API_URL ?? "http://localhost:5031";
  const api = new DppApi(apiUrl, undefined, process.env.PUBLIC_BASE_URL ?? apiUrl);
  const role = process.env.DPP_ROLE === "tuketici" ? "tuketici" : "yetkili";
  // stdio modunda giriş ekranı yok; JWT_SECRET verilmişse her istekte kendi rolü için token imzalanır.
  const auth = process.env.JWT_SECRET ? loadAuthConfig() : null;
  const stdioApi = auth ? api.withToken(() => createToken(auth, { username: "stdio", role })) : api;
  const server = createDppServer(stdioApi, role);
  await server.connect(new StdioServerTransport());
  // stdout MCP mesajlarına ayrılmıştır; günlükler stderr'e yazılır.
  console.error(`Mini DPP MCP sunucusu stdio üzerinde çalışıyor (rol: ${role}).`);
}
