import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Gift, Search, CheckCircle2, Calculator, Sparkles, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/pos/kit";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useDB, update } from "@/lib/store";

const formatINR = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const Route = createFileRoute("/discount-calculator")({
  component: DiscountCalculatorPage,
});

const DEFAULT_THRESHOLD = 5000;
const DEFAULT_REWARD = 50;

function DiscountCalculatorPage() {
  const db = useDB((d) => d);
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [threshold, setThreshold] = useState<number>(DEFAULT_THRESHOLD);
  const [rewardPerMilestone, setRewardPerMilestone] = useState<number>(DEFAULT_REWARD);
  const [quickAmount, setQuickAmount] = useState<string>("");

  // Aggregate total spend per customer (keyed by phone if present, else name)
  const customerSummaries = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; phone: string; totalSpend: number; billCount: number }
    >();

    for (const c of db.customers) {
      const key = (c.phone || c.name).trim();
      if (!key) continue;
      map.set(key, {
        key,
        name: c.name,
        phone: c.phone || "",
        totalSpend: 0,
        billCount: 0,
      });
    }

    for (const s of db.sales) {
      if (s.status === "refunded") continue;
      const key = (s.customerPhone || s.customerName || "Walk-in").trim();
      if (key === "Walk-in") continue;
      const existing = map.get(key);
      if (existing) {
        existing.totalSpend += s.total;
        existing.billCount += 1;
      } else {
        map.set(key, {
          key,
          name: s.customerName || key,
          phone: s.customerPhone || "",
          totalSpend: s.total,
          billCount: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalSpend - a.totalSpend);
  }, [db.customers, db.sales]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customerSummaries;
    return customerSummaries.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customerSummaries, search]);

  const activeCustomer = useMemo(
    () => customerSummaries.find((c) => c.key === selectedKey) ?? filteredCustomers[0] ?? null,
    [customerSummaries, filteredCustomers, selectedKey]
  );

  const safeThreshold = Math.max(1, threshold || DEFAULT_THRESHOLD);
  const safeReward = Math.max(1, rewardPerMilestone || DEFAULT_REWARD);

  const calcForSpend = (spend: number, redeemed: number) => {
    const milestones = Math.floor(spend / safeThreshold);
    const totalEarned = milestones * safeReward;
    const available = Math.max(0, totalEarned - redeemed);
    const remainder = spend % safeThreshold;
    const neededForNext = safeThreshold - remainder;
    const progressPct = Math.min(100, Math.round((remainder / safeThreshold) * 100));
    return { milestones, totalEarned, available, neededForNext, progressPct };
  };

  const handleRedeem = (customerKey: string, amount: number, mode: "discount" | "item") => {
    if (amount <= 0) return;
    update((d) => {
      const prev = d.redeemedRewards?.[customerKey] ?? 0;
      return {
        ...d,
        redeemedRewards: {
          ...(d.redeemedRewards ?? {}),
          [customerKey]: prev + amount,
        },
      };
    });
    toast.success(
      mode === "discount"
        ? `Applied ${formatINR(amount)} loyalty discount for customer!`
        : `Redeemed ${formatINR(amount)} for a free item!`
    );
  };

  const handleResetRedemption = (customerKey: string) => {
    update((d) => {
      const next = { ...(d.redeemedRewards ?? {}) };
      delete next[customerKey];
      return { ...d, redeemedRewards: next };
    });
    toast.info("Reset redeemed points for this customer.");
  };

  const quickSpend = Number(quickAmount) || 0;
  const quickCalc = calcForSpend(quickSpend, 0);

  return (
      <div className="space-y-6">
        <PageHeader
          title="Discount Calculator"
          subtitle="Supermarket-style loyalty points: earn ₹50 off or a ₹50 item for every ₹5,000 spent over time."
        />

        {/* Rule Configuration + Quick Calculator */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Sparkles className="h-4 w-4 text-primary" />
              Loyalty Rule Settings
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">Spend Milestone (₹)</label>
                <Input
                  type="number"
                  min={100}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Reward / Offer (₹)</label>
                <Input
                  type="number"
                  min={1}
                  value={rewardPerMilestone}
                  onChange={(e) => setRewardPerMilestone(Number(e.target.value))}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Every <strong>{formatINR(safeThreshold)}</strong> in total purchases earns{" "}
              <strong>{formatINR(safeReward)}</strong> (discount or free item).
            </p>
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Calculator className="h-4 w-4 text-primary" />
              Quick Bill Checker
            </div>
            <div className="flex items-center gap-3">
              <Input
                type="number"
                placeholder="Enter total spend (e.g. 5200)"
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between text-sm pt-1">
              <span className="text-muted-foreground">
                Milestones: <strong>{quickCalc.milestones}</strong>
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Eligible Offer: {formatINR(quickCalc.totalEarned)}
              </span>
            </div>
          </Card>
        </div>

        {/* Customer Loyalty Lookup */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-4 space-y-3 lg:col-span-1">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search customer name or phone..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="max-h-[420px] overflow-y-auto divide-y">
              {filteredCustomers.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No customers found.</p>
              ) : (
                filteredCustomers.map((c) => {
                  const redeemed = db.redeemedRewards?.[c.key] ?? 0;
                  const { available } = calcForSpend(c.totalSpend, redeemed);
                  const isSelected = activeCustomer?.key === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setSelectedKey(c.key)}
                      className={`w-full text-left px-3 py-2.5 transition-colors flex items-center justify-between ${
                        isSelected ? "bg-primary/10 text-primary" : "hover:bg-muted/60"
                      }`}
                    >
                      <div>
                        <div className="font-medium text-sm">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.phone || "No phone"} • {c.billCount} bills
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold">{formatINR(c.totalSpend)}</div>
                        {available > 0 && (
                          <span className="inline-block text-[11px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            {formatINR(available)} off
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-2 flex flex-col justify-between space-y-5">
            {activeCustomer ? (
              (() => {
                const redeemed = db.redeemedRewards?.[activeCustomer.key] ?? 0;
                const { milestones, totalEarned, available, neededForNext, progressPct } =
                  calcForSpend(activeCustomer.totalSpend, redeemed);

                return (
                  <>
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-xl font-bold">{activeCustomer.name}</h2>
                          <p className="text-sm text-muted-foreground">
                            {activeCustomer.phone || "No phone"} • {activeCustomer.billCount}{" "}
                            completed bills
                          </p>
                        </div>
                        {redeemed > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleResetRedemption(activeCustomer.key)}
                          >
                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                            Reset Redeemed
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-lg border p-3">
                          <div className="text-xs text-muted-foreground">Total Spend</div>
                          <div className="text-lg font-bold">
                            {formatINR(activeCustomer.totalSpend)}
                          </div>
                        </div>
                        <div className="rounded-lg border p-3">
                          <div className="text-xs text-muted-foreground">Milestones</div>
                          <div className="text-lg font-bold">{milestones}</div>
                        </div>
                        <div className="rounded-lg border p-3">
                          <div className="text-xs text-muted-foreground">Total Earned</div>
                          <div className="text-lg font-bold">{formatINR(totalEarned)}</div>
                        </div>
                        <div className="rounded-lg border p-3 bg-emerald-500/10 border-emerald-500/30">
                          <div className="text-xs text-emerald-700 dark:text-emerald-300">
                            Available Offer
                          </div>
                          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {formatINR(available)}
                          </div>
                        </div>
                      </div>

                      {/* Progress to next milestone */}
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Progress to next {formatINR(safeReward)} reward</span>
                          <span>
                            {formatINR(neededForNext)} more to reach next {formatINR(safeThreshold)}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
                      <Button
                        disabled={available < safeReward}
                        onClick={() => handleRedeem(activeCustomer.key, safeReward, "discount")}
                      >
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Apply {formatINR(safeReward)} Discount
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={available < safeReward}
                        onClick={() => handleRedeem(activeCustomer.key, safeReward, "item")}
                      >
                        <Gift className="h-4 w-4 mr-2" />
                        Redeem {formatINR(safeReward)} Free Item
                      </Button>
                      {available < safeReward && (
                        <span className="text-xs text-muted-foreground">
                          Needs {formatINR(neededForNext)} more in purchases to unlock{" "}
                          {formatINR(safeReward)}.
                        </span>
                      )}
                    </div>
                  </>
                );
              })()
            ) : (
              <p className="text-sm text-muted-foreground text-center py-12">
                Select a customer to view their loyalty points and available discount.
              </p>
            )}
          </Card>
        </div>
      </div>
  );
}
