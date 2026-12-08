import type { NextFunction, Request, Response } from "express";

/**
 * DNS rebinding koruması: yalnızca izin verilen Host başlığıyla gelen isteklere cevap verilir.
 * (MCP belgesinin HTTP sunucuları için önerdiği kontrol.)
 */
export function allowedHosts(hosts: string[]) {
  const allowed = new Set(hosts.map((h) => h.toLowerCase()));
  return (req: Request, res: Response, next: NextFunction) => {
    const host = (req.headers.host ?? "").replace(/:\d+$/, "").toLowerCase();
    if (allowed.has(host)) return next();
    res.status(403).json({ statusCode: 403, message: "Bu Host adına izin verilmiyor." });
  };
}
