import { Database } from "bun:sqlite";

const db = new Database("database.sqlite");
db.run("PRAGMA foreign_keys = ON");

console.log("=== T13.4: Money conservation ===");
const numUsers = (db.query("SELECT COUNT(*) as cnt FROM users").all() as any[])[0].cnt;
const totalBalance = (db.query("SELECT SUM(balance) as total FROM users").all() as any[])[0].total;
const pendingBets = (db.query("SELECT COALESCE(SUM(amount), 0) as total FROM bets WHERE payout IS NULL").all() as any[])[0].total;
const expected = numUsers * 1000 - pendingBets;
const diff = Math.abs(totalBalance - expected);
console.log(`  Users: ${numUsers}, Starting total: $${numUsers * 1000}`);
console.log(`  Current balance sum: $${totalBalance}`);
console.log(`  Pending bets (payout=null): $${pendingBets}`);
console.log(`  Expected balance: $${expected}`);
console.log(`  Diff: $${diff.toFixed(2)}`);
console.log(`  Result: ${diff < 0.01 ? "✅ PASS" : "❌ FAIL - discrepanta detectata"}`);

console.log("\n=== T13.4: Negative balances (0 rows expected) ===");
const negBalances = db.query("SELECT username, balance FROM users WHERE balance < 0").all();
console.log(negBalances.length === 0 ? "  ✅ PASS - no negative balances" : `  ❌ FAIL: ${JSON.stringify(negBalances)}`);

console.log("\n=== T13.4: Resolved without resolvedOutcomeId (0 rows expected) ===");
const badResolved = db.query("SELECT id, title FROM markets WHERE status = 'resolved' AND resolved_outcome_id IS NULL").all();
console.log(badResolved.length === 0 ? "  ✅ PASS" : `  ❌ FAIL: ${JSON.stringify(badResolved)}`);

console.log("\n=== T13.4: Bets without valid market (0 rows expected) ===");
const orphanBets = db.query("SELECT b.id FROM bets b LEFT JOIN markets m ON b.market_id = m.id WHERE m.id IS NULL").all();
console.log(orphanBets.length === 0 ? "  ✅ PASS" : `  ❌ FAIL: ${JSON.stringify(orphanBets)}`);

console.log("\n=== T13.4: Winning bets without payout (0 rows expected) ===");
const unpaidWins = db.query(`
  SELECT b.id FROM bets b
  JOIN markets m ON b.market_id = m.id
  WHERE m.status = 'resolved'
    AND b.outcome_id = m.resolved_outcome_id
    AND (b.payout IS NULL OR b.payout = 0)
`).all();
console.log(unpaidWins.length === 0 ? "  ✅ PASS" : `  ❌ FAIL (check edge case - may be no-winner scenario): ${JSON.stringify(unpaidWins)}`);

console.log("\n=== T13.3: FK Constraints ===");
try {
  db.run(`INSERT INTO bets (user_id, market_id, outcome_id, amount, created_at) VALUES (1, 99999, 1, 10, ${Date.now()})`);
  console.log("  ❌ FAIL T13.3a: FK did not block insert");
} catch {
  console.log("  ✅ PASS T13.3a: FK market_id correctly rejected");
}

try {
  db.run(`INSERT INTO bets (user_id, market_id, outcome_id, amount, created_at) VALUES (1, 7, 99999, 10, ${Date.now()})`);
  console.log("  ❌ FAIL T13.3b: FK did not block insert");
} catch {
  console.log("  ✅ PASS T13.3b: FK outcome_id correctly rejected");
}
