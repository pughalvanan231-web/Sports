import { useState } from "react";
import {
  Bluetooth,
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  Tag,
  Receipt,
  AlertCircle,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PrinterManager, usePrinterStatus } from "@/lib/printer/manager";
import type { PaperWidth, PrintingMode } from "@/lib/printer/types";

export function PrinterStatusModal({
  trigger,
  onPaperSizeChange,
}: {
  trigger?: React.ReactNode;
  onPaperSizeChange?: (size: PaperWidth) => void;
}) {
  const status = usePrinterStatus();
  const [discovering, setDiscovering] = useState(false);

  const handleDiscover = async () => {
    setDiscovering(true);
    const list = await PrinterManager.discoverPrinters();
    setDiscovering(false);
    if (list.length > 0) {
      toast.success(`Found ${list.length} printer(s)`);
    } else {
      toast.error(status.lastError || "No printers found");
    }
  };

  const handleConnect = async () => {
    const ok = await PrinterManager.connect();
    if (ok) {
      toast.success(`Connected to ${status.selectedPrinter?.name}`);
    } else {
      toast.error(PrinterManager.getSnapshot().lastError || "Connection failed");
    }
  };

  const handleDisconnect = async () => {
    await PrinterManager.disconnect();
    toast.info("Printer disconnected");
  };

  const handleTestPrint = async () => {
    const res = await PrinterManager.testPrint();
    if (res.ok) toast.success("Test print sent!");
    else toast.error(res.message);
  };

  const handleMode = (mode: PrintingMode) => {
    PrinterManager.setPrintingMode(mode);
  };

  const handlePaper = (w: PaperWidth) => {
    if (w === "80mm" && status.selectedPrinter?.paperWidth !== "80mm") {
      toast.error("80mm requires an 80mm printer. POSIFLOW PSF58H supports 58mm only.");
      return;
    }
    PrinterManager.setPaperWidth(w);
    onPaperSizeChange?.(w);
  };

  const isConnected = status.state === "Connected" || status.state === "Print completed";

  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="gap-2">
            <Printer className="h-4 w-4" />
            <span>{status.selectedPrinter ? status.selectedPrinter.model : "Printer"}</span>
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected
                  ? "bg-emerald-500"
                  : status.state === "Connecting" || status.state === "Printing"
                    ? "bg-amber-500 animate-pulse"
                    : "bg-slate-400"
              }`}
            />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-md bg-white text-slate-900">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-blue-700">
            <Printer className="h-5 w-5" />
            POSIFLOW PSF58H Printer Setup
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* Status Banner */}
          <div className="flex items-center justify-between rounded-lg border bg-slate-50 p-3">
            <div>
              <div className="text-xs text-slate-500">Status</div>
              <div className="font-semibold flex items-center gap-1.5">
                {status.state === "Connecting" || status.state === "Printing" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                ) : isConnected ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>{status.state}</span>
              </div>
              {status.selectedPrinter && (
                <div className="text-xs text-slate-500 mt-0.5">
                  {status.selectedPrinter.model} • {status.selectedPrinter.paperWidth} •{" "}
                  {status.selectedPrinter.connectionType}
                </div>
              )}
            </div>
            <div className="flex gap-1.5">
              {isConnected ? (
                <Button variant="outline" size="sm" onClick={handleDisconnect}>
                  <Unplug className="h-3.5 w-3.5 mr-1" />
                  Disconnect
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  disabled={!status.selectedPrinter || status.state === "Connecting"}
                  onClick={handleConnect}
                >
                  <Bluetooth className="h-3.5 w-3.5 mr-1" />
                  Connect
                </Button>
              )}
            </div>
          </div>

          {status.lastError && (
            <div className="rounded-md bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
              {status.lastError}
            </div>
          )}

          {/* Discover Printers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Available Printers</span>
              <Button variant="ghost" size="sm" onClick={handleDiscover} disabled={discovering}>
                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${discovering ? "animate-spin" : ""}`} />
                Discover
              </Button>
            </div>
            {status.discoveredPrinters.length === 0 ? (
              <p className="text-xs text-slate-500 rounded border border-dashed p-3 text-center">
                Click Discover to find Windows (QZ Tray) or Android Bluetooth printers.
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto divide-y rounded border">
                {status.discoveredPrinters.map((p) => {
                  const selected = status.selectedPrinter?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => PrinterManager.selectPrinter(p)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between text-xs ${
                        selected ? "bg-blue-50 text-blue-700 font-medium" : "hover:bg-slate-50"
                      }`}
                    >
                      <span>{p.name}</span>
                      <span className="text-slate-400">{p.paperWidth}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mode & Paper Size */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">Printing Mode</div>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={status.printingMode === "receipt" ? "default" : "outline"}
                  className="flex-1 text-xs"
                  onClick={() => handleMode("receipt")}
                >
                  <Receipt className="h-3.5 w-3.5 mr-1" />
                  Receipt
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={status.printingMode === "label" ? "default" : "outline"}
                  className="flex-1 text-xs"
                  onClick={() => handleMode("label")}
                >
                  <Tag className="h-3.5 w-3.5 mr-1" />
                  Label
                </Button>
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">Paper Size</div>
              <div className="flex gap-1">
                {(["58mm", "80mm", "A4"] as PaperWidth[]).map((w) => (
                  <Button
                    key={w}
                    type="button"
                    size="sm"
                    variant={status.paperWidth === w ? "default" : "outline"}
                    className="flex-1 text-xs px-2"
                    onClick={() => handlePaper(w)}
                  >
                    {w}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {/* Test Print & Last Success */}
          <div className="flex items-center justify-between pt-2 border-t">
            <span className="text-xs text-slate-500">
              {status.lastSuccessAt
                ? `Last print: ${new Date(status.lastSuccessAt).toLocaleTimeString()}`
                : "No prints yet"}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isConnected || status.isBusy}
              onClick={handleTestPrint}
            >
              Test Print
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
