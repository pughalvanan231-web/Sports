import type { Product } from "@/lib/store";

function sanitizeTspl(input: string | undefined | null): string {
  if (!input) return "";
  return String(input)
    .replace(/[\x00-\x1f\x7f"]/g, " ")
    .trim();
}

/**
 * Build validated TSPL commands for a 50mm x 30mm barcode label on POSIFLOW PSF58H.
 */
export function buildTsplLabel(product: Product, copies = 1): Uint8Array {
  const safeCopies = Math.max(1, Math.min(50, Math.floor(copies)));
  const name = sanitizeTspl(product.name).slice(0, 26);
  const sku = sanitizeTspl(product.sku || product.id);
  const code = sanitizeTspl(product.barcode || product.sku || product.id);
  const price = `Rs.${product.price.toFixed(0)}`;

  const lines = [
    "SIZE 25 mm, 48 mm",
    "GAP 2 mm, 0 mm",
    "DIRECTION 1",
    "CLS",
    `TEXT 16,12,"2",0,1,1,"${name}"`,
    `TEXT 16,42,"1",0,1,1,"SKU: ${sku}   ${price}"`,
    `BARCODE 16,72,"128",64,1,0,2,2,"${code}"`,
    `PRINT ${safeCopies},1`,
    "",
  ];

  const payload = lines.join("\r\n");
  const bytes = new Uint8Array(payload.length);
  for (let i = 0; i < payload.length; i++) {
    bytes[i] = payload.charCodeAt(i) & 0x7f;
  }
  return bytes;
}
