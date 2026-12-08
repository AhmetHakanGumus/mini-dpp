# Mini Dijital Ürün Pasaportu (Mini DPP)

Denim ürünlerini içeren bir CSV dosyasını okur, doğrular, geçerli kayıtları saklar ve her ürün için HTML pasaport sayfası, JSON-LD çıktısı ve QR kod sunar.

**Canlı:** https://minidpp.duckdns.org

**Teknolojiler:** Next.js 16 + React 19 (TypeScript), NestJS 12 (TypeScript), ASP.NET Core 9 (C#), EF Core, SQLite, Model Context Protocol, JWT, Docker Compose, Caddy, xUnit, node:test

Üç bağımsız servis, her biri kendi Docker konteynerinde:

```text
                                  ┌─ /            ──> web       Next.js (SSR)      arayüz
Tarayıcı / Claude ──HTTPS──> Caddy ┼─ /api, /dpp   ──> api       ASP.NET Core 9     veri, pasaport, QR
                                  └─ /auth, /mcp  ──> mcp       NestJS             JWT girişi + MCP sunucusu

web ──(iç ağ, http://api:8080)──> api         sayfa sunucuda render edilirken ürün listesi
mcp ──(iç ağ, Bearer token)─────> api         MCP araçları kullanıcının token'ıyla API'yi çağırır
```

- **Token'ı tek servis üretir** (NestJS), **her servis kendisi doğrular** (NestJS ve .NET aynı anahtarla). Servisler birbirine körü körüne güvenmez.
- Servisler yalnızca `127.0.0.1` portlarına bağlanır; dışarıya yalnızca Caddy (HTTPS) açıktır.

## Kurulum ve çalıştırma

### Docker ile (önerilen)

```bash
cp .env.example .env          # JWT_SECRET'ı doldurun: openssl rand -hex 32
docker compose up -d --build
./add-user.sh                 # kullanıcı ekler (şifre .env'e scrypt özeti olarak yazılır)
```

Arayüz `127.0.0.1:3020`, API `127.0.0.1:5090`, giriş/MCP servisi `127.0.0.1:3011` adresinde açılır. Dışarıya bir ters vekil (Caddy) ile HTTPS üzerinden açılır. Örnek Caddy ayarı:

```caddy
minidpp.example.com {
	handle /auth/* { reverse_proxy 127.0.0.1:3011 }
	handle /mcp    { reverse_proxy 127.0.0.1:3011 }
	handle /api/*  { reverse_proxy 127.0.0.1:5090 }
	handle /dpp/*  { reverse_proxy 127.0.0.1:5090 }
	handle         { reverse_proxy 127.0.0.1:3020 }
}
```

### Yerelde (üç terminal)

[.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0) ve Node.js 20 gerekir. Üç servis aynı `JWT_SECRET` değerini kullanmalıdır.

```bash
# 1) .NET API  → http://localhost:5031  (Swagger: /swagger)
Jwt__Secret=<en-az-32-karakter> dotnet run --project src/MiniDpp.Api

# 2) NestJS giriş/MCP servisi  → http://localhost:3001
cd mcp-server && npm ci && npm run build
JWT_SECRET=<aynı-değer> AUTH_USERS=<npm run hash-password çıktısı> npm run start:http

# 3) Next.js arayüz  → http://localhost:3000
cd web && npm ci && npm run dev
```

Geliştirmede Next.js `/api`, `/dpp` ve `/auth` isteklerini ilgili servislere yönlendirir (`web/next.config.ts`).

## CSV içe aktarma

Yetkili rolüyle giriş yaptıktan sonra ekrandan `samples/urunler_duzeltilmis_test.csv` dosyasını seçip yükleyebilir veya API'yi token ile çağırabilirsiniz:

```bash
curl -H "Authorization: Bearer <token>" -F "file=@samples/urunler_duzeltilmis_test.csv" http://localhost:5031/api/import
```

Örnek dosyada 3 satır kaydedilir, 2 satır reddedilir:

```json
{
  "totalRows": 5,
  "saved": [
    { "row": 2, "gtin": "08690000000012", "modelName": "Slim Denim 501", "batchNo": "B2027-01", "status": "Created" },
    { "row": 3, "gtin": "08690000000029", "modelName": "Regular Denim 502", "batchNo": "B2027-02", "status": "Created" },
    { "row": 6, "gtin": "08690000000050", "modelName": "Mom Jean 505", "batchNo": "B2027-05", "status": "Created" }
  ],
  "rejected": [
    { "row": 4, "gtin": null, "errors": [{ "field": "gtin", "message": "GTIN boş olamaz." }] },
    {
      "row": 5,
      "gtin": "08690000000043",
      "errors": [
        {
          "field": "elyaf_pamuk_yuzde+elyaf_elastan_yuzde",
          "message": "Pamuk ve elastan oranlarının toplamı %100 olmalıdır (toplam: %98)."
        }
      ]
    }
  ]
}
```

Satır numarasında başlık satırı 1. satır sayılır. Dosya kullanılamaz durumdaysa (boş veya eksik sütunlu) yanıt `400` olur ve hiçbir satır işlenmez.

> CSV dosyasını Excel'de açıp kaydetmeyin; GTIN'lerin başındaki sıfırlar silinebilir.

## Örnek adresler

Örnek dosya yüklendikten sonra:

| Çıktı | Tüketici görünümü | Yetkili görünüm |
| --- | --- | --- |
| HTML | http://localhost:5031/dpp/08690000000012 | `/dpp/08690000000012?rol=yetkili` (yetkili JWT ile) |
| JSON-LD | http://localhost:5031/dpp/08690000000012.jsonld | `/dpp/08690000000012.jsonld?rol=yetkili` (yetkili JWT ile) |
| QR (PNG) | http://localhost:5031/dpp/08690000000012/qr.png | |

Kayıtlı ürünlerin listesi: `GET /api/products`

## Tasarım kararları ve varsayımlar

- **Veri modeli:** `ProductModels` (GTIN, ad, elyaf oranları) ile `Batches` (batch numarası, üretim yeri, karbon) bire-çok ilişkilidir. Bir GTIN'in bir modeli tanımladığını, üretim yeri ve karbon değerinin ise partiye göre değişebileceğini varsaydım. Bu yüzden bir modelin tüm partileri pasaportta listelenir.
- **GTIN metin olarak saklanır**, böylece baştaki sıfırlar korunur.
- **Rol ayrımı tek noktadadır:** HTML ve JSON-LD aynı `Passport` modelinden üretilir. `PassportService` yetkisiz görünümde karbon değerini bu modele hiç koymaz; böylece iki çıktı birbirinden farklılaşamaz. `?rol=yetkili` görünümü ve CSV yükleme yalnızca `yetkili` rolünde geçerli bir JWT ile açılır (token yoksa 401, rol yetersizse 403).
- **Oranlar `decimal` ile hesaplanır**, böylece `99.9 + 0.1` gibi toplamlarda yuvarlama hatası oluşmaz. Ondalık ayırıcı noktadır.
- **Her satır ayrı kaydedilir**, böylece bir satırdaki sorun diğerlerini geri almaz.
- **Dosya içi çelişkiler hatalı sayılır:** Aynı GTIN + batch ikinci kez geçerse veya aynı GTIN farklı model adı ya da elyaf oranıyla geçerse ilk satır kaydedilir, sonraki reddedilir.
- **Veritabanındaki bir kayıt aynı GTIN ile yeniden yüklenirse güncellenir.** Yeni batch numarası modele yeni parti olarak eklenir. Değişiklik yoksa kayıt ve sürüm değişmez, yani aynı dosya tekrar yüklenebilir.
- **QR kod istek anında üretilir** ve rol parametresi içermeyen tüketici sayfasını gösterir. Adres varsayılan olarak isteğin geldiği sunucudan alınır. Telefondan okutmak için dışarıdan erişilebilir adres verin:

  ```bash
  dotnet run --project src/MiniDpp.Api --PublicBaseUrl=http://192.168.1.20:5031 --urls=http://0.0.0.0:5031
  ```

- **JSON-LD:** Temel alanlar `schema.org/Product` özellikleridir (`name`, `gtin14`, `material`, `url`). Batch, üretim yeri, karbon ve sürüm bilgileri için `Product` üzerinde doğrudan karşılık olmadığından `additionalProperty` içinde `PropertyValue` kullanılır.

## Kimlik doğrulama (JWT)

- Token'ı TypeScript sunucusu üretir: `POST /auth/login` → `{ access_token, role, expires_in }`. HS256, `iss`/`aud`, `sub` ve `role` claim'leri, 60 dakika süre.
- .NET API aynı anahtarla token'ı **kendisi** doğrular (`Auth/JwtSetup.cs`); MCP sunucusu kullanıcının token'ını API'ye aynen iletir.
- Roller: `tuketici` temel pasaport bilgilerini, `yetkili` ayrıca karbon verisini görür ve CSV yükler.
- Şifreler düz metin tutulmaz: `AUTH_USERS` içinde tuzlu scrypt özeti saklanır, karşılaştırma sabit sürede yapılır.

## NestJS servisi ve MCP sunucusu

`mcp-server/` bir **NestJS** uygulamasıdır: `AuthModule` (giriş, `JwtAuthGuard`), `McpModule` (MCP ucu) ve tüm modüllere enjekte edilen ayar (`APP_CONFIG`). Host başlığı kontrolüyle DNS rebinding saldırılarına karşı korunur.

Aynı zamanda bir [Model Context Protocol](https://modelcontextprotocol.io) sunucusudur; Claude gibi yapay zekâ asistanları ürün verisini araç olarak kullanabilir:

| Araç | Ne yapar | Rol |
| --- | --- | --- |
| `list_products` | Ürünleri ve pasaport/QR linklerini listeler | herkes |
| `get_passport` | Bir GTIN'in JSON-LD pasaportunu getirir | herkes (karbon yalnızca yetkili) |
| `carbon_ranking` | Batch'leri karbon değerine göre sıralar | yetkili |
| `import_csv` | CSV metnini içe aktarır | yetkili |

İki çalışma biçimi vardır: `stdio` (Claude Desktop yerel olarak başlatır) ve `--http` (`/mcp` adresinde, her istekte JWT ister).

## Sürümleme

Ürün değiştiğinde önceki hali, sürüm numarası ve güncelleme tarihiyle `ProductVersions` tablosuna JSON olarak kopyalanır. Yeni batch eklenmesi de yeni sürüm sayılır. Önceki sürümler HTML ve JSON-LD'de görünür; eski karbon değerleri de rol ayrımına tabidir.

## Testler

```bash
dotnet test                    # .NET: 83 birim ve entegrasyon testi
cd mcp-server && npm test      # NestJS: giriş, guard, MCP el sıkışması, Host kontrolü
```

Birim testleri doğrulama kurallarını ve GS1 kontrol basamağını kapsar. Entegrasyon testleri uygulamayı gerçek SQLite ile çalıştırıp içe aktarma, HTML, JSON-LD, QR, rol ayrımı, JWT (401/403, sahte imza, süresi dolmuş token) ve sürümlemeyi uçtan uca dener.

## Arayüz (Next.js)

`web/` Next.js App Router ile yazılmıştır. Ana sayfa **sunucuda render edilir** (`app/page.tsx`): ürün listesi .NET API'den iç ağ üzerinden çekilir ve HTML'in içinde gelir. Giriş, CSV yükleme ve karbon tablosu tarayıcıda çalışan istemci bileşenidir (`app/dashboard.tsx`). Token sekme kapanana kadar `sessionStorage`'da tutulur. Animasyonlu bileşenler (Aurora, ShinyText, SpotlightCard, CountUp) [React Bits](https://reactbits.dev)'ten alınmıştır.

## Proje yapısı

```text
src/MiniDpp.Api/
  Auth/           JWT doğrulama ayarları
  Controllers/    Import, Products ve Dpp (HTML, JSON-LD, QR) endpoint'leri
  Data/           EF Core modelleri ve migration'lar
  Import/         CSV okuma ve kaydetme
  Passports/      Rol filtresi ve JSON-LD üretimi
  Validation/     GTIN ve satır doğrulama kuralları
  Views/          HTML pasaport sayfası
web/              Next.js arayüzü (app/, lib/, components/reactbits/)
mcp-server/       NestJS servisi: src/auth (giriş, guard), src/mcp (MCP ucu), test/
tests/            xUnit testleri
samples/          Örnek CSV
```
