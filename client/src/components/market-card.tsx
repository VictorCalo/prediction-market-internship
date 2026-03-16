import { useState } from "react";
import { Market, User, UserBet, api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "@tanstack/react-router";
import { ConfirmDialog } from "@/components/confirm-dialog";

interface MarketCardProps {
  market: Market;
  currentUser?: User | null;
  onAdminAction?: () => void;
}

// Inline summary of the current user's bet result on a resolved or archived market
function UserBetSummary({ bet }: { bet: UserBet }) {
  const styles: Record<string, string> = {
    won: "bg-green-50 border-green-200 text-green-800",
    lost: "bg-red-50 border-red-200 text-red-800",
    refunded: "bg-gray-50 border-gray-200 text-gray-700",
    pending: "bg-yellow-50 border-yellow-200 text-yellow-800",
  };
  const labels: Record<string, string> = {
    won: "Won",
    lost: "Lost",
    refunded: "Refunded",
    pending: "Pending",
  };
  return (
    <div className={`rounded-md border px-3 py-2 text-xs space-y-0.5 ${styles[bet.result]}`}>
      <div className="flex justify-between">
        <span className="font-medium">Your bet: {bet.outcomeTitle}</span>
        <span className="font-bold">{labels[bet.result]}</span>
      </div>
      <div className="flex justify-between text-xs opacity-80">
        <span>Staked: ${bet.amount.toFixed(2)}</span>
        {bet.payout !== null && (
          <span>Payout: ${bet.payout.toFixed(2)}</span>
        )}
      </div>
    </div>
  );
}

export function StatusBadge({ status, size = "sm" }: { status: string; size?: "sm" | "md" }) {
  const variants: Record<string, string> = {
    active: "bg-green-100 text-green-800 border-green-200",
    resolved: "bg-blue-100 text-blue-800 border-blue-200",
    archived: "bg-gray-100 text-gray-700 border-gray-200",
  };
  const labels: Record<string, string> = {
    active: "Active",
    resolved: "Resolved",
    archived: "Archived",
  };
  const sizeClass = size === "md" ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex items-center rounded-full font-medium border ${sizeClass} ${variants[status] ?? variants.archived}`}
    >
      {labels[status] ?? status}
    </span>
  );
}

export function ClosingDateBadge({ closesAt, status }: { closesAt?: string | null; status: string }) {
  if (!closesAt || status !== "active") return null;
  const date = new Date(closesAt);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isPast = diffMs < 0;

  const label = isPast
    ? "Closed"
    : diffDays <= 7
      ? `Closes in ${diffDays}d`
      : `Closes ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

  const style = isPast
    ? "text-gray-500"
    : diffDays <= 3
      ? "text-red-600 font-semibold"
      : diffDays <= 7
        ? "text-orange-500 font-medium"
        : "text-muted-foreground";

  return <span className={`text-xs ${style}`}>🕐 {label}</span>;
}

function formatRelativeDate(dateStr: string): string {
  const now = Date.now();
  const date = new Date(dateStr).getTime();
  const seconds = Math.floor((now - date) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function MarketCard({ market, currentUser, onAdminAction }: MarketCardProps) {
  const navigate = useNavigate();
  const [showResolveDialog, setShowResolveDialog] = useState(false);
  const [showArchiveDialog, setShowArchiveDialog] = useState(false);
  const [selectedWinnerId, setSelectedWinnerId] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const handleResolve = async () => {
    if (!selectedWinnerId) return;
    setIsProcessing(true);
    setAdminError(null);
    try {
      await api.resolveMarket(market.id, selectedWinnerId);
      onAdminAction?.();
      setShowResolveDialog(false);
      setSelectedWinnerId(null);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to resolve market");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleArchive = async () => {
    setIsProcessing(true);
    setAdminError(null);
    try {
      await api.archiveMarket(market.id);
      onAdminAction?.();
      setShowArchiveDialog(false);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to archive market");
    } finally {
      setIsProcessing(false);
    }
  };


  return (
    <>
      <Card className="flex flex-col h-full hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer group">
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-base leading-tight">{market.title}</CardTitle>
              <CardDescription className="mt-1 space-y-0.5">
                <span>{market.creator || "Unknown"}</span>
                <span>·</span>
                {market.createdAt && (
                  <>
                    <span title={new Date(market.createdAt).toLocaleString()}>{formatRelativeDate(market.createdAt)}</span>
                    <span>·</span>
                  </>
                )}
                <span>{market.participants} participant{market.participants !== 1 ? "s" : ""}</span>
                <ClosingDateBadge closesAt={market.closesAt} status={market.status} />
              </CardDescription>
            </div>
            <StatusBadge status={market.status} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4 flex-1 flex flex-col">
          {/* Outcomes with odds bars */}
          <div className="space-y-2 flex-1">
            {market.outcomes.map((outcome) => {
              const isWinner = market.resolvedOutcomeId === outcome.id;
              return (
                <div key={outcome.id} className={`space-y-1 ${isWinner ? "ring-1 ring-green-400 rounded-md p-1" : ""}`}>
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium flex items-center gap-1">
                      {isWinner && <span className="text-green-600">✓</span>}
                      {outcome.title}
                    </span>
                    <span className="font-bold text-blue-600">{outcome.odds}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isWinner ? "bg-gradient-to-r from-green-400 to-emerald-500" : "bg-gradient-to-r from-blue-400 to-indigo-500"
                      }`}
                      style={{ width: `${market.totalMarketBets > 0 ? outcome.odds : (100 / market.outcomes.length)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">${outcome.totalBets.toFixed(2)}</p>
                </div>
              );
            })}
          </div>

          {market.userBet && <UserBetSummary bet={market.userBet} />}

          <div className="p-2 rounded-md border border-primary/20 bg-primary/5 flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Total pool</span>
            <span className="font-bold text-primary">${market.totalMarketBets.toFixed(2)}</span>
          </div>

          {/* Admin error */}
          {adminError && (
            <p className="text-xs text-destructive">{adminError}</p>
          )}

          {/* Admin buttons */}
          {currentUser?.role === "admin" && market.status === "active" && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-blue-600 border-blue-200 hover:bg-blue-50"
                onClick={() => setShowResolveDialog(true)}
                disabled={isProcessing}
              >
                Resolve
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 text-gray-600 border-gray-200 hover:bg-gray-50"
                onClick={() => setShowArchiveDialog(true)}
                disabled={isProcessing}
              >
                Archive
              </Button>
            </div>
          )}

          {/* Action button */}
          <Button
            className="w-full"
            variant={market.status === "active" ? "default" : "outline"}
            onClick={() => navigate({ to: `/markets/${market.id}` })}
          >
            {market.status === "active" ? "Place Bet" : "View Results"}
          </Button>
        </CardContent>
      </Card>

      {/* Resolve Dialog */}
      <ConfirmDialog
        open={showResolveDialog}
        title="Resolve Market"
        description={`Select the winning outcome for "${market.title}". This action cannot be undone and will distribute payouts.`}
        confirmLabel={isProcessing ? "Resolving..." : "Resolve Market"}
        onConfirm={handleResolve}
        onCancel={() => { setShowResolveDialog(false); setSelectedWinnerId(null); }}
      >
        <div className="space-y-2 py-2">
          {market.outcomes.map((outcome) => (
            <label
              key={outcome.id}
              className={`flex items-center gap-3 p-3 rounded-md border cursor-pointer transition-colors ${selectedWinnerId === outcome.id ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:bg-gray-50"}`}
            >
              <input
                type="radio"
                name="winner"
                value={outcome.id}
                checked={selectedWinnerId === outcome.id}
                onChange={() => setSelectedWinnerId(outcome.id)}
                className="text-blue-600"
              />
              <span className="font-medium">{outcome.title}</span>
              <span className="ml-auto text-sm text-muted-foreground">{outcome.odds}%</span>
            </label>
          ))}
        </div>
      </ConfirmDialog>

      {/* Archive Dialog */}
      <ConfirmDialog
        open={showArchiveDialog}
        title="Archive Market"
        description={`Are you sure you want to archive "${market.title}"? All pending bets will be fully refunded. This cannot be undone.`}
        confirmLabel={isProcessing ? "Archiving..." : "Archive Market"}
        onConfirm={handleArchive}
        onCancel={() => setShowArchiveDialog(false)}
      />
    </>
  );
}
