import { useEffect, useState } from "react";
import { useNavigate, createFileRoute } from "@tanstack/react-router";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

const MAX_OUTCOMES = 6;
const MIN_OUTCOMES = 2;
const MIN_TITLE_LEN = 5;

function CreateMarketPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [outcomes, setOutcomes] = useState(["", ""]);
  const [closesAt, setClosesAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate({ to: "/auth/login" });
    }
  }, [isAuthenticated, authLoading, navigate]);

  if (authLoading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <p className="text-muted-foreground animate-pulse">Loading...</p>
      </div>
    );

  if (!isAuthenticated) return null;

  const addOutcome = () => {
    if (outcomes.length < MAX_OUTCOMES) {
      setOutcomes([...outcomes, ""]);
    }
  };

  const removeOutcome = (index: number) => {
    if (outcomes.length > MIN_OUTCOMES) {
      setOutcomes(outcomes.filter((_, i) => i !== index));
    }
  };

  const updateOutcome = (index: number, value: string) => {
    const updated = [...outcomes];
    updated[index] = value;
    setOutcomes(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Market title is required");
      return;
    }
    if (title.trim().length < MIN_TITLE_LEN) {
      setError(`Title must be at least ${MIN_TITLE_LEN} characters`);
      return;
    }

    const validOutcomes = outcomes.map((o) => o.trim()).filter(Boolean);
    if (validOutcomes.length < MIN_OUTCOMES) {
      setError("At least 2 outcomes are required");
      return;
    }
    if (outcomes.some((o) => !o.trim())) {
      setError("All outcome labels are required");
      return;
    }
    const seen = new Set<string>();
    for (const o of validOutcomes) {
      const key = o.toLowerCase();
      if (seen.has(key)) {
        setError("Duplicate outcome labels are not allowed");
        return;
      }
      seen.add(key);
    }

    try {
      setIsSubmitting(true);
      const market = await api.createMarket(
        title.trim(),
        description.trim(),
        validOutcomes,
        closesAt || undefined,
      );
      navigate({ to: `/markets/${market.id}` });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create market");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-2xl mx-auto">
        <Card>
          <CardHeader className="space-y-2">
            <CardTitle className="text-3xl">Create a Market</CardTitle>
            <CardDescription>
              Set up a new prediction market and define the outcomes
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="title">Market Title</Label>
                <Input
                  id="title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Will Bitcoin reach $100k by end of 2025?"
                  disabled={isSubmitting}
                />
                <p className="text-xs text-muted-foreground">Minimum {MIN_TITLE_LEN} characters</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description (Optional)</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide more context about this market..."
                  disabled={isSubmitting}
                  rows={4}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="closesAt">Closing Date (Optional)</Label>
                <Input
                  id="closesAt"
                  type="datetime-local"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                  min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
                  disabled={isSubmitting}
                />
                <p className="text-xs text-muted-foreground">
                  After this date, new bets will no longer be accepted. Leave empty for no deadline.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Outcomes ({outcomes.length}/{MAX_OUTCOMES})</Label>
                </div>
                {outcomes.map((outcome, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      type="text"
                      value={outcome}
                      onChange={(e) => updateOutcome(index, e.target.value)}
                      placeholder={`Outcome ${index + 1}`}
                      disabled={isSubmitting}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => removeOutcome(index)}
                      disabled={isSubmitting || outcomes.length <= MIN_OUTCOMES}
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30 disabled:opacity-30"
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={addOutcome}
                  disabled={isSubmitting || outcomes.length >= MAX_OUTCOMES}
                  className="w-full"
                >
                  {outcomes.length >= MAX_OUTCOMES
                    ? `Maximum ${MAX_OUTCOMES} outcomes reached`
                    : "+ Add Outcome"}
                </Button>
              </div>

              {error && (
                <div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="flex gap-4">
                <Button type="submit" className="flex-1" disabled={isSubmitting}>
                  {isSubmitting ? "Creating..." : "Create Market"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => navigate({ to: "/" })}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/markets/new")({
  component: CreateMarketPage,
});
