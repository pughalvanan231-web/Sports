import { useSyncExternalStore } from "react";
import type { Product, Sale, Settings } from "@/lib/store";
import { buildEscPosReceipt } from "./escpos";
import { buildTsplLabel } from "./tspl";
import {
  connectQz,
  disconnectQz,
  discoverQzPrinters,
  isQzAvailable,
  sendRawToQzPrinter,
} from "./qz-bridge";
import {
  connectAndroidBt,
  disconnectAndroidBt,
  discoverAndroidBtPrinters,
  isAndroidBtAvailable,
  sendRawToAndroidBt,
} from "./android-bt";
import type {
  PaperWidth,
  PrinterDevice,
  PrinterStatusSnapshot,
  PrintingMode,
  PrintJobResult,
} from "./types";

const STORAGE_KEY = "iniksa-pos-printer-v1";

let snapshot: PrinterStatusSnapshot = {
  state: "Disconnected",
  selectedPrinter: null,
  printingMode: "receipt",
  paperWidth: "58mm",
  lastError: null,
  lastSuccessAt: null,
  discoveredPrinters: [],
  isBusy: false,
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Load saved printer selection on browser init (never fakes Connected state)
if (typeof window !== "undefined") {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      snapshot = {
        ...snapshot,
        selectedPrinter: parsed.selectedPrinter ?? null,
        printingMode: parsed.printingMode ?? "receipt",
        paperWidth: parsed.paperWidth ?? "58mm",
      };
    }
  } catch {
    // ignore storage errors
  }
}

function persistSelection() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selectedPrinter: snapshot.selectedPrinter,
        printingMode: snapshot.printingMode,
        paperWidth: snapshot.paperWidth,
      })
    );
  } catch {
    // ignore
  }
}

function updateSnapshot(patch: Partial<PrinterStatusSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

// Serialized print queue to prevent concurrent jobs colliding on the same printer
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

export const PrinterManager = {
  getSnapshot: () => snapshot,

  setPrintingMode(mode: PrintingMode) {
    updateSnapshot({ printingMode: mode });
    persistSelection();
  },

  setPaperWidth(width: PaperWidth) {
    if (
      width === "80mm" &&
      snapshot.selectedPrinter &&
      snapshot.selectedPrinter.paperWidth !== "80mm"
    ) {
      updateSnapshot({
        lastError: "80mm paper requires an 80mm printer. POSIFLOW PSF58H supports 58mm only.",
      });
      return;
    }
    updateSnapshot({ paperWidth: width, lastError: null });
    persistSelection();
  },

  selectPrinter(printer: PrinterDevice | null) {
    updateSnapshot({
      selectedPrinter: printer,
      state: "Disconnected",
      lastError: null,
      paperWidth: printer?.paperWidth ?? snapshot.paperWidth,
    });
    persistSelection();
  },

  async discoverPrinters(): Promise<PrinterDevice[]> {
    updateSnapshot({ lastError: null });
    try {
      if (isAndroidBtAvailable()) {
        const list = await discoverAndroidBtPrinters();
        updateSnapshot({ discoveredPrinters: list });
        return list;
      }
      if (isQzAvailable()) {
        const list = await discoverQzPrinters();
        updateSnapshot({ discoveredPrinters: list });
        return list;
      }
      updateSnapshot({
        state: "Printer unavailable",
        lastError:
          "No direct printer bridge detected. On Windows, install & run QZ Tray. On Android, use the Capacitor app.",
      });
      return [];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateSnapshot({ state: "Printer unavailable", lastError: msg });
      return [];
    }
  },

  async connect(): Promise<boolean> {
    const printer = snapshot.selectedPrinter;
    if (!printer) {
      updateSnapshot({ state: "Disconnected", lastError: "Select a printer first." });
      return false;
    }
    updateSnapshot({ state: "Connecting", lastError: null });
    try {
      if (printer.connectionType === "android-bt") {
        if (!printer.address) throw new Error("Missing Bluetooth address.");
        await connectAndroidBt(printer.address);
      } else if (printer.connectionType === "qz-windows") {
        await connectQz();
      }
      updateSnapshot({ state: "Connected", lastError: null });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateSnapshot({ state: "Print failed", lastError: msg });
      return false;
    }
  },

  async disconnect(): Promise<void> {
    const printer = snapshot.selectedPrinter;
    try {
      if (printer?.connectionType === "android-bt") {
        await disconnectAndroidBt();
      } else if (printer?.connectionType === "qz-windows") {
        await disconnectQz();
      }
    } finally {
      updateSnapshot({ state: "Disconnected" });
    }
  },

  async sendRaw(bytes: Uint8Array): Promise<PrintJobResult> {
    return enqueue(async () => {
      const printer = snapshot.selectedPrinter;
      if (!printer) {
        updateSnapshot({ state: "Disconnected", lastError: "No printer selected." });
        return { ok: false, message: "No printer selected." };
      }
      if (snapshot.state !== "Connected") {
        updateSnapshot({ state: "Disconnected", lastError: "Printer is not connected." });
        return { ok: false, message: "Printer is not connected." };
      }

      updateSnapshot({ state: "Printing", isBusy: true, lastError: null });
      try {
        if (printer.connectionType === "qz-windows") {
          await sendRawToQzPrinter(printer.name, bytes);
        } else if (printer.connectionType === "android-bt") {
          await sendRawToAndroidBt(bytes);
        } else {
          throw new Error("Direct raw printing is not supported in browser-only mode.");
        }
        const now = new Date().toISOString();
        updateSnapshot({
          state: "Print completed",
          isBusy: false,
          lastSuccessAt: now,
          lastError: null,
        });
        return { ok: true, message: "Printed successfully.", jobId: now };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        updateSnapshot({ state: "Print failed", isBusy: false, lastError: msg });
        return { ok: false, message: msg };
      }
    });
  },

  async printReceipt(sale: Sale, settings: Settings): Promise<PrintJobResult> {
    const width = snapshot.paperWidth === "80mm" ? "80mm" : "58mm";
    const bytes = buildEscPosReceipt(sale, settings, width);
    return this.sendRaw(bytes);
  },

  async printBarcodeLabel(product: Product, copies = 1): Promise<PrintJobResult> {
    const bytes = buildTsplLabel(product, copies);
    return this.sendRaw(bytes);
  },

  async testPrint(): Promise<PrintJobResult> {
    const encoder = new TextEncoder();
    const text = "\x1b\x40\x1b\x61\x01INIKSA SPORTS & TOYS\nPOSIFLOW PSF58H TEST\n58mm Thermal OK\n\n\n\x1d\x56\x42\x00";
    return this.sendRaw(encoder.encode(text));
  },
};

export function usePrinterStatus(): PrinterStatusSnapshot {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => snapshot
  );
}
