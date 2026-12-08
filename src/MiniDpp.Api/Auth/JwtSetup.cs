using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

namespace MiniDpp.Api.Auth;

/// <summary>
/// Token'ı MCP sunucusu (TypeScript) üretir; bu API yalnızca doğrular.
/// İki taraf aynı gizli anahtarı, issuer ve audience değerini kullanır.
/// </summary>
public static class JwtSetup
{
    public const string AuthorizedRole = "yetkili";

    public static IServiceCollection AddDppJwt(this IServiceCollection services, IConfiguration configuration)
    {
        var secret = configuration["Jwt:Secret"];
        if (string.IsNullOrEmpty(secret) || secret.Length < 32)
        {
            throw new InvalidOperationException(
                "Jwt:Secret en az 32 karakter olmalı (ortam değişkeni: Jwt__Secret). MCP sunucusundaki JWT_SECRET ile aynı olmalı.");
        }

        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                // "role" ve "sub" claim'leri .NET'in uzun claim adlarına çevrilmesin.
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = configuration["Jwt:Issuer"] ?? "mini-dpp",
                    ValidateAudience = true,
                    ValidAudience = configuration["Jwt:Audience"] ?? "mini-dpp-mcp",
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    RoleClaimType = "role",
                    NameClaimType = "sub",
                };
            });
        services.AddAuthorization();
        return services;
    }
}
