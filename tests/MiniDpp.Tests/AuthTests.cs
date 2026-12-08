using System.Net;
using System.Net.Http.Headers;
using System.Text;

namespace MiniDpp.Tests;

/// <summary>Yetkili işlemler yalnızca geçerli ve yetkili rollü bir JWT ile yapılabilir.</summary>
public class AuthTests : IDisposable
{
    private const string JsonLdUrl = "/dpp/08690000000012.jsonld";
    private readonly TestApp _app = new();

    public void Dispose() => _app.Dispose();

    private static MultipartFormDataContent CsvContent()
    {
        var file = new ByteArrayContent(Encoding.UTF8.GetBytes(TestApp.Header + "\n" + TestApp.ValidRow));
        file.Headers.ContentType = new MediaTypeHeaderValue("text/csv");
        return new MultipartFormDataContent { { file, "file", "urunler.csv" } };
    }

    [Fact]
    public async Task Import_without_token_returns_401()
    {
        var response = await _app.CreateClient().PostAsync("/api/import", CsvContent());
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Import_with_consumer_token_returns_403()
    {
        var response = await _app.ClientFor("tuketici").PostAsync("/api/import", CsvContent());
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Authorized_view_without_token_returns_401()
    {
        await _app.ImportAsync(TestApp.ValidRow);
        var response = await _app.CreateClient().GetAsync(JsonLdUrl + "?rol=yetkili");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Authorized_view_with_consumer_token_returns_403()
    {
        await _app.ImportAsync(TestApp.ValidRow);
        var response = await _app.ClientFor("tuketici").GetAsync(JsonLdUrl + "?rol=yetkili");
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Token_signed_with_another_secret_is_rejected()
    {
        var token = TestApp.CreateToken("yetkili", secret: "baska-bir-anahtar-0123456789abcdef0123456");
        var response = await _app.ClientWithToken(token).PostAsync("/api/import", CsvContent());
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Expired_token_is_rejected()
    {
        var token = TestApp.CreateToken("yetkili", expires: DateTime.UtcNow.AddMinutes(-5));
        var response = await _app.ClientWithToken(token).PostAsync("/api/import", CsvContent());
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Public_passport_and_product_list_need_no_token()
    {
        await _app.ImportAsync(TestApp.ValidRow);
        var client = _app.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(JsonLdUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/products")).StatusCode);
    }
}
