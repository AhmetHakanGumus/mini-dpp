import type { Passport, PassportBatch, PassportVersion } from "./passport.service.js";

export const JSON_LD_CONTENT_TYPE = "application/ld+json";

interface PropertyValue {
  "@type": "PropertyValue";
  propertyID: string;
  name: string;
  value: string | number;
  unitText?: string;
  valueReference?: PropertyValue[];
}

/** schema.org Product olarak JSON-LD. Türkçe karakterler okunur kalır. */
export function serializeJsonLd(passport: Passport, pageUrl: string): string {
  const additionalProperty: PropertyValue[] = [
    property("elyaf_pamuk_yuzde", "Pamuk oranı", passport.cottonPercent, "%"),
    property("elyaf_elastan_yuzde", "Elastan oranı", passport.elastanePercent, "%"),
    property("surum", "Sürüm", passport.version),
    property("guncelleme_tarihi", "Son güncelleme", formatDate(passport.updatedAt)),
    ...passport.batches.map(batchProperty),
    ...passport.previousVersions.map(versionProperty),
  ];

  const product = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": pageUrl,
    url: pageUrl,
    name: passport.modelName,
    gtin14: passport.gtin,
    material: material(passport.cottonPercent, passport.elastanePercent),
    additionalProperty,
  };

  // < > & kaçışlanır: aynı metin HTML içindeki <script> etiketine güvenle gömülebilir.
  return JSON.stringify(product, null, 2)
    .replace(/</g, "\\u003C")
    .replace(/>/g, "\\u003E")
    .replace(/&/g, "\\u0026");
}

export const material = (cotton: number, elastane: number) => `%${cotton} pamuk, %${elastane} elastan`;

/** 2026-12-09T10:15:00Z biçimi (milisaniyesiz UTC). */
export const formatDate = (value: Date) => value.toISOString().slice(0, 19) + "Z";

function versionProperty(version: PassportVersion): PropertyValue {
  return {
    ...property("onceki_surum", "Önceki sürüm", version.versionNumber),
    valueReference: [
      property("guncelleme_tarihi", "Güncelleme tarihi", formatDate(version.updatedAt)),
      property("model_adi", "Model adı", version.modelName),
      property("material", "Malzeme", material(version.cottonPercent, version.elastanePercent)),
      ...version.batches.map(batchProperty),
    ],
  };
}

function batchProperty(batch: PassportBatch): PropertyValue {
  const details = [property("uretim_yeri", "Üretim yeri", batch.productionPlace)];
  if (batch.carbonKgCo2e !== null) {
    details.push(property("karbon_kg_co2e", "Karbon ayak izi", batch.carbonKgCo2e, "kg CO2e"));
  }
  return { ...property("batch_no", "Batch numarası", batch.batchNo), valueReference: details };
}

function property(id: string, name: string, value: string | number, unit?: string): PropertyValue {
  return { "@type": "PropertyValue", propertyID: id, name, value, ...(unit ? { unitText: unit } : {}) };
}
