# Prediction Markets — Test Plan

> **Author:** Victor
> **Created:** 2026-03-10
> **Type:** Manual functional test plan
> **Companion docs:** [implementation-plan.md](./implementation-plan.md) | [architecture.md](./architecture.md)

---

## Cum se folosește acest document

- Testele sunt **ordonate pe faze** — fiecare secțiune corespunde unui Phase Gate din `implementation-plan.md`
- Fiecare test are un **ID unic**, **precondițe**, **pași** și **rezultat așteptat**
- Marchează fiecare test: ✅ Pass | ❌ Fail | ⚠️ Partial
- La eșec: notează rezultatul actual și fișierul/linia suspectă
- **Nu avansa la faza următoare dacă vreun test din Phase Gate-ul curent eșuează**

---

## Tabel de referință Phase Gate → Secțiuni de teste

| Phase Gate | Faza | Secțiuni de testat | T-IDs de rulat |
|---|---|---|---|
| **Gate 1** | Fundație | — | Comenzi bash directe (în implementation-plan.md) |
| **Gate 2** | Auth | §1 | T1.1–T1.9 |
| **Gate 3** | Markets CRUD | §2, §3, §4 | T2.1–T2.7, T3.1–T3.4, T4.1 |
| **Gate 4** | Betting | §4(T4.2), §5 | T4.2, T5.1–T5.6, T13.1 |
| **Gate 5** | Admin | §6 | T6.1–T6.8, T12.8, T13.2 |
| **Gate 6** | Profile + Leaderboard | §7, §8 | T7.1–T7.4, T8.1–T8.4, T12.7 |
| **Gate 7** | Polish + Real-time | §9 | T9.1–T9.6, T2.5 |
| **Gate 8** | Seed + README | §10 | T10.1–T10.7 |
| **Gate 9** | API Keys (bonus) | §11 | T11.1–T11.6 |
| **Gate 10** | Final | §12, §13, §14 | T12.1–T12.8, T13.1–T13.4, Checklist |

---

## Configurare mediu de test

### Modul A — Development (Fazele 2–7, fără seed)

```bash
# Terminal 1 — backend
cd server
bun run db:migrate
# Nota: bun run db:seed devine disponibil după Faza 8.
# Fazele 2–7: creează datele (admin/alice/bob + o piață) manual via UI sau API.
bun run dev           # :4001

# Terminal 2 — frontend
cd client
bun run dev           # :3000
```

**Conturi disponibile după `seed:dev`:**

| Username | Password | Rol | Balanță |
|---|---|---|---|
| admin | admin123 | admin | $1000.00 |
| alice | alice123 | user | $900.00 (a plasat $100 pe Yes) |
| bob | bob123 | user | $700.00 (a plasat $300 pe No) |

> ⚠️ Testele care spun **„(Post-seed)"** necesită Modul B. În Modul A, creează datele manual urmând instrucțiunile din precondițiile alternative.

---

### Modul B — Demo complet (Faza 8+, cu seed complet)

```bash
# Terminal 1 — backend
cd server
bun run db:migrate
bun run db:seed       # seed complet cu demo data
bun run dev

# Terminal 2 — frontend
cd client
bun run dev

# Deschide http://localhost:3000
# Folosește DevTools → Network pentru a inspecta API calls
```

**Conturi disponibile după `seed`:**

| Username | Password | Rol | Balanță | Total Winnings |
|---|---|---|---|---|
| admin | admin123 | admin | ~$1000 | $0 |
| alice | alice123 | user | ~$1431 | ~$400 |
| bob | bob123 | user | ~$1044 | ~$50 |
| carol | carol123 | user | ~$950 | $0 |

---

## Section 1 — Authentication
**Phase Gate: 2**

### T1.1 — Register: Happy Path
**Precondition:** Nelogat. Navighează la `/auth/login`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click tab "Register" | Apare formularul cu câmpurile username, email, password, confirm password |
| 2 | Completează: username=`testuser`, email=`testuser@example.com`, password=`test123`, confirm=`test123` | Câmpurile acceptă input |
| 3 | Click "Register" | Request trimis; redirect la `/` (dashboard) |
| 4 | Verifică navbar | Afișează `testuser` și balanță `$1000.00` |
| 5 | DevTools → Application → Local Storage | Cheia `auth_token` există cu valoarea JWT |

---

### T1.2 — Register: Username Duplicat
**Precondition:** Nelogat. Username `alice` există deja.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Încearcă să înregistrezi cu username `alice` | Mesaj de eroare: "Username already taken" |
| 2 | Formularul rămâne vizibil | Fără redirect; utilizatorul poate corecta |

---

### T1.3 — Register: Validare Client-Side
**Precondition:** Nelogat, pe tab Register.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Submit cu username gol | Eroare client-side — zero API calls (verifică Network tab) |
| 2 | Submit cu username `ab` (2 chars) | Eroare: "Username must be at least 3 characters" |
| 3 | Submit cu parolă `123` (5 chars) | Eroare: "Password must be at least 6 characters" |
| 4 | password=`test123`, confirm=`diferit` | Eroare: "Passwords do not match" |
| 5 | Corectează tot, submit | Succes |

---

### T1.4 — Login: Happy Path
**Precondition:** Nelogat. (Modul A: înregistrează manual un cont `alice` cu email `alice@example.com`; sau, dacă seed-ul e disponibil post-Faza-8, folosește direct `alice@example.com/alice123`.)

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Completează email=`alice@example.com`, password=`alice123` | Câmpurile acceptă input |
| 2 | Click "Log In" | Redirect la `/` |
| 3 | Navbar | Afișează `alice` și balanța corectă |

---

### T1.5 — Login: Parolă Greșită
**Precondition:** Nelogat.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | email=`alice@example.com`, password=`wrongpassword` | — |
| 2 | Click "Log In" | Eroare: "Invalid credentials"; fără redirect |
| 3 | Retry cu parola corectă | Succes |

---

### T1.6 — Login: User Inexistent
**Precondition:** Nelogat.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | email=`nobody@example.com`, password=`anything` | — |
| 2 | Click "Log In" | Mesaj de eroare; fără redirect |

---

### T1.7 — Logout
**Precondition:** Logat ca `alice`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click "Logout" în navbar | Redirect la `/auth/login` |
| 2 | DevTools → Application → Local Storage | Cheia `auth_token` nu mai există |
| 3 | Navighează manual la `/` | Redirect înapoi la `/auth/login` |

---

### T1.8 — Rute Protejate: Acces Neautentificat
**Precondition:** Nelogat (șterge `auth_token` din localStorage dacă e necesar).

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la `http://localhost:3000/` | Redirect la `/auth/login` |
| 2 | Navighează la `/markets/new` | Redirect la `/auth/login` |
| 3 | Navighează la `/profile` | Redirect la `/auth/login` |
| 4 | Navighează la `/leaderboard` | Pagina se încarcă (rută publică) |

---

### T1.9 — Persistență Sesiune
**Precondition:** Logat ca `alice`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Închide tab-ul browserului | — |
| 2 | Deschide tab nou la `http://localhost:3000/` | Încă logat ca alice; dashboard-ul se încarcă fără redirect |

---

## Section 2 — Dashboard
**Phase Gate: 3**

### T2.1 — Dashboard: Carduri de Piețe
**Precondition:** Logat ca `alice`. Navigează la `/`.
*Modul A: Creează manual 3 piețe active cu bets înainte de test. Modul B: seed data disponibilă.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Observă pagina | Header "Markets" + "Welcome back, alice!" |
| 2 | Carduri vizibile | Cel puțin 3 carduri de piețe active |
| 3 | Fiecare card arată | Titlu, "By: username", outcome labels cu procente, total pool, buton "Place Bet" |
| 4 | Badge status | Fiecare piață activă are badge negru "Active" |

---

### T2.2 — Tab Filtrare
**Precondition:** Logat, pe Dashboard.
*Modul A la Gate 3: tab-urile Resolved și Archived vor fi goale (nicio piață rezolvată/arhivată încă). Testează că tab switching funcționează și că empty state apare. Testul complet cu carduri resolved se face la Gate 5+ după ce admin rezolvă o piață.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click tab "Resolved Markets" | Numai piețe rezolvate (sau empty state dacă nu există) |
| 2 | Dacă există carduri resolved (Gate 5+) | Outcome câștigător evidențiat; fără buton "Place Bet" |
| 3 | Click tab "Archived" | Numai piețe arhivate (sau empty state) |
| 4 | Click tab "Active Markets" | Revenire la piețe active |

---

### T2.3 — Sortare
**Precondition:** Logat, pe Dashboard, tab "Active Markets".

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Selectează "Total Pool Size" din dropdown | Piețele se reordonează — cel mai mare pool primul |
| 2 | Selectează "Number of Participants" | Reordonare după număr participanți |
| 3 | Selectează "Date Created" | Reordonare după dată creare (cel mai nou primul) |
| 4 | Verifică Network tab | Fiecare schimbare triggerează `GET /api/markets?sort=pool` etc. |

---

### T2.4 — Pagination (necesită 21+ piețe)
**Precondition:** 21+ piețe active. *Modul A: creează manual. Modul B: dacă seed are 21+.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Observă pagination la bază | "← Previous  Page 1 of X  Next →" |
| 2 | Buton "Previous" | Disabled (gri) pe pagina 1 |
| 3 | Click "Next →" | Pagina 2 se încarcă; piețe diferite |
| 4 | "Previous" pe pagina 2 | Enabled; click întoarce la pagina 1 |
| 5 | Ultima pagină "Next →" | Disabled |

---

### T2.5 — Real-Time: Odds Update
**Phase Gate: 7** *(testat complet la Phase Gate 7, dar notabil și în Gate 3)*
**Precondition:** Logat ca `alice` în Tab 1; logat ca `bob` în Tab 2 (incognito). Ambii pe Dashboard.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Notează odds curente pe o piață activă în Tab 1 | Notează Yes% și No% |
| 2 | Tab 2 (bob): plasează un pariu de $100 pe "Yes" | Pariul plasat cu succes |
| 3 | Așteaptă 5 secunde în Tab 1 | Odds se actualizează automat fără refresh |
| 4 | Yes% în Tab 1 | A crescut; total pool a crescut |

---

### T2.6 — Buton Create Market
**Precondition:** Logat ca `alice`, pe Dashboard.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click "Create Market" | Navighează la `/markets/new` |

---

### T2.7 — Empty State
**Precondition:** Nu există piețe în tab-ul selectat.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la un tab fără piețe | Mesaj de empty state afișat |
| 2 | Mesajul este prietenos | Nu pagină goală sau eroare raw |

---

## Section 3 — Create Market
**Phase Gate: 3**

### T3.1 — Creare Piață: Happy Path
**Precondition:** Logat, navighează la `/markets/new`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Completează titlu: `Will the next iPhone have USB-C?` | Câmpul acceptă input |
| 2 | Outcome 1: `Yes` | — |
| 3 | Outcome 2: `No` | — |
| 4 | Click "Add Outcome" | Al 3-lea câmp apare |
| 5 | Outcome 3: `Maybe` | — |
| 6 | Click "Create Market" | Redirect la `/`; noua piață vizibilă în Active Markets |
| 7 | Verifică cardul | Titlu, "Yes", "No", "Maybe" cu 0% fiecare, $0.00 total |

---

### T3.2 — Creare Piață: Validare Client-Side
**Precondition:** Pe `/markets/new`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Submit cu titlu gol | Eroare client-side; zero API calls |
| 2 | Submit cu titlu < 5 chars: `Hi` | Eroare despre lungime minimă |
| 3 | Șterge un outcome (rămân numai 1) | Butonul de Remove pe penultimul outcome este disabled |
| 4 | Lasă un outcome gol, submit | Eroare: "All outcome labels are required" |
| 5 | Corectează tot, submit | Succes |

---

### T3.3 — Creare Piață: Maximum Outcomes
**Precondition:** Pe `/markets/new`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click "Add Outcome" repetat | Butonul devine disabled după 6 outcomes |
| 2 | Verifică 6 câmpuri vizibile | Nu se mai pot adăuga |
| 3 | Elimină un outcome | Butonul se reactivează |

---

### T3.4 — Buton Cancel
**Precondition:** Pe `/markets/new`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Completează câteva câmpuri | — |
| 2 | Click "Cancel" | Redirect la `/` fără salvare |

---

## Section 4 — Market Detail (Display)
**Phase Gate: 3** *(T4.1 se testează la Gate 3; T4.2 se testează la Gate 4 după ce betting funcționează)*

### T4.1 — Market Detail: Pagina se Încarcă
**Precondition:** Logat, Dashboard vizibil.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click pe titlul unui card sau "Place Bet" | Navighează la `/markets/:id` |
| 2 | Pagina arată | Titlu piață, badge status, "By: username", dată creare |
| 3 | Panoul stâng | Odds bars pentru fiecare outcome (la 0% dacă nu există bets încă) |
| 4 | Panoul drept | Placeholder "Betting form — available in Phase 4" sau formular complet |
| 5 | Link "← Back to Markets" | Vizibil și funcțional |

---

### T4.2 — Odds Bar: Acuratețe Matematică
**Phase Gate: 4** *(mutat la Gate 4 — necesită pariuri plasate, care devin disponibile prin formularul de bet din Faza 4)*

**Precondition:** Gate 4 complet. Pe Market Detail pentru o piață cu pools cunoscute.
*Modul A: Creează o piață nouă, plasează $400 pe Yes și $600 pe No via UI (formularul de bet e acum funcțional). Modul B (Gate 8+): "Will Bitcoin reach $200k?" din seed.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Verifică piața cu Yes pool=$400, No pool=$600 | Yes: 40.00%, No: 60.00% |
| 2 | Lățimile barelor | Yes bar ~40% lățime; No bar ~60% |
| 3 | Sumele afișate | "$400.00 total" sub Yes, "$600.00 total" sub No |

---

## Section 5 — Betting
**Phase Gate: 4**

### T5.1 — Plasare Pariu: Happy Path
**Precondition:** Logat ca un utilizator cu balanță > $50. Pe Market Detail pentru o piață activă.
*Modul A: Folosește `alice` (balanță $900 după seed:dev). Modul B: Folosește `carol` sau orice user cu balanță suficientă.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Selectează outcome "Yes" | Radio button selectat |
| 2 | Completează amount: `50` | Câmpul acceptă input |
| 3 | Balanța afișată | "Your balance: $XXX.XX" (balanța curentă a utilizatorului) |
| 4 | Click "Place Bet" | Butonul arată "Placing..." scurt, revine la normal |
| 5 | Odds bars se actualizează | Yes bar crește; total pool crește cu $50 |
| 6 | Verifică navbar | Balanța scade cu $50 (în max 5s) |
| 7 | Verifică via curl (Profile page disponibilă din Gate 6) | `curl http://localhost:4001/api/users/me/bets -H "Authorization: Bearer <TOKEN>"` → noul pariu în response |

---

### T5.2 — Pariu > Balanță: Eroare Client-Side
**Precondition:** Logat ca un utilizator cu balanță finită (Modul A: `alice` sau `bob`).

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Completează amount mai mare decât balanța (ex: `99999`) | — |
| 2 | Click "Place Bet" | Eroare client-side: "Amount exceeds your balance" — **zero API calls** |
| 3 | Completează exact balanța | Permis; submit reușește |

---

### T5.3 — Pariu cu Amount Zero sau Negativ
**Precondition:** Logat, pe Market Detail pentru o piață activă.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Amount: `0` | Eroare client-side: "Amount must be greater than 0" |
| 2 | Amount: `-10` | Același mesaj sau câmpul respinge valoarea negativă |
| 3 | Amount: `0.001` | Permis (orice > 0) |

---

### T5.4 — Pariu Fără Outcome Selectat
**Precondition:** Logat, pe Market Detail pentru o piață activă. Niciun outcome selectat.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Amount: `50`, niciun outcome selectat | — |
| 2 | Click "Place Bet" | Eroare client-side: "Please select an outcome" — zero API calls |

---

### T5.5 — Formular Bet Ascuns pe Piață Resolved/Archived
**Precondition:** Pe Market Detail pentru o piață resolved (din seed sau creată manual și rezolvată).

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la o piață resolved | Formularul de bet nu este vizibil |
| 2 | Mesaj afișat în loc | "This market has been resolved" sau similar |
| 3 | Navighează la o piață archived | Același comportament |

---

### T5.6 — Real-Time Odds pe Market Detail
**Precondition:** Tab 1: Market Detail pentru o piață activă. Tab 2: Același Market Detail, utilizator diferit.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Tab 2: plasează un pariu de $200 pe "No" | Pariu plasat |
| 2 | Așteaptă 5 secunde în Tab 1 | Odds bars se actualizează automat; bara No crește |

---

## Section 6 — Admin: Rezolvare și Arhivare Piețe
**Phase Gate: 5**

### T6.1 — Admin Vede Butoanele Resolve/Archive
**Precondition:** Logat ca `admin`. Pe Dashboard, tab Active Markets.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Observă cardurile de piețe active | Fiecare card activ are butonul "Resolve" și "Archive" |
| 2 | Delogare, reloginare ca `alice` | Cardurile arată numai "Place Bet" — fără butoane admin |

---

### T6.2 — Resolve: Dialog de Confirmare
**Precondition:** Logat ca `admin`. Există o piață activă cu bets.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click "Resolve" pe un card | Dialog de confirmare apare |
| 2 | Dialogul arată | Titlu, mesaj avertisment, selector outcome (radio/dropdown) |
| 3 | Apasă ESC | Dialogul se închide; nimic nu se execută |
| 4 | Click "Resolve" din nou | Dialogul se redeschide |
| 5 | Selectează un outcome câștigător | Radio button selectat |
| 6 | Click "Cancel" | Dialog se închide; piața rămâne activă |

---

### T6.3 — Resolve: Distribuție Payout
**Precondition:** Logat ca `admin`. Scenariul de test (crează fresh de fiecare dată, nu refolosi piețe din teste anterioare):
- Piață nouă "Test Resolution Market" cu Yes/No
- alice pariază $100 pe Yes (via UI, logged in ca alice)
- bob pariază $300 pe No (via UI, logged in ca bob)
- Total pool: $400

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Notează balanța lui alice înainte | Ex: $900 |
| 2 | Notează balanța lui bob înainte | Ex: $700 |
| 3 | Admin rezolvă cu "Yes" ca winner | Dialog confirmare → confirm |
| 4 | Cardul piețe | Badge verde "Resolved"; outcome câștigător evidențiat |
| 5 | Balanța alice (în 5s) | +$400.00 (alice a pariat $100; totalPool=$400; payout = 100/100 × 400 = $400) |
| 6 | Balanța bob | Neschimbată (a pierdut) |
| 7 | Profilul alice | Bet resolved: outcome=Yes, payout=$400.00, badge="Won" |
| 8 | Profilul bob (ca bob) | Bet resolved: outcome=No, payout=$0.00, badge="Lost" |
| 9 | Leaderboard | `total_winnings` al lui alice a crescut cu $400 |

---

### T6.4 — Resolve: Verificare Matematică Payout (Multiple Câștigători)
**Precondition:** Scenariul (piață fresh, diferită de T6.3):
- alice $100 pe Yes, bob $100 pe Yes, un al 3-lea user $200 pe No
- *Modul A: înregistrează un cont nou (ex: `testuser3`) pentru al 3-lea parior. Modul B: folosește carol.*
- Total pool: $400; Yes pool: $200; No pool: $200

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Admin rezolvă cu "Yes" | — |
| 2 | Payout alice | $100 / $200 × $400 = **$200.00** |
| 3 | Payout carol | $100 / $200 × $400 = **$200.00** |
| 4 | Payout bob | **$0.00** (pierdut) |
| 5 | Total distribuit | $200 + $200 = $400 = total pool ✓ |

---

### T6.5 — Resolve: Niciun Pariu pe Outcome Câștigător
**Precondition:** Piață cu Yes/No; toate pariurile pe "No". Admin rezolvă cu "Yes".

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Admin selectează "Yes" (nimeni nu a pariat) și confirmă | Fără crash |
| 2 | Toți pariorii | Primesc refund complet (payout = bet.amount) |
| 3 | Status piață | Resolved cu resolved_outcome_id = Yes |

---

### T6.6 — Archive: Distribuție Refund
**Precondition:** Piață **nouă** (fresh, neatinsă de testele T6.3/T6.4) cu bets.
- alice $150 pe Yes; bob $100 pe No
- *Creează o piață nouă special pentru acest test — nu refolosi piețele din T6.3 sau T6.4 care pot fi deja rezolvate.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Notează balanța alice înainte | — |
| 2 | Notează balanța bob înainte | — |
| 3 | Admin click "Archive" pe piață | Dialog de confirmare apare |
| 4 | Mesajul dialogului | Avertisment refund complet; "cannot be undone" |
| 5 | Confirmă | Status piață → "Archived" |
| 6 | Balanța alice (în 5s) | +$150.00 (refund complet) |
| 7 | Balanța bob | +$100.00 (refund complet) |
| 8 | Profilul alice | Bet arată payout=$150.00, badge="Refunded" |

---

### T6.7 — Nu se Poate Rezolva o Piață Deja Rezolvată
**Precondition:** Admin pe dashboard, piață resolved vizibilă.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Cardul piețe resolved | Fără butoane "Resolve" sau "Archive" |
| 2 | API call direct | `POST /api/admin/markets/:id/resolve` pe piață resolved → 400 |

---

### T6.8 — Non-Admin Nu Poate Accesa Endpoint-uri Admin
**Precondition:** Logat ca `alice`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | DevTools → Console | — |
| 2 | Rulează: `fetch('http://localhost:4001/api/admin/markets/1/resolve', { method:'POST', headers:{'Content-Type':'application/json', 'Authorization':'Bearer '+localStorage.getItem('auth_token')}, body:JSON.stringify({resolvedOutcomeId:1}) }).then(r=>r.json()).then(console.log)` | Response: `{ error: 'Forbidden' }` cu status 403 |

---

## Section 7 — Profil Utilizator
**Phase Gate: 6**

### T7.1 — Profil: Pagina se Încarcă
**Precondition:** Logat ca `alice`. Navighează la `/profile`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Header profil | Afișează "@alice", balanță, total winnings |
| 2 | Secțiunea Active Bets | Tabel cu pariurile active ale lui alice |
| 3 | Secțiunea Resolved Bets | Tabel cu pariurile rezolvate/arhivate |
| 4 | Coloane prezente | Market Title, Outcome, Amount, Current Odds (active) / Payout (resolved) |

---

### T7.2 — Active Bets: Odds în Real-Time
**Precondition:** Alice are pariuri active. Pe pagina de profil.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Notează odds pentru un pariu activ | Notează % curent |
| 2 | Alt tab (ca bob): plasează pariu pe același outcome | — |
| 3 | Așteaptă 5 secunde | Coloana "Current Odds" se actualizează fără refresh |

---

### T7.3 — Resolved Bets: Badges de Rezultat
**Precondition:** Alice are pariuri câștigate, pierdute și refundate.
*Modul A: Creează și rezolvă/arhivează piețe manual. Modul B: Seed data disponibilă (alice are deja bets rezolvate).*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Rând pariu câștigat | Badge verde "Won"; payout > 0 afișat |
| 2 | Rând pariu pierdut | Badge roșu "Lost"; payout = $0.00 |
| 3 | Rând pariu refundat | Badge gri "Refunded"; payout = suma originală |

---

### T7.4 — Paginare Independentă Profil
**Precondition:** Alice are 21+ pariuri active SAU 21+ pariuri resolved.
*Poate fi dificil fără seed complet — testabil garantat la Phase Gate 8.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Secțiunea Active Bets | Paginare apare dacă > 20 pariuri |
| 2 | Secțiunea Resolved Bets | Paginare separată, independentă |
| 3 | Navighează pagina 2 la Active | Paginarea din Resolved rămâne pe pagina curentă |

---

## Section 8 — Clasament (Leaderboard)
**Phase Gate: 6**

### T8.1 — Leaderboard: Ranking Corect
**Precondition:** Multipli utilizatori cu total_winnings diferite.
*Modul A: Rezolvă manual câteva piețe. Modul B: Seed data disponibilă.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la `/leaderboard` | Tabel vizibil: Rank, Username, Total Winnings |
| 2 | Primul rând | Utilizatorul cu cel mai mare total_winnings |
| 3 | Utilizatori cu $0 | Apar la final; total winnings afișat ca $0.00 |
| 4 | Rank 1, 2, 3 | Emoji-uri medalii: 🥇, 🥈, 🥉 |

---

### T8.2 — Leaderboard: Utilizatorul Curent Evidențiat
**Precondition:** Logat ca `alice`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la `/leaderboard` | Rândul lui alice are fundal distinct (albastru deschis) |

---

### T8.3 — Leaderboard se Actualizează după Rezolvare
**Precondition:** Creează și rezolvă o piață astfel încât un utilizator câștigă $500.
*Modul A: Folosește `alice` sau `bob` ca câștigător. Modul B: Folosește `carol`.*

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Înainte de rezolvare: verifică poziția lui carol | La final (total_winnings = 0) |
| 2 | Admin rezolvă piața cu carol câștigătoare | — |
| 3 | Navighează la leaderboard | Câștigătorul urcă în clasament; total_winnings = $500.00 |

---

### T8.4 — Leaderboard: Acces Public
**Precondition:** Nelogat.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la `http://localhost:5173/leaderboard` | Pagina se încarcă fără redirect la login |
| 2 | Date leaderboard vizibile | Clasamentul afișat (fără autentificare) |

---

## Section 9 — UI/UX, Polish & Responsive
**Phase Gate: 7**

### T9.1 — Loading States
*(DevTools → Network → Slow 3G pentru simulare rețea lentă)*

| Test | Cum testezi | Rezultat așteptat |
|---|---|---|
| Primul load dashboard lent | DevTools → Network → Slow 3G → refresh pagină | Spinner sau skeleton cards vizibile **înainte** de date |
| Primul load market detail lent | Slow 3G → navighează la `/markets/:id` | Spinner vizibil |
| Background poll (după primul load) | Dezactivează throttling → așteaptă 5s | **Fără** spinner/skeleton — date se actualizează silențios; UI nu se întrerupe |
| `isPending` vs `isFetching` | Verifică cod: skeleton afișat pe `isPending`, nu `isFetching` | La re-fetch-uri ulterioare UI-ul rămâne stabil |

---

### T9.2 — Error States
| Test | Rezultat așteptat |
|---|---|
| Oprește backend-ul, navighează la dashboard | Mesaj de eroare prietenos — nu ecran alb, nu crash |
| Oprește backend-ul, submit bet | Mesaj de eroare inline în formularul de bet |
| Oprește backend-ul, submit login | Mesaj de eroare în cardul de login |
| Niciun mesaj raw `[object Object]` | Niciun stack trace vizibil utilizatorului |

---

### T9.3 — Responsive Design
*(DevTools → Toggle device toolbar la fiecare breakpoint)*

| Breakpoint | Dashboard | MarketDetail | Profile | Navbar |
|---|---|---|---|---|
| 375px (mobile) | 1 coloană carduri | Panouri stacked | Scroll orizontal pe tabele | Funcțional |
| 768px (tablet) | 2 coloane | Side-by-side sau stacked | Lizibil | Link-uri complete |
| 1024px (desktop) | 3 coloane | Side-by-side | Tabel complet | Link-uri complete |

---

### T9.4 — Empty States

| Pagină/Secțiune | Stare | Mesaj așteptat |
|---|---|---|
| Dashboard — tab Archived | Fără piețe arhivate | Mesaj prietenos de empty state |
| Profile — Active Bets | Fără pariuri active | "No active bets yet" |
| Profile — Resolved Bets | Fără pariuri resolved | "No resolved bets yet" |
| Leaderboard | Toți utilizatorii la $0 | "No winners yet" sau ranks cu $0.00 |

---

### T9.5 — Balanță Navbar se Actualizează
| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Noteaza balanta curenta a lui alice in navbar | Retine suma exacta - nu hardcoda (variaza cu testele anterioare) |
| 2 | Plasează un pariu de $50 | — |
| 3 | Asteapta 5 secunde | Navbar afiseaza suma anterioara - .00 |
| 4 | Admin rezolvă piața (alice câștigă) | Balanța crește în navbar în max 5s |

---

### T9.6 — Confirmation Dialogs: Acțiuni Distructive

| Acțiune | Dialog apare? | ESC închide? | Cancel închide? | Confirm execută? |
|---|---|---|---|---|
| Admin resolve piață | Da | Da | Da | Da |
| Admin archive piață | Da | Da | Da | Da |

---

## Section 10 — Verificare Seed Data
**Phase Gate: 8**
*Această secțiune verifică că setup-ul din zero funcționează exact ca în README.*

### T10.1 — Setup from Scratch
```bash
cd server && bun install && bun run db:migrate && bun run db:seed && bun run dev &
cd ../client && bun install && bun run dev
```

| Verificare | Rezultat așteptat |
|---|---|
| `bun run db:seed` rulează fără erori | Afișează "Seed complete!" cu balanțele utilizatorilor |
| Serverul pornește | "🚀 Server running at http://0.0.0.0:4001" |
| Frontend pornește | Accesibil la http://localhost:3000 |

---

### T10.2 — Conturi Demo Funcționale
| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Login ca `alice/alice123` | Redirect la `/`; balanța corectă afișată |
| 2 | Login ca `admin/admin123` | Butoane Resolve/Archive vizibile pe carduri active |
| 3 | Login ca `bob/bob123` | Accesibil; balanța corectă |
| 4 | Login ca `carol/carol123` | Accesibil; balanța corectă |

---

### T10.3 — Piețe Active cu Date Reale
**Precondition:** Logat ca `alice`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Dashboard — tab Active | Cel puțin 3 piețe active cu bets existente |
| 2 | Odds bars pe carduri | Nu toate la 0% (există bets deja plasate) |
| 3 | Market Detail pentru o piață activă | Pool-urile sunt nenule; odds corecte |

---

### T10.4 — Piețe Resolved din Seed
| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Dashboard — tab Resolved | Cel puțin 2 piețe rezolvate vizibile |
| 2 | Fiecare card resolved | Outcome câștigător evidențiat |
| 3 | Profilul alice | Are cel puțin un pariu cu badge "Won" |

---

### T10.5 — Piețe Archived din Seed
| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Dashboard — tab Archived | Cel puțin 1 piață arhivată |
| 2 | Profilul unui utilizator care a pariat | Badge "Refunded" pe acel pariu |

---

### T10.6 — Leaderboard Post-Seed
| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Navighează la `/leaderboard` | Alice sau bob în top (au winnings > 0) |
| 2 | Total winnings | Valori non-zero pentru câștigători |

---

### T10.7 — Verificare README
```bash
# Simulează exact pașii din README, într-un folder curat
# Înlocuiește <URL_REPO> cu link-ul real al repo-ului tău
git clone <URL_REPO> test-eval
cd test-eval
cd server
bun install
bun run db:migrate
bun run db:seed
bun run dev
# (în alt terminal)
cd test-eval/client
bun install
bun run dev
```

| Verificare | Rezultat așteptat |
|---|---|
| Toți pașii din README funcționează fără erori | Da |
| Versiunea de Bun menționată corect | Da |
| Conturile demo documentate corect | Da |

---

## Section 11 — Bonus: API Keys
**Phase Gate: 9**

### T11.1 — Generare API Key
**Precondition:** Logat ca `alice`. Pe `/profile`.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Scroll la secțiunea "API Key" | "No API key generated yet" + buton "Generate API Key" |
| 2 | Click "Generate API Key" | Cheia afișată: `pm_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` |
| 3 | Mesaj avertisment | "Store this key safely — it won't be shown again" |
| 4 | Navighează departe și înapoi | Cheia nu mai este afișată (nu e persistată în UI) |

---

### T11.2 — Regenerare API Key
**Precondition:** Alice are deja o cheie generată.

| Pas | Acțiune | Rezultat așteptat |
|---|---|---|
| 1 | Click "Regenerate" | Cheie nouă generată |
| 2 | Noua cheie | Diferită de cea anterioară |
| 3 | Cheia veche nu mai funcționează | Test via curl cu cheia veche → 401 |

---

### T11.3 — Folosire Cheie API pentru List Markets
**Precondition:** Alice are cheia `pm_abc123...`.

```bash
curl http://localhost:4001/api/markets \
  -H "Authorization: Bearer pm_abc123..."
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 200 |
| Body | `{ markets: [...] }` — aceleași date ca în browser |

---

### T11.4 — Folosire Cheie API pentru Plasare Pariu
**Precondition:** Alice are cheie, market ID=1 activ, outcome ID=1 există.

```bash
curl -X POST http://localhost:4001/api/markets/1/bets \
  -H "Authorization: Bearer pm_abc123..." \
  -H "Content-Type: application/json" \
  -d '{"outcome_id": 1, "amount": 25}'
```

| Verificare | Rezultat așteptat |
|---|---|
| Response | `{ "success": true }` — status 200 |
| Balanța alice | Scade cu $25 (verifică în browser) |
| Pariuri alice | Noul pariu apare în Active Bets din profil |

---

### T11.5 — Cheie API Invalidă → 401
```bash
curl http://localhost:4001/api/markets \
  -H "Authorization: Bearer pm_INVALIDKEY"
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 401 |
| Body | `{ "error": "Unauthorized" }` |

---

### T11.6 — Nu se Poate Genera Cheie API via Bearer Auth
**Precondition:** Alice are o cheie API validă.

```bash
curl -X POST http://localhost:4001/api/users/me/api-key \
  -H "Authorization: Bearer pm_abc123..."
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 401 |
| Body | `{ "error": "Unauthorized" }` (endpoint acceptă numai JWT browser login — nu API key Bearer) |

---

## Section 12 — API Contract Tests
**Referință:** Utilizat ca suport de-a lungul tuturor fazelor. Rulează după ce backend-ul e activ.

### T12.1 — GET /api/markets: Parametri Default
```bash
curl http://localhost:4001/api/markets
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 200 |
| Body conține `markets[]` | Da |
| Body conține `total`, `page`, `totalPages` | Da |
| Filtrare default | Numai piețe `active` |
| Sortare default | Descendent după `created_at` |
| Max items | ≤ 20 |
| Fiecare piață are `outcomes[]` | Da |
| Fiecare piață are `totalPool` | Da (număr) |
| Fiecare piață are `participants` | Da (număr) |
| Fiecare piață are `createdBy.username` | Da |

---

### T12.2 — GET /api/markets: Toți Query Params
```bash
curl "http://localhost:4001/api/markets?status=resolved&sort=pool&order=asc&page=1"
```

| Verificare | Rezultat așteptat |
|---|---|
| Numai piețe resolved | Da |
| Ordonate după pool ascending | Da (cel mai mic pool primul) |

---

### T12.3 — GET /api/markets/:id: ID Valid
```bash
curl http://localhost:4001/api/markets/1
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 200 |
| Obiect market complet | Da |
| Array `outcomes` cu valori `pool` | Da |
| `totalPool` | Suma tuturor pool-urilor de outcomes |
| `participants` | Număr distinct de pariori |

---

### T12.4 — GET /api/markets/:id: ID Invalid
```bash
curl http://localhost:4001/api/markets/99999
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 404 |
| Body | `{ "error": "..." }` |

---

### T12.5 — POST /api/markets: Fără Auth
```bash
curl -X POST http://localhost:4001/api/markets \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","outcomes":["Yes","No"]}'
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 401 |
| Body | `{ "error": "Unauthorized" }` |

---

### T12.6 — POST /api/markets/:id/bets: Piață Inactivă
> ⚠️ **Necesită o piață resolved.** Rulează după Gate 5 (când admin poate rezolva piețe). Înlocuiește `RESOLVED_ID` cu ID-ul real al unei piețe rezolvate.

```bash
# Găsește un ID de piață resolved (înlocuiește X cu valoarea reală)
curl http://localhost:4001/api/markets?status=resolved
# Notează un "id" din response, ex: 2

curl -X POST http://localhost:4001/api/markets/2/bets \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"outcome_id": 1, "amount": 50}'
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 400 |
| Body | `{ "error": "Market is not accepting bets" }` |

---

### T12.7 — GET /api/leaderboard: Public
```bash
curl http://localhost:4001/api/leaderboard
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 200 — fără auth |
| Array `users` ordonat după `totalWinnings` DESC | Da |

---

### T12.8 — POST /api/admin/markets/:id/resolve: Non-Admin
```bash
curl -X POST http://localhost:4001/api/admin/markets/1/resolve \
  -H "Authorization: Bearer <ALICE_JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"resolved_outcome_id": 1}'
```

| Verificare | Rezultat așteptat |
|---|---|
| Status | 403 |
| Body | `{ "error": "Forbidden" }` |

---

## Section 13 — Integritate Bază de Date
**Phase Gate: 10**

```bash
cd server
bun run -e "
import { Database } from 'bun:sqlite'
const db = new Database('database.sqlite')
console.log('Users:', db.query('SELECT id, username, balance FROM users').all())
"
```

### T13.1 — Conservare Balanță după Pariu
| Stare | Formula | Rezultat așteptat |
|---|---|---|
| Înainte de pariu | `user.balance = B` | Notează B |
| După pariu de $X | `user.balance = B - X` | Exact B − X |
| `SUM(bets.amount) WHERE outcome_id = X` | Crescut cu X | Exact (odds recalculate) |

---

### T13.2 — Conservare Balanță după Rezolvare
| Stare | Formula | Rezultat așteptat |
|---|---|---|
| Pre-rezolvare | `SUM(toate balanțele utilizatorilor)` | Notează totalul T |
| Post-rezolvare | Același sum | Trebuie să fie exact T (banii se mișcă, nu se creează/distrug) |

> Aceasta este verificarea cheie de integritate: niciun ban nu trebuie creat sau pierdut la rezolvare.

---

### T13.3 — Foreign Key Constraints

```bash
cd server
bun run src/db/test-fk.ts
```

Creaza `server/src/db/test-fk.ts`:
```ts
import { Database } from 'bun:sqlite'
const db = new Database('database.sqlite')
db.run('PRAGMA foreign_keys = ON')

// Test 1: market_id inexistent
try {
  db.run(`INSERT INTO bets (user_id, market_id, outcome_id, amount, created_at)
          VALUES (1, 99999, 1, 10, ${Date.now()})`)
  console.log('FAIL T13.3a: FK nu a blocat inserarea')
} catch(e) {
  console.log('PASS T13.3a: FK market_id respins corect')
}

// Test 2: outcome_id inexistent
try {
  db.run(`INSERT INTO bets (user_id, market_id, outcome_id, amount, created_at)
          VALUES (1, 1, 99999, 10, ${Date.now()})`)
  console.log('FAIL T13.3b: FK nu a blocat inserarea')
} catch(e) {
  console.log('PASS T13.3b: FK outcome_id respins corect')
}
```

| Test | Rezultat asteptat |
|---|---|
| T13.3a: INSERT bet cu market_id=99999 | `PASS T13.3a: FK market_id respins corect` |
| T13.3b: INSERT bet cu outcome_id=99999 | `PASS T13.3b: FK outcome_id respins corect` |

---


### T13.4 — Integritate Date Seed
După `bun run seed`:

```sql
-- Balanțe nenegative
SELECT * FROM users WHERE balance < 0;
-- Trebuie: 0 rânduri

-- Bet-uri fără market valid
SELECT b.id FROM bets b
LEFT JOIN markets m ON b.market_id = m.id
WHERE m.id IS NULL;
-- Trebuie: 0 rânduri

-- Piețe resolved fără resolved_outcome_id
SELECT * FROM markets WHERE status = 'resolved' AND resolved_outcome_id IS NULL;
-- Trebuie: 0 rânduri

-- Bet-uri câștigătoare fără payout
SELECT b.id FROM bets b
JOIN markets m ON b.market_id = m.id
WHERE m.status = 'resolved'
  AND b.outcome_id = m.resolved_outcome_id
  AND (b.payout IS NULL OR b.payout = 0);
-- Trebuie: 0 rânduri (exceptând edge case-ul cu niciun bet pe winner)

-- Verificare conservare bani
SELECT SUM(balance) as total_balance FROM users;
-- Trebuie sa fie egal cu: 4000 - (SELECT COALESCE(SUM(amount),0) FROM bets WHERE payout IS NULL)
SELECT
  (SELECT SUM(balance) FROM users) as total_balance,
  4000 - (SELECT COALESCE(SUM(amount),0) FROM bets WHERE payout IS NULL) as expected_balance,
  CASE WHEN ABS((SELECT SUM(balance) FROM users) - (4000 - (SELECT COALESCE(SUM(amount),0) FROM bets WHERE payout IS NULL))) < 0.01
       THEN 'PASS: balantele sunt conservate'
       ELSE 'FAIL: discrepanta detectata' END as result;
```

---

## Section 14 — Regression Checklist Complet
**Phase Gate: 10**
Rulează înainte de submission. Toate checkbox-urile trebuie bifate.

### Autentificare
- [ ] Register user nou → dashboard cu $1000 balanță
- [ ] Login → balanța corectă afișată
- [ ] Logout → redirect login; `auth_token` din localStorage șters
- [ ] Rută protejată fără login → redirect la login
- [ ] Sesiunea persistă după închiderea browserului

### Piețe
- [ ] Dashboard: piețe active by default
- [ ] Tab switching filtrează corect (active/resolved/archived)
- [ ] Sort după date/pool/participants funcționează
- [ ] Pagination: next/prev navigare funcționează
- [ ] Real-time: odds update în max 5s fără refresh
- [ ] Creare piață cu 2 outcomes: funcționează
- [ ] Creare piață cu 6 outcomes: funcționează
- [ ] Creare piață cu 1 outcome: respinsă client-side
- [ ] Creare piață cu titlu < 5 chars: respinsă client-side
- [ ] Creare piață cu outcome gol: respinsă client-side

### Pariuri
- [ ] Pariu plasat: balanța scade imediat (polling 5s)
- [ ] Pariu plasat: odds se actualizează în timp real
- [ ] Pariu > balanță: respins client-side, eroare clară
- [ ] Pariu de $0: respins client-side
- [ ] Pariu fără outcome selectat: respins client-side
- [ ] Pariu pe piață resolved/archived: formularul ascuns

### Admin
- [ ] Admin vede butoane Resolve/Archive; utilizator normal nu
- [ ] Resolve: câștigătorii primesc payout proporțional
- [ ] Resolve: pierzătorii primesc $0
- [ ] Archive: toți pariorii primesc refund complet
- [ ] Nu se poate rezolva o piață deja rezolvată
- [ ] Non-admin nu poate apela endpoint-uri admin (403)
- [ ] Dialog confirmare apare înainte de Resolve și Archive

### Profil
- [ ] Active bets afișate cu odds live
- [ ] Resolved bets arată badge Won/Lost/Refunded corect
- [ ] Paginare independentă pentru Active și Resolved
- [ ] Balanță și total_winnings exacte

### Clasament
- [ ] Ordonat descendent după total_winnings
- [ ] Rândul utilizatorului curent evidențiat
- [ ] Accesibil public (fără login)
- [ ] Se actualizează după rezolvarea unei piețe

### Seed & Setup
- [ ] `bun run seed` funcționează fără erori
- [ ] `bun run seed` afișează balanțele calculate
- [ ] Setup din zero urmând README: funcționează complet
- [ ] Demo accounts (alice/bob/carol/admin) toate funcționează

### API Keys (Bonus)
- [ ] Generare cheie din profil: afișată o singură dată
- [ ] `GET /api/markets` cu Bearer key: funcționează
- [ ] `POST /api/markets/:id/bets` cu Bearer key: funcționează
- [ ] Cheie invalidă: 401
- [ ] Generare cheie via API key Bearer: 401 (JWT browser login only)

### UI/UX
- [ ] Niciun ecran alb pe nicio pagină
- [ ] Niciun error object raw vizibil utilizatorului
- [ ] Loading states vizibile la primul load
- [ ] Background polling NU afișează spinner
- [ ] Empty states prietenoase și utile
- [ ] Responsive la 375px, 768px, 1024px
- [ ] Dialogs de confirmare pentru toate acțiunile distructive

### Integritate DB
- [ ] `SELECT * FROM users WHERE balance < 0` → 0 rânduri
- [ ] `SELECT SUM(balance) FROM users` = suma așteptată
- [ ] Niciun bet fără market/outcome valid (FK integrity)

---

## Edge Cases de Verificat

| Edge Case | Cum testezi | Rezultat așteptat |
|---|---|---|
| Piață cu 0 total pool (niciun pariu) | Creează piață, nu paria, admin rezolvă | Fără crash; market devine resolved |
| Toate pariurile pe outcome perdant | Toți pierd; pool rămâne sau gestionat per implementare | Fără crash |
| Niciun pariu pe outcome câștigător | Admin rezolvă cu winner fără bets | Toți pariorii sunt refundați |
| User pariază întreaga balanță | Balanța ajunge la $0; plasează alt pariu | "Insufficient balance" |
| Admin este și parior | Admin plasează pariu, apoi rezolvă piața respectivă | Permis; admin primește payout dacă a câștigat |
| Două pariuri simultane | Requests concurente la `/bets` | DB transaction asigură că ambele reușesc sau unul eșuează curat; fără double-spend |
| Sesiune expirată în timpul navigării | Lasă sesiunea să expire (sau șterge `auth_token` din localStorage manual) | Redirect la `/login` la primul request autentificat |

---

*Acest plan de testare acoperă toate cerințele funcționale din `requirements.md`. Rulează Regression Checklist complet (Section 14) înainte de orice candidat de submission.*
