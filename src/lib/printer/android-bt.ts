import type { PrinterDevice } from "./types";

interface CapacitorBtPlugin {
  list?: () => Promise<{ devices: Array<{ name: string; address: string }> }>;
  connect?: (opts: { address: string }) => Promise<void>;
  disconnect?: () => Promise<void>;
  isConnected?: () => Promise<{ connected: boolean }>;
  write?: (opts: { data: string }) => Promise<void>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      Plugins?: {
        BluetoothSerial?: CapacitorBtPlugin;
        PosiflowPrinter?: CapacitorBtPlugin;
      };
    };
  }
}

function getBtPlugin(): CapacitorBtPlugin | null {
  if (typeof window === "undefined") return null;
  const plugins = window.Capacitor?.Plugins;
  return plugins?.PosiflowPrinter ?? plugins?.BluetoothSerial ?? null;
}

export function isAndroidCapacitor(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.() === "android"
  );
}

export function isAndroidBtAvailable(): boolean {
  return isAndroidCapacitor() && getBtPlugin() !== null;
}

export async function discoverAndroidBtPrinters(): Promise<PrinterDevice[]> {
  const plugin = getBtPlugin();
  if (!plugin?.list) {
    throw new Error("Android Bluetooth printer plugin is not available.");
  }
  const res = await plugin.list();
  return (res.devices || []).map((d) => ({
    id: `bt:${d.address}`,
    name: d.name || d.address,
    model: /psf58|posiflow/i.test(d.name) ? "POSIFLOW PSF58H" : d.name || "Bluetooth Printer",
    connectionType: "android-bt",
    paperWidth: "58mm",
    address: d.address,
  }));
}

export async function connectAndroidBt(address: string): Promise<void> {
  const plugin = getBtPlugin();
  if (!plugin?.connect) {
    throw new Error("Android Bluetooth connect is not available.");
  }
  await plugin.connect({ address });
}

export async function disconnectAndroidBt(): Promise<void> {
  const plugin = getBtPlugin();
  if (plugin?.disconnect) {
    await plugin.disconnect();
  }
}

export async function sendRawToAndroidBt(bytes: Uint8Array): Promise<void> {
  const plugin = getBtPlugin();
  if (!plugin?.write) {
    throw new Error("Android Bluetooth write is not available.");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  await plugin.write({ data: btoa(binary) });
}
