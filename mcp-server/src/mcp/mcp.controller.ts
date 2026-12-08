import { All, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from "@nestjs/common";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Response } from "express";
import { JwtAuthGuard, type AuthenticatedRequest } from "../auth/jwt-auth.guard.js";
import { DppApi } from "../dppApi.js";
import { createDppServer } from "../server.js";

/**
 * MCP (Streamable HTTP) ucu. Durumsuz çalışır: her istekte yeni bir MCP sunucusu kurulur,
 * kullanıcının rolüne göre araçlar davranır ve token veri API'sine iletilir.
 */
@Controller("mcp")
export class McpController {
  constructor(@Inject(DppApi) private readonly api: DppApi) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async handle(@Req() req: AuthenticatedRequest, @Res() res: Response): Promise<void> {
    const server = createDppServer(this.api.withToken(req.token), req.user.role);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** Durumsuz modda GET (SSE akışı) ve DELETE (oturum kapatma) desteklenmez. */
  @All()
  @HttpCode(405)
  notAllowed() {
    return { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null };
  }
}
