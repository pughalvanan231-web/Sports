import type { Sale, Settings } from "@/lib/store";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/**
 * Strip control characters so arbitrary invoice text cannot inject raw ESC/POS commands.
 */
function sanitizeText(input: string | undefined | null): string {
  if (!input) return "";
  return String(input).replace(/[\x00-\x1f\x7f]/g, " ").trim();
}

function encodeAscii(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes.push(code >= 32 && code <= 126 ? code : 0x3f);
  }
  return bytes;
}

function padLine(left: string, right: string, width = 32): string {
  const l = sanitizeText(left);
  const r = sanitizeText(right);
  const space = Math.max(1, width - l.length - r.length);
  if (l.length + r.length + 1 > width) {
    return `${l.slice(0, Math.max(1, width - r.length - 1))} ${r}`;
  }
  return `${l}${" ".repeat(space)}${r}`;
}

function formatMoney(amount: number): string {
  return `Rs.${amount.toFixed(2)}`;
}

/**
 * Build validated ESC/POS byte array for a 58mm (32-char) or 80mm (48-char) thermal receipt.
 */
export function buildEscPosReceipt(
  sale: Sale,
  settings: Settings,
  paperWidth: "58mm" | "80mm" = "58mm"
): Uint8Array {
  const cols = paperWidth === "80mm" ? 48 : 32;
  const divider = "-".repeat(cols);
  const out: number[] = [];

  const pushBytes = (...b: number[]) => out.push(...b);
  const pushLine = (text: string) => {
    out.push(...encodeAscii(sanitizeText(text)), LF);
  };

  // Initialize printer
  pushBytes(ESC, 0x40);
  // Center align header
  pushBytes(ESC, 0x61, 0x01);
  // Bold on + double height
  pushBytes(ESC, 0x45, 0x01, GS, 0x21, 0x01);
  pushLine(settings.shopName || "INIKSA SPORTS & TOYS");
  // Normal size, bold off
  pushBytes(GS, 0x21, 0x00, ESC, 0x45, 0x00);

  if (settings.address) pushLine(settings.address);
  if (settings.phone) pushLine(`Ph: ${settings.phone}`);
  if (settings.gstin) pushLine(`GSTIN: ${settings.gstin}`);

  // Left align body
  pushBytes(ESC, 0x61, 0x00);
  pushLine(divider);
  pushLine(padLine(`Inv: ${sale.invoiceNo}`, new Date(sale.date).toLocaleDateString("en-IN"), cols));
  pushLine(`Cust: ${sanitizeText(sale.customerName || "Walk-in")}`);
  if (sale.customerPhone) pushLine(`Mob: ${sanitizeText(sale.customerPhone)}`);
  pushLine(divider);

  // Items
  for (const item of sale.items) {
    const name = sanitizeText(item.name).slice(0, cols);
    pushLine(name);
    const qtyPrice = `${item.qty} x ${item.price.toFixed(2)}`;
    const lineTotal = formatMoney(item.price * item.qty);
    pushLine(padLine(qtyPrice, lineTotal, cols));
  }

  pushLine(divider);
  pushLine(padLine("Subtotal", formatMoney(sale.subtotal), cols));
  if (sale.discount > 0) {
    pushLine(padLine("Discount", `-${formatMoney(sale.discount)}`, cols));
  }
  if (sale.tax > 0) {
    const halfTax = sale.tax / 2;
    pushLine(padLine("CGST", formatMoney(halfTax), cols));
    pushLine(padLine("SGST", formatMoney(halfTax), cols));
  }
  pushBytes(ESC, 0x45, 0x01);
  pushLine(padLine("TOTAL", formatMoney(sale.total), cols));
  pushBytes(ESC, 0x45, 0x00);
  pushLine(padLine("Payment", sale.payment, cols));
  pushLine(divider);

  // Footer
  pushBytes(ESC, 0x61, 0x01);
  if (settings.invoiceFooter) {
    pushLine(settings.invoiceFooter);
  } else {
    pushLine("Thank you for shopping!");
  }
  pushLine("");
  pushLine("");

  // Partial cut (if supported) + feed
  pushBytes(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(out);
}
