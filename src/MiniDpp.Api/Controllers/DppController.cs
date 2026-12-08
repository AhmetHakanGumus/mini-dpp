using Microsoft.AspNetCore.Mvc;
using MiniDpp.Api.Auth;
using MiniDpp.Api.Passports;
using QRCoder;

namespace MiniDpp.Api.Controllers;

public sealed record PassportPage(Passport Passport, string JsonLd, string JsonLdUrl);

[ApiExplorerSettings(IgnoreApi = true)]
public class DppController(PassportService passports, IConfiguration configuration) : Controller
{
    [HttpGet("/dpp/{gtin}")]
    public async Task<IActionResult> Page(string gtin, [FromQuery] string? rol, CancellationToken cancellationToken)
    {
        if (RejectUnauthorizedRole(rol) is { } rejected)
        {
            return rejected;
        }

        var passport = await passports.GetAsync(gtin, rol, cancellationToken);
        if (passport is null)
        {
            return NotFound("Bu GTIN için kayıtlı ürün pasaportu bulunamadı.");
        }

        var jsonLdUrl = $"/dpp/{gtin}.jsonld" + (passport.ShowsCarbon ? $"?rol={PassportService.AuthorizedRole}" : "");
        var jsonLd = PassportJsonLd.Serialize(passport, PageUrl(gtin));
        return View("Passport", new PassportPage(passport, jsonLd, jsonLdUrl));
    }

    [HttpGet("/dpp/{gtin}.jsonld")]
    public async Task<IActionResult> JsonLd(string gtin, [FromQuery] string? rol, CancellationToken cancellationToken)
    {
        if (RejectUnauthorizedRole(rol) is { } rejected)
        {
            return rejected;
        }

        var passport = await passports.GetAsync(gtin, rol, cancellationToken);
        if (passport is null)
        {
            return NotFound();
        }

        return Content(PassportJsonLd.Serialize(passport, PageUrl(gtin)), PassportJsonLd.ContentType);
    }

    /// <summary>QR her zaman rol parametresiz tüketici sayfasına yönlendirir.</summary>
    [HttpGet("/dpp/{gtin}/qr.png")]
    public async Task<IActionResult> QrCode(string gtin, CancellationToken cancellationToken)
    {
        if (await passports.GetAsync(gtin, role: null, cancellationToken) is null)
        {
            return NotFound();
        }

        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(PageUrl(gtin), QRCodeGenerator.ECCLevel.M);
        var png = new PngByteQRCode(data).GetGraphic(pixelsPerModule: 10);
        return File(png, "image/png");
    }

    /// <summary>
    /// ?rol=yetkili isteyen, geçerli bir yetkili JWT'si göndermiş olmalı.
    /// Token yoksa 401, token var ama rolü tuketici ise 403 döner.
    /// </summary>
    private IActionResult? RejectUnauthorizedRole(string? rol)
    {
        if (rol != JwtSetup.AuthorizedRole || User.IsInRole(JwtSetup.AuthorizedRole))
        {
            return null;
        }

        return User.Identity?.IsAuthenticated == true ? Forbid() : Challenge();
    }

    /// <summary>QR'ın telefondan açılabilmesi için dışarıdan erişilen adres PublicBaseUrl ile verilebilir.</summary>
    private string PageUrl(string gtin)
    {
        var baseUrl = configuration["PublicBaseUrl"]?.TrimEnd('/') ?? $"{Request.Scheme}://{Request.Host}";
        return $"{baseUrl}/dpp/{gtin}";
    }
}
