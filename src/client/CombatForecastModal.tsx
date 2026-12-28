import { useEffect } from 'react';
import type { UnitCombatForecast, UnitCombatSideForecast } from '../engine/index.ts';
import { getCardArtUrl } from './artManifest.ts';

interface CombatForecastModalProps {
  forecast: UnitCombatForecast;
  onProceed: () => void;
  onCancel: () => void;
}

function ForecastUnitCard({
  side,
  roleLabel,
  isAttacker,
}: {
  side: UnitCombatSideForecast;
  roleLabel: string;
  isAttacker: boolean;
}) {
  const art = getCardArtUrl(side.cardId);
  const currentPct = Math.max(0, Math.min(100, (side.currentHp / Math.max(1, side.maxHp)) * 100));
  const afterPct = Math.max(0, Math.min(100, (side.afterHp / Math.max(1, side.maxHp)) * 100));

  return (
    <div
      className={`gf-cf-card ${isAttacker ? 'is-attacker' : 'is-defender'} ${
        side.destroyed ? 'is-will-destroy' : 'is-will-survive'
      }`}
      data-testid={isAttacker ? 'forecast-attacker' : 'forecast-defender'}
    >
      <div className="gf-cf-role">
        <span>{roleLabel}</span>
        <span className="gf-cf-lv">Lv.{side.level}</span>
      </div>

      <div className="gf-cf-art-frame">
        {art ? (
          <img className="gf-cf-art" src={art} alt={side.name} draggable={false} />
        ) : (
          <div className="gf-cf-art-fallback">{side.name}</div>
        )}
        <div className="gf-cf-art-scrim" />

        {side.destroyed ? (
          <div
            className="gf-cf-destroy-flash"
            data-testid={isAttacker ? 'forecast-attacker-destroyed' : 'forecast-defender-destroyed'}
          >
            <span className="gf-cf-destroy-kicker">{side.instantDestroyed ? 'INSTANT KO!' : 'FATAL DAMAGE'}</span>
            <strong>WILL BE DESTROYED!</strong>
          </div>
        ) : (
          <div
            className="gf-cf-survive-badge"
            data-testid={isAttacker ? 'forecast-attacker-survives' : 'forecast-defender-survives'}
          >
            SURVIVES • {side.afterHp} HP LEFT
          </div>
        )}
      </div>

      <div className="gf-cf-identity">
        <h4 className="gf-cf-name">{side.name}</h4>
        {side.pilotName && (
          <div className="gf-cf-pilot">
            {side.isLinked && <span className="gf-cf-link-pill">LINK</span>}
            <span>Pilot: {side.pilotName}</span>
          </div>
        )}
      </div>

      <div className="gf-cf-stats-grid">
        <div className="gf-cf-stat-box is-ap">
          <span className="gf-cf-stat-label">ATTACK (AP)</span>
          <strong className="gf-cf-stat-val">{side.ap}</strong>
        </div>
        <div className={`gf-cf-stat-box is-hp ${side.destroyed ? 'is-lethal' : ''}`}>
          <span className="gf-cf-stat-label">LIFE (HP)</span>
          <strong className="gf-cf-stat-val">
            {side.currentHp}
            <span className="gf-cf-arrow">→</span>
            <span className={side.destroyed ? 'gf-cf-hp-zero' : 'gf-cf-hp-after'}>{side.afterHp}</span>
          </strong>
          <span className="gf-cf-dmg-sub">
            {side.damageTaken > 0 ? `Takes -${side.damageTaken} DMG` : 'Takes 0 DMG'}
          </span>
        </div>
      </div>

      <div className="gf-cf-hp-bar" aria-hidden="true">
        <div className="gf-cf-hp-lost" style={{ width: `${currentPct}%` }} />
        <div className="gf-cf-hp-remain" style={{ width: `${afterPct}%` }} />
      </div>

      {side.keywords.length > 0 && (
        <div className="gf-cf-kws">
          {side.keywords.map(kw => (
            <span key={kw} className="gf-cf-kw">
              {kw}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CombatForecastModal({ forecast, onProceed, onCancel }: CombatForecastModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onProceed();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onProceed, onCancel]);

  const { attacker, defender } = forecast;
  let verdictLabel = 'BOTH SURVIVE';
  let verdictClass = 'is-neutral';
  if (defender.destroyed && !attacker.destroyed) {
    verdictLabel = forecast.firstStrikePreventedCounter ? 'FIRST STRIKE CLEAN KO!' : 'CLEAN DESTRUCTION!';
    verdictClass = 'is-favorable';
  } else if (defender.destroyed && attacker.destroyed) {
    verdictLabel = 'MUTUAL DESTRUCTION';
    verdictClass = 'is-mutual';
  } else if (!defender.destroyed && attacker.destroyed) {
    verdictLabel = 'WARNING — YOUR UNIT LOST';
    verdictClass = 'is-danger';
  }

  return (
    <div
      className="gf-modal-backdrop gf-cf-backdrop"
      data-testid="combat-forecast-modal"
      onClick={e => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="gf-modal gf-cf-modal" role="dialog" aria-modal="true" aria-label="Combat Forecast">
        <div className="gf-cf-head">
          <div>
            <span className="gf-kicker">UNIT-VS-UNIT ENGAGEMENT</span>
            <h3>COMBAT FORECAST</h3>
          </div>
          <span className={`gf-cf-verdict ${verdictClass}`} data-testid="forecast-verdict">
            {verdictLabel}
          </span>
        </div>

        <div className="gf-cf-versus-row">
          <ForecastUnitCard side={attacker} roleLabel="YOUR ATTACKER" isAttacker />

          <div className="gf-cf-clash-col">
            <div className="gf-cf-vs-badge">VS</div>
            <div className="gf-cf-exchange is-outgoing">
              <span>DEALS</span>
              <strong>{defender.damageTaken} DMG →</strong>
            </div>
            <div className="gf-cf-exchange is-incoming">
              <span>TAKES</span>
              <strong>
                {forecast.firstStrikePreventedCounter ? '← 0 (1ST STRIKE)' : `← ${attacker.damageTaken} DMG`}
              </strong>
            </div>
          </div>

          <ForecastUnitCard side={defender} roleLabel="ENEMY TARGET" isAttacker={false} />
        </div>

        {(forecast.notes.length > 0 || forecast.enemyHasActiveBlocker || forecast.enemyHasOpenActionResources) && (
          <div className="gf-cf-notes">
            {forecast.notes.map((n, i) => (
              <div key={i} className="gf-cf-note-row is-rule">
                {n}
              </div>
            ))}
            {forecast.enemyHasActiveBlocker && (
              <div className="gf-cf-note-row is-warn">
                Heads up: Opponent has an active &lt;Blocker&gt; that can intercept this attack.
              </div>
            )}
            {forecast.enemyHasOpenActionResources && (
              <div className="gf-cf-note-row is-info">
                Note: Opponent has active Resources and cards in hand (an Action Command could still alter combat).
              </div>
            )}
          </div>
        )}

        <div className="gf-cf-actions">
          <button
            type="button"
            className="gf-btn-secondary gf-cf-btn"
            data-testid="combat-forecast-cancel"
            onClick={onCancel}
          >
            Cancel Attack
          </button>
          <button
            type="button"
            className="gf-btn-primary gf-cf-btn gf-cf-proceed"
            data-testid="combat-forecast-proceed"
            onClick={onProceed}
          >
            Proceed Attack
          </button>
        </div>
      </div>
    </div>
  );
}
