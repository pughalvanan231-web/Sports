import type { PrinterDevice } from "./types";

declare global {
  interface Window {
    qz?: {
      websocket: {
        isActive: () => boolean;
        connect: (opts?: { retries?: number; delay?: number }) => Promise<void>;
        disconnect: () => Promise<void>;
      };
      printers: {
        find: (query?: string) => Promise<string[]>;
      };
      configs: {
        create: (printer: string, opts?: Record<string, unknown>) => unknown;
      };
      print: (config: unknown, data: unknown[]) => Promise<void>;
    };
  }
}

export function isQzAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.qz);
}

export async function connectQz(): Promise<void> {
  if (!window.qz) {
    throw new Error("QZ Tray is not running or not loaded on this Windows PC.");
  }
  if (!window.qz.websocket.isActive()) {
    await window.qz.websocket.connect({ retries: 2, delay: 1 });
  }
}

export async function disconnectQz(): Promise<void> {
  if (window.qz?.websocket.isActive()) {
    await window.qz.websocket.disconnect();
  }
}

export async function discoverQzPrinters(): Promise<PrinterDevice[]> {
  await connectQz();
  const names = await window.qz!.printers.find();
  return names.map((name) => {
    const is80 = /80mm|80\b/i.test(name);
    const isPsf58 = /psf58|posiflow|58mm|58\b/i.test(name);
    return {
      id: `qz:${name}`,
      name,
      model: isPsf58 ? "POSIFLOW PSF58H" : name,
      connectionType: "qz-windows",
      paperWidth: is80 ? "80mm" : "58mm",
    };
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function sendRawToQzPrinter(printerName: string, bytes: Uint8Array): Promise<void> {
  await connectQz();
  const config = window.qz!.configs.create(printerName);
  const data = [
    {
      type: "raw",
      format: "base64",
      data: bytesToBase64(bytes),
    },
  ];
  await window.qz!.print(config, data);
}
