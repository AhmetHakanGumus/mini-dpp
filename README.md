# Mini Dijital Ürün Pasaportu (Mini DPP)

Denim ürünlerini içeren bir CSV dosyasını okur, doğrular, geçerli kayıtları saklar ve her ürün için HTML pasaport sayfası, JSON-LD çıktısı ve QR kod sunar.

**Canlı:** https://minidpp.duckdns.org

**Teknolojiler:** ASP.NET Core 9 Web API (C#), EF Core, SQLite, React + TypeScript (Vite), TypeScript MCP sunucusu (Node.js), JWT, Docker, xUnit

```text
Tarayıcı / Claude ──HTTPS──> Caddy ─┬─ /auth, /mcp ──> mcp-server (TypeScript)  ── JWT üretir ve doğrular
                                    └─ diğer       ──> MiniDpp.Api (.NET 9)      ── aynı JWT'yi doğrular
```

## Kurulum ve çalıştırma

### Docker ile (önerilen)

```bash
cp .env.example .env          # JWT_SECRET'ı doldurun: openssl rand -hex 32
docker compose up -d --build
./add-user.sh                 # kullanıcı ekler (şifre .env'e scrypt özeti olarak yazılır)
```

API `127.0.0.1:5090`, giriş/MCP sunucusu `127.0.0.1:3011` adresinde açılır. Dışarıya bir ters vekil (Caddy) ile HTTPS üzerinden açılır.

### Yerelde

[.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0) gerekir. Veritabanı ilk açılışta otomatik oluşturulur. API, MCP sunucusuyla aynı JWT anahtarını kullanmalıdır:

```bash
Jwt__Secret=<en-az-32-karakter> dotnet run --project src/MiniDpp.Api
```

| Adres | İçerik |
| --- | --- |
| http://localhost:5031 | CSV yükleme ekranı ve ürün listesi |
| http://localhost:5031/swagger | API dokümantasyonu |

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

## MCP sunucusu

`mcp-server/` bir [Model Context Protocol](https://modelcontextprotocol.io) sunucusudur; Claude gibi yapay zekâ asistanları ürün verisini araç olarak kullanabilir:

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
dotnet test
```

Birim testleri doğrulama kurallarını ve GS1 kontrol basamağını kapsar. Entegrasyon testleri uygulamayı gerçek SQLite ile çalıştırıp içe aktarma, HTML, JSON-LD, QR, rol ayrımı, JWT (401/403, sahte imza, süresi dolmuş token) ve sürümlemeyi uçtan uca dener.

## Arayüz geliştirme

Yalnızca `client/` altındaki kaynak kodu değiştirirseniz gerekir (Node.js ister):

```bash
cd client
npm ci
npm run dev
npm run build
```

`npm run dev` arayüzü geliştirme sunucusunda açar; `/api` ve `/dpp` isteklerini .NET API'ye, `/auth` isteklerini MCP sunucusuna yönlendirir. Animasyonlu bileşenler (Aurora, ShinyText, SpotlightCard, CountUp) [React Bits](https://reactbits.dev)'ten alınmıştır. `npm run build` derlenen dosyaları `src/MiniDpp.Api/wwwroot` klasörüne yazar.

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
  wwwroot/        Derlenmiş React arayüzü
client/           React + TypeScript kaynak kodu
mcp-server/       TypeScript MCP sunucusu ve JWT girişi
tests/            xUnit testleri
samples/          Örnek CSV
```
