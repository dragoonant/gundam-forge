export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="gf-modal-backdrop" onClick={onClose}>
      <div className="gf-modal-panel gf-modal-wide gf-help-modal" onClick={e => e.stopPropagation()} data-testid="help-modal">
        <div className="gf-modal-top-row">
          <h2 className="gf-modal-title">GUNDAM CARD GAME — FIELD MANUAL</h2>
          <button className="gf-hud-btn" onClick={onClose}>
            CLOSE
          </button>
        </div>

        <div className="gf-help-grid">
          <section>
            <h3>Winning &amp; Shields</h3>
            <p>
              Each pilot begins with <strong>6 face-down Shields</strong> and an <strong>EX Base (0 AP / 3 HP)</strong>.
              Player 2 also starts with <strong>1 EX Resource</strong>. Break the enemy Base, shatter all 6 Shields, and land
              one direct attack to win — or deplete the opponent&apos;s 50-card deck!
            </p>
          </section>

          <section>
            <h3>Turn Flow &amp; Resources</h3>
            <p>
              <strong>Start Phase:</strong> Set all rested Resources, Units, and Base active. <strong>Draw Phase:</strong> Draw 1
              card (including Turn 1). <strong>Resource Phase:</strong> Place 1 active Resource from your 10-card Resource Deck.
              <strong>Main Phase:</strong> Deploy Units (max 6), pair Pilots, deploy Bases, play Commands, activate abilities, and attack in any order!
            </p>
            <p>
              Playing a card requires total Resources ≥ <strong>Lv</strong> and resting active Resources equal to <strong>Cost</strong>.
              Spent EX Resources are removed from the game immediately.
            </p>
          </section>

          <section>
            <h3>Pilots &amp; Link Units</h3>
            <p>
              Drag a Pilot (or Command with 【Pilot】) onto any unpaired friendly Unit to add its AP/HP and abilities.
              If the Pilot matches the Unit&apos;s <strong>LINK</strong> condition, it becomes a <strong>Link Unit</strong> and can
              <strong> attack immediately on the turn it was deployed!</strong>
            </p>
          </section>

          <section>
            <h3>Keywords</h3>
            <ul>
              <li><strong>&lt;Blocker&gt;:</strong> Rest an active Blocker during Block Step to intercept an attack.</li>
              <li><strong>&lt;High-Maneuver&gt;:</strong> Cannot be blocked by &lt;Blocker&gt;.</li>
              <li><strong>&lt;First Strike&gt;:</strong> Deals battle damage first; if lethal, takes no counter-damage.</li>
              <li><strong>&lt;Breach X&gt;:</strong> Destroying an enemy Unit in battle deals X damage to enemy Base/Shield.</li>
              <li><strong>&lt;Suppression&gt;:</strong> Destroys the top 2 Shields simultaneously (if 2+ remain).</li>
              <li><strong>&lt;Repair X&gt;:</strong> Recovers X HP at the end of your turn if damaged.</li>
              <li><strong>&lt;Support X&gt;:</strong> Rest this Unit in Main Phase to grant another ally +X AP.</li>
              <li><strong>【Burst】:</strong> Free optional effect when revealed from a broken Shield.</li>
            </ul>
          </section>

          <section>
            <h3>Controls (Mouse &amp; Phone Touch)</h3>
            <ul>
              <li><strong>Play Cards:</strong> Drag a card from your hand onto a highlighted Battle Slot, friendly Unit (Pilot), or Base Pedestal. Clicking/tapping a hand card never plays it accidentally.</li>
              <li><strong>Inspect Any Card:</strong> Hover with a mouse, or <strong>tap-and-hold (~0.4s)</strong> on touchscreens to enlarge in place.</li>
              <li><strong>Attack:</strong> Tap an active ready Unit, then tap the enemy Player Shields or a rested enemy Unit.</li>
              <li><strong>Open Info &amp; Log:</strong> Tap Deck, Trash, or Exile piles to inspect visually; press <strong>L</strong> for Battle Log.</li>
            </ul>
          </section>

          <section>
            <h3>Autosave Note</h3>
            <p>
              Match progress autosaves after every move in browser storage (<code>gf-save</code>). Note that local servers and
              GitHub Pages maintain separate browser storage origins.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
