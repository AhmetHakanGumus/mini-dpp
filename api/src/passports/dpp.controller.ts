import { Controller, Get, Inject, NotFoundException, Param, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import QRCode from "qrcode";
import { AUTHORIZED_ROLE, type AuthRequest } from "../auth/jwt.js";
import { assertAuthorized } from "../auth/roles.guard.js";
import { APP_CONFIG, type AppConfig } from "../config.js";
import { JSON_LD_CONTENT_TYPE, serializeJsonLd } from "./passport-json-ld.js";
import { renderPassportPage } from "./passport-page.js";
import { PassportService } from "./passport.service.js";

const NOT_FOUND = "Bu GTIN için kayıtlı ürün pasaportu bulunamadı.";

@Controller("dpp")
export class DppController {
  constructor(
    @Inject(PassportService) private readonly passports: PassportService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** /dpp/{gtin} HTML sayfası, /dpp/{gtin}.jsonld makine tarafından okunur çıktı. */
  @Get(":id")
  async page(
    @Param("id") id: string,
    @Query("rol") rol: string | undefined,
    @Req() req: AuthRequest,
    @Res() res: Response,
  ) {
    const wantsJsonLd = id.endsWith(".jsonld");
    const gtin = wantsJsonLd ? id.slice(0, -".jsonld".length) : id;

    // ?rol=yetkili isteyen geçerli bir yetkili JWT'si göndermeli: token yoksa 401, rol tüketiciyse 403.
    if (rol === AUTHORIZED_ROLE) assertAuthorized(req, res);

    const passport = await this.passports.get(gtin, rol ?? null);
    if (!passport) throw new NotFoundException(NOT_FOUND);

    const jsonLd = serializeJsonLd(passport, this.pageUrl(req, gtin));
    if (wantsJsonLd) {
      res.type(JSON_LD_CONTENT_TYPE).send(jsonLd);
      return;
    }
    const jsonLdUrl = `/dpp/${gtin}.jsonld` + (passport.showsCarbon ? `?rol=${AUTHORIZED_ROLE}` : "");
    res.type("text/html").send(renderPassportPage(passport, jsonLd, jsonLdUrl));
  }

  /** QR her zaman rol parametresiz tüketici sayfasına yönlendirir. */
  @Get(":gtin/qr.png")
  async qr(@Param("gtin") gtin: string, @Req() req: AuthRequest, @Res() res: Response) {
    if (!(await this.passports.get(gtin, null))) throw new NotFoundException(NOT_FOUND);

    const png = await QRCode.toBuffer(this.pageUrl(req, gtin), { errorCorrectionLevel: "M", scale: 10 });
    res.type("image/png").send(png);
  }

  /** QR'ın telefondan açılabilmesi için dışarıdan erişilen adres PUBLIC_BASE_URL ile verilebilir. */
  private pageUrl(req: AuthRequest, gtin: string) {
    const baseUrl = this.config.publicBaseUrl ?? `${req.protocol}://${req.get("host")}`;
    return `${baseUrl}/dpp/${gtin}`;
  }
}
