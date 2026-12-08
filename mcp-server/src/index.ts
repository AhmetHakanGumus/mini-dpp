import express from "express";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { checkCredentials, createToken, loadAuthConfig, requireJwt, type AuthUser } from "./auth.js";
import { DppApi } from "./dppApi.js";
import { createDppServer } from "./server.js";

const apiUrl = process.env.DPP_API_URL ?? "http://localhost:5031";
const api = new DppApi(apiUrl, undefined, process.env.PUBLIC_BASE_URL ?? apiUrl);

// İki çalışma biçimi:
//  - stdio (varsayılan): Claude Desktop sunucuyu kendi bilgisayarında alt süreç olarak başlatır.
//    Ağa açık olmadığı için JWT istenmez; rol DPP_ROLE ile verilir (varsayılan: yetkili).
//    .NET API'nin yetkili uçları için JWT_SECRET verilmelidir.
//  - --http: Sunucu ağ üzerinden /mcp adresinde yayın yapar ve her istekte JWT ister.
if (process.argv.includes("--http")) {
  const auth = loadAuthConfig();
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? "127.0.0.1";
  const allowedHosts = process.env.ALLOWED_HOSTS?.split(",");
  const app = createMcpExpressApp({ host, allowedHosts });

  // Giriş: kullanıcı adı + şifre doğruysa JWT döner.
  app.post("/auth/login", express.json(), async (req, res) => {
    const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
    const user = username && password ? checkCredentials(auth, username, password) : null;
    if (!user) {
      res.status(401).json({ error: "Geçersiz kullanıcı adı veya şifre." });
      return;
    }
    res.json({
      access_token: await createToken(auth, user),
      token_type: "Bearer",
      expires_in: auth.expireMinutes * 60,
      role: user.role,
    });
  });

  // Durumsuz (stateless) mod: her istek için yeni sunucu + taşıma oluşturulur, oturum tutulmaz.
  // requireJwt token'ı doğrular; araçlar token'daki role göre davranır.
  app.post("/mcp", requireJwt(auth), async (req, res) => {
    const user = res.locals.user as AuthUser;
    // Kullanıcının token'ı .NET API'ye de gider; API de aynı anahtarla kendisi doğrular.
    const server = createDppServer(api.withToken(res.locals.token as string), user.role);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  // Durumsuz modda GET/DELETE desteklenmez.
  const notAllowed = (_req: express.Request, res: express.Response) => {
    res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
  };
  app.get("/mcp", notAllowed);
  app.delete("/mcp", notAllowed);

  app.listen(port, host, () => {
    console.log(`Mini DPP MCP sunucusu http://${host}:${port}/mcp adresinde (API: ${api.url("/")})`);
  });
} else {
  const role = process.env.DPP_ROLE === "tuketici" ? "tuketici" : "yetkili";
  // .NET API yetkili işlemler için JWT ister. stdio modunda giriş ekranı olmadığından
  // JWT_SECRET verilmişse sunucu her istekte kendi rolü için yeni bir token imzalar.
  const auth = process.env.JWT_SECRET ? loadAuthConfig() : null;
  const stdioApi = auth ? api.withToken(() => createToken(auth, { username: "stdio", role })) : api;
  const server = createDppServer(stdioApi, role);
  await server.connect(new StdioServerTransport());
  // stdout MCP mesajlarına ayrılmıştır; günlükler stderr'e yazılır.
  console.error(`Mini DPP MCP sunucusu stdio üzerinde çalışıyor (rol: ${role}).`);
}
