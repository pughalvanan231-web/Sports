export type PrinterConnectionState =
  | "Disconnected"
  | "Connecting"
  | "Connected"
  | "Printing"
  | "Print completed"
  | "Print failed"
  | "Printer unavailable";

export type PrinterConnectionType = "qz-windows" | "android-bt" | "browser";

export type PrintingMode = "receipt" | "label";

export type PaperWidth = "58mm" | "80mm" | "A4";

export interface PrinterDevice {
  id: string;
  name: string;
  model: string;
  connectionType: PrinterConnectionType;
  paperWidth: "58mm" | "80mm";
  address?: string;
}

export interface PrinterStatusSnapshot {
  state: PrinterConnectionState;
  selectedPrinter: PrinterDevice | null;
  printingMode: PrintingMode;
  paperWidth: PaperWidth;
  lastError: string | null;
  lastSuccessAt: string | null;
  discoveredPrinters: PrinterDevice[];
  isBusy: boolean;
}

export interface PrintJobResult {
  ok: boolean;
  message: string;
  jobId?: string;
}
