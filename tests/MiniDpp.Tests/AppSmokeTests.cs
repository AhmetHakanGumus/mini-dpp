using System.Net;

namespace MiniDpp.Tests;

public class AppSmokeTests : IDisposable
{
    private readonly TestApp _app = new();

    public void Dispose() => _app.Dispose();

    [Fact]
    public async Task Health_endpoint_reports_ok()
    {
        var response = await _app.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("ok", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Api_does_not_serve_the_interface()
    {
        // Arayüz ayrı Next.js servisinde; API kök adreste bir şey sunmaz.
        var response = await _app.CreateClient().GetAsync("/");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Swagger_documents_the_api_but_not_the_passport_pages()
    {
        var json = await _app.CreateClient().GetStringAsync("/swagger/v1/swagger.json");

        Assert.Contains("/api/import", json);
        Assert.Contains("/api/products", json);
        Assert.DoesNotContain("/dpp/", json);
    }
}
