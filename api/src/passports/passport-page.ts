import type { Passport } from "./passport.service.js";

/** CSV'den gelen metinler HTML'e girmeden önce kaçışlanır (<script> gibi girdiler çalışmaz). */
const escapeHtml = (value: string | number) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatDate = (value: Date) => value.toISOString().slice(0, 16).replace("T", " ") + " UTC";

/** Tüketicinin QR ile açtığı sayfa. JSON-LD aynı kayıttan üretilip sayfaya gömülür. */
export function renderPassportPage(passport: Passport, jsonLd: string, jsonLdUrl: string): string {
  const e = escapeHtml;
  const batchRows = passport.batches
    .map(
      (b) =>
        `<tr><td>${e(b.batchNo)}</td><td>${e(b.productionPlace)}</td>` +
        (b.carbonKgCo2e !== null ? `<td>${e(b.carbonKgCo2e)}</td>` : "") +
        `</tr>`,
    )
    .join("\n");

  const versionRows = passport.previousVersions
    .map((v) => {
      const batches = v.batches
        .map(
          (b) =>
            `<br>${e(b.batchNo)}, ${e(b.productionPlace)}` +
            (b.carbonKgCo2e !== null ? `, ${e(b.carbonKgCo2e)} kg CO₂e` : ""),
        )
        .join("");
      return (
        `<tr><td>${v.versionNumber}</td><td>${formatDate(v.updatedAt)}</td>` +
        `<td>${e(v.modelName)} (%${v.cottonPercent} pamuk, %${v.elastanePercent} elastan)${batches}</td></tr>`
      );
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(passport.modelName)} | Dijital Ürün Pasaportu</title>
<link rel="alternate" type="application/ld+json" href="${e(jsonLdUrl)}">
<script type="application/ld+json">${jsonLd}</script>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; background: #f4f6f5; color: #1c2b28; line-height: 1.5; }
  main { max-width: 640px; margin: 2rem auto; padding: 2rem; background: #fff; border-radius: 12px; box-shadow: 0 1px 4px rgb(0 0 0 / 12%); }
  .eyebrow { margin: 0; font-size: .85rem; color: #1f6f5c; font-weight: 600; }
  h1 { margin: .25rem 0 1.5rem; }
  h2 { margin: 2rem 0 .5rem; font-size: 1.05rem; }
  dl { display: grid; grid-template-columns: 9rem 1fr; gap: .4rem 1rem; margin: 0; }
  dt { color: #5b6b67; }
  dd { margin: 0; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: .5rem; border-bottom: 1px solid #e2e7e5; text-align: left; }
  th { font-size: .85rem; color: #5b6b67; }
  footer { margin-top: 2rem; font-size: .9rem; }
</style>
</head>
<body>
<main>
<p class="eyebrow">Dijital Ürün Pasaportu</p>
<h1>${e(passport.modelName)}</h1>
<dl>
  <dt>GTIN</dt><dd>${e(passport.gtin)}</dd>
  <dt>Pamuk</dt><dd>%${passport.cottonPercent}</dd>
  <dt>Elastan</dt><dd>%${passport.elastanePercent}</dd>
  <dt>Sürüm</dt><dd>${passport.version}</dd>
  <dt>Son güncelleme</dt><dd>${formatDate(passport.updatedAt)}</dd>
</dl>
<h2>Üretim partileri</h2>
<table>
<thead><tr><th>Batch numarası</th><th>Üretim yeri</th>${passport.showsCarbon ? "<th>Karbon (kg CO₂e)</th>" : ""}</tr></thead>
<tbody>
${batchRows}
</tbody>
</table>
${
  passport.previousVersions.length > 0
    ? `<h2>Önceki sürümler</h2>
<table>
<thead><tr><th>Sürüm</th><th>Güncelleme tarihi</th><th>Kayıt</th></tr></thead>
<tbody>
${versionRows}
</tbody>
</table>`
    : ""
}
<h2>QR kod</h2>
<img src="/dpp/${e(passport.gtin)}/qr.png" alt="Bu pasaporta yönlendiren QR kod" width="180" height="180">
<footer><a href="${e(jsonLdUrl)}">JSON-LD çıktısı</a></footer>
</main>
</body>
</html>
`;
}
