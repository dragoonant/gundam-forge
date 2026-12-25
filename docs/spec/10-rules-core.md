# Gundam Forge — Core Rules Spec (10-rules-core.md)

Authoritative 1:1 mapping of official Bandai Gundam Card Game rules & FAQ (`docs/sources/rules-faq.json` Q1–Q488).

## 1. Deck Construction
- **Main Deck:** Exactly 50 cards (Units, Pilots, Commands, Bases). Up to 2 colors from `{Blue, Green, Red, White, Purple}`. Max 4 copies per `card_number`.
- **Resource Deck:** Exactly 10 Resource cards (no copy cap).

## 2. Game Setup
- Both players place 1 **EX Base** token (`0 AP / 3 HP`) in their Base Section (Q11).
- Top 6 cards of Main Deck placed face-down into Shield Section so the 1st card drawn from deck becomes the bottom-most Shield (Q8).
- Player 2 places 1 **EX Resource** token in their Resource Area (Q12).
- Draw 5 starting cards; optional one-time redraw starting with Player 1: return full hand to bottom of deck, draw 5 from top, then shuffle deck (Q10).

## 3. Turn Structure
1. **Start Phase:** Set all rested friendly Resources, Units, and Base to active (respecting "won't be set as active" locks; Q13).
2. **Draw Phase:** Mandatory draw 1 (including Player 1 Turn 1; Q14–15). Reaching 0 cards in deck is an immediate loss (Q17).
3. **Resource Phase:** Mandatory place 1 card from Resource Deck into Resource Area as active (if Resource Deck non-empty and regular Resources < 10; Q18–20). Max 10 regular + 5 EX = 15 Resources.
4. **Main Phase:** Any order, any number of times:
   - Deploy Unit (check Lv <= total Resources, pay Cost; if 6 Units in Battle Area, choose 1 friendly Unit to send to Trash first — not treated as destroyed, Q26–27).
   - Deploy Base (check Lv, pay Cost; if Base present, send old Base to Trash — not destroyed, Q28–29; resolves `【Deploy】` e.g. add top Shield to hand without triggering Burst, Q83).
   - Pair Pilot (or Command with `【Pilot】` effect, Q23) onto an unpaired friendly Unit (max 1 Pilot per Unit, never swapped/moved, Q85–87). Pilot AP/HP and effects apply regardless of Link; matching Link lets Unit attack the turn it was deployed (Q48, Q88–89).
   - Play `【Main】` Command or activate `【Activate・Main】` abilities (allowed same turn Unit deployed, Q30).
   - Declare Attack with an active Unit (cannot attack turn deployed unless Link Unit; Q31, Q48).
5. **End Phase:**
   - **End Action Step:** Standby player acts first; alternate `【Action】` / `【Activate・Action】` or Pass until both pass consecutively.
   - **End Step:** Resolve `<Repair X>` on damaged friendly Units (Q51) and end-of-turn triggers.
   - **Hand Step:** If hand > 10 cards, discard down to 10 (Q16).
   - **Cleanup Step:** Expire "during this turn" modifiers and once-per-turn flags.

## 4. Battle Sequence (5 Steps)
1. **Attack Step:** Rest attacker, choose target (enemy Player, or rested enemy Unit, or active enemy Unit if an effect permits). Resolve `【Attack】` triggers.
2. **Block Step:** If attacker lacks `<High-Maneuver>`, defender may rest 1 active Unit with `<Blocker>` to redirect target to it (Q59–60, Q64).
3. **Battle Action Step:** Defending player goes first; alternate `【Action】` / `【Activate・Action】` or Pass until both pass.
4. **Damage Step:**
   - If attacker or target Unit left Battle Area, skip directly to Battle End Step (Q33).
   - **Unit vs Unit:** Deal current AP (floor 0, Q94–95) simultaneously, or attacker first if `<First Strike>` (if defender destroyed, attacker takes 0 counter-damage; Q39, Q61–62). Damage persists as counters (Q99); Unit destroyed when damage >= HP.
   - **Unit vs Player:** Check Base first (Q32, Q37). If Base present, deal AP damage to Base (overflow does not hit Shields). Else if Shields exist and AP >= 1 (Q35), destroy top Shield (or top 2 simultaneously if `<Suppression>` and >=2 Shields; if only 1 Shield, destroy only that 1, Q165–167). Revealed destroyed Shield(s) offer optional `【Burst】` (Q40, Q80–82). Else (0 Base, 0 Shields) and AP >= 1: attacker wins immediately!
   - **`<Breach X>`:** When attacker destroys an enemy Unit with battle damage on your turn (even on mutual KO, Q55), deal X damage to opponent's Base (if present) or top Shield (if present; cannot win directly on 0 Shields, Q53–54). Resolves before defender's `【Destroyed】` (Q56).
5. **Battle End Step:** Expire "during this battle" modifiers, clean up battle state, ensure paired Pilots move with their Unit on destroy/bounce (Q41).
