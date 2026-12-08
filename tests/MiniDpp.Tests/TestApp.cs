using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using MiniDpp.Api.Import;

namespace MiniDpp.Tests;

/// <summary>Her test için kendi temiz SQLite veritabanıyla çalışan gerçek uygulama.</summary>
public sealed class TestApp : WebApplicationFactory<Program>
{
    public const string Header = "gtin,model_adi,batch_no,elyaf_pamuk_yuzde,elyaf_elastan_yuzde,uretim_yeri,karbon_kg_co2e";
    public const string ValidRow = "08690000000012,Slim Denim 501,B2027-01,98,2,Denizli,12.4";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly string _databasePath = Path.Combine(Path.GetTempPath(), $"minidpp-test-{Guid.NewGuid():N}.db");

    // Yalnızca testlerde kullanılan anahtar; gerçek anahtar ortam değişkeninden gelir.
    public const string JwtSecret = "test-only-secret-0123456789abcdef0123456789";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Dpp", $"Data Source={_databasePath}");
        builder.UseSetting("Jwt:Secret", JwtSecret);
    }

    /// <summary>MCP sunucusunun ürettiği token'ın aynısı: HS256, iss, aud, sub, role.</summary>
    public static string CreateToken(string role, string secret = JwtSecret, DateTime? expires = null)
    {
        var expiresAt = expires ?? DateTime.UtcNow.AddMinutes(60);
        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = "mini-dpp",
            Audience = "mini-dpp-mcp",
            Claims = new Dictionary<string, object> { ["sub"] = "test", ["role"] = role },
            NotBefore = expiresAt.AddMinutes(-61),
            IssuedAt = expiresAt.AddMinutes(-61),
            Expires = expiresAt,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)), SecurityAlgorithms.HmacSha256),
        });
    }

    /// <summary>Authorization: Bearer başlığı ekli istemci.</summary>
    public HttpClient ClientWithToken(string token)
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public HttpClient ClientFor(string role) => ClientWithToken(CreateToken(role));

    public static string SampleCsvPath =>
        Path.Combine(AppContext.BaseDirectory, "samples", "urunler_duzeltilmis_test.csv");

    public Task<HttpResponseMessage> UploadAsync(string csv) => UploadAsync(Encoding.UTF8.GetBytes(csv));

    public async Task<HttpResponseMessage> UploadAsync(byte[] bytes)
    {
        using var content = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue("text/csv");
        content.Add(file, "file", "urunler.csv");
        return await ClientFor("yetkili").PostAsync("/api/import", content);
    }

    public async Task<ImportResult> ImportAsync(params string[] rows)
    {
        var response = await UploadAsync(string.Join('\n', [Header, .. rows]));
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ImportResult>(JsonOptions))!;
    }

    public async Task<ImportResult> ImportSampleAsync()
    {
        var response = await UploadAsync(await File.ReadAllBytesAsync(SampleCsvPath));
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ImportResult>(JsonOptions))!;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        SqliteConnection.ClearAllPools();
        File.Delete(_databasePath);
    }
}
