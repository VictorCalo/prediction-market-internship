/**
 * Calculate implied probability (odds) for an outcome based on the pari-mutuel model.
 * Odds = (amount bet on this outcome / total pool) × 100.
 * Returns a percentage (0–100) rounded to 2 decimal places.
 */
export function calculateOutcomeOdds(outcomeBets: number, totalBets: number): number {
  if (totalBets === 0) return 0;
  return Number(((outcomeBets / totalBets) * 100).toFixed(2));
}
