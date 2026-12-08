export const GTIN_LENGTH = 14;

export const isFourteenDigits = (value: string): boolean => /^[0-9]{14}$/.test(value);

/**
 * GS1 mod-10: kontrol basamağı hariç, sağdan sola 3 ve 1 ağırlıklarıyla toplanır;
 * kontrol basamağı toplamı 10'un katına tamamlar.
 */
export function computeCheckDigit(value: string): number {
  let sum = 0;
  let weight = 3;
  for (let i = value.length - 2; i >= 0; i--) {
    sum += Number(value[i]) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}
