import { useEffect, useState } from 'react';
import { soundDirector, type BgmMode, type BgmSnapshot } from '../audio/audio.ts';
import { ARRANGED_BGM_TRACKS } from '../audio/bgmManifest.ts';

interface BgmJukeboxModalProps {
  onClose: () => void;
  onModeChange: (mode: BgmMode) => void;
  onTrackChange: (trackId: string) => void;
  onToggleMute: () => void;
}

export function BgmJukeboxModal({
  onClose,
  onModeChange,
  onTrackChange,
  onToggleMute,
}: BgmJukeboxModalProps) {
  const [snap, setSnap] = useState<BgmSnapshot>(() => soundDirector.getBgmSnapshot());

  useEffect(() => {
    setSnap(soundDirector.getBgmSnapshot());
    return soundDirector.subscribe(setSnap);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const current = snap.currentTrack ?? ARRANGED_BGM_TRACKS[0] ?? null;
  const isClassic = snap.mode === 'classic';

  return (
    <div className="gf-modal-backdrop" onClick={onClose}>
      <div
        className="gf-modal-panel gf-jukebox-panel"
        data-testid="bgm-jukebox"
        onClick={e => e.stopPropagation()}
      >
        <div className="gf-modal-top-row">
          <div>
            <span className="gf-jukebox-kicker">GUNDAM FORGE • SOUNDTRACK JUKEBOX</span>
            <h2 className="gf-modal-title">Arranged Battle BGM ({ARRANGED_BGM_TRACKS.length} Tracks)</h2>
          </div>
          <button className="gf-hud-btn" onClick={onClose}>
            CLOSE
          </button>
        </div>

        {/* Now Playing Deck */}
        <div className="gf-jukebox-now" data-testid="bgm-now-playing">
          <div className="gf-jukebox-now-info">
            <span className="gf-jukebox-now-tag">
              {snap.muted ? 'MUTED' : isClassic ? 'CLASSIC ORIGINAL OST' : snap.mode === 'blend' ? 'AUTO-BLEND MIX (4s CROSSFADE)' : 'SEAMLESS LOOP'}
            </span>
            <strong className="gf-jukebox-now-title">
              {isClassic ? 'Classic Battle / Tense OST' : current?.title ?? 'Orbital Communication'}
            </strong>
            <span className="gf-jukebox-now-sub">
              {isClassic
                ? 'Original Gundam Forge battle soundtrack'
                : current
                  ? `${current.era} • Inspired by ${current.inspiredBy} • ${current.bpm} BPM • ${current.durationSec}s`
                  : ''}
            </span>
          </div>
          <div className="gf-jukebox-transport">
            <button
              className="gf-btn-secondary gf-btn-sm"
              data-testid="bgm-prev-btn"
              onClick={() => {
                soundDirector.prevBgmTrack();
                const next = soundDirector.getBgmSnapshot();
                onTrackChange(next.currentTrackId);
              }}
            >
              Prev
            </button>
            <button
              className="gf-btn-primary gf-btn-sm"
              data-testid="bgm-next-btn"
              onClick={() => {
                soundDirector.nextBgmTrack();
                const next = soundDirector.getBgmSnapshot();
                onTrackChange(next.currentTrackId);
              }}
            >
              Next Blend
            </button>
            <button
              className="gf-btn-secondary gf-btn-sm"
              data-testid="bgm-voices-toggle"
              onClick={() => soundDirector.setVoicesMuted(!snap.voicesMuted)}
            >
              {snap.voicesMuted ? 'JP Voices: OFF' : 'JP Voices: ON'}
            </button>
            <button className="gf-btn-secondary gf-btn-sm" onClick={onToggleMute}>
              {snap.muted ? 'Unmute' : 'Mute'}
            </button>
          </div>
        </div>

        {/* Playback Mode Toggle */}
        <div className="gf-jukebox-modes" role="group" aria-label="Soundtrack playback mode">
          {(
            [
              ['blend', 'Auto-Blend All 8', 'Crossfades seamlessly into the next song'],
              ['loop', 'Loop Current', 'Infinite seamless loop on chosen track'],
              ['classic', 'Classic OST', 'Original Gundam Forge battle tracks'],
            ] as const
          ).map(([modeId, label, desc]) => (
            <button
              key={modeId}
              type="button"
              className={`gf-jukebox-mode-btn ${snap.mode === modeId ? 'is-active' : ''}`}
              data-testid={`bgm-mode-${modeId}`}
              onClick={() => onModeChange(modeId)}
            >
              <strong>{label}</strong>
              <span>{desc}</span>
            </button>
          ))}
        </div>

        {/* 8-Track Arranged Playlist */}
        <div className="gf-jukebox-list" data-testid="bgm-track-list">
          {ARRANGED_BGM_TRACKS.map((track, idx) => {
            const active = !isClassic && snap.currentTrackId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                className={`gf-jukebox-row ${active ? 'is-active' : ''}`}
                data-testid={`bgm-track-${track.id}`}
                onClick={() => {
                  soundDirector.selectBgmTrack(track.id);
                  onTrackChange(track.id);
                }}
              >
                <span className="gf-jukebox-num">{String(idx + 1).padStart(2, '0')}</span>
                <span className="gf-jukebox-track-meta">
                  <strong>{track.title}</strong>
                  <span>
                    {track.era} • <em>{track.inspiredBy}</em>
                  </span>
                </span>
                <span className="gf-jukebox-track-tech">
                  {active ? <span className="gf-jukebox-playing-pill">PLAYING</span> : `${track.bpm} BPM • ${track.durationSec}s`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
