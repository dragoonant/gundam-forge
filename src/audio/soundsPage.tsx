import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AUDIO_MANIFEST, type MusicTrackId, type SfxKind } from './audio.ts';

function SoundsAuditionApp() {
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const playUrl = (url: string) => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    const el = new Audio(url);
    el.onended = () => setPlayingUrl(null);
    el.play().catch(() => {});
    setAudioEl(el);
    setPlayingUrl(url);
  };

  const stop = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    setPlayingUrl(null);
  };

  const sfxEntries = Object.entries(AUDIO_MANIFEST.sfx) as [SfxKind, string[]][];
  const musicEntries = Object.entries(AUDIO_MANIFEST.music) as [MusicTrackId, string][];

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#0b1120',
        color: '#f1f5f9',
        fontFamily: "'Noto Sans', system-ui, sans-serif",
        padding: '28px 20px',
        maxWidth: 960,
        margin: '0 auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "'Chakra Petch', sans-serif", margin: 0, color: '#facc15', letterSpacing: '0.06em' }}>
            GUNDAM FORGE — AUDIO AUDITION
          </h1>
          <p style={{ margin: '6px 0 0', color: '#94a3b8', fontSize: 14 }}>
            KB Rule 9 Ear-Check Station • ElevenLabs SFX (-18 LUFS mono) &amp; Music (-16 LUFS stereo) •{' '}
            <a href="./" style={{ color: '#38bdf8' }}>
              Back to Game
            </a>
          </p>
        </div>
        <button
          onClick={stop}
          style={{
            background: '#ef4444',
            color: '#fff',
            border: '2px solid #050811',
            padding: '10px 18px',
            fontFamily: "'Chakra Petch', sans-serif",
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          STOP AUDIO
        </button>
      </div>

      <h2 style={{ fontFamily: "'Chakra Petch', sans-serif", color: '#38bdf8', borderBottom: '2px solid #1e293b', paddingBottom: 6 }}>
        MUSIC TRACKS ({musicEntries.filter(([, u]) => Boolean(u)).length}/{musicEntries.length})
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12, marginBottom: 28 }}>
        {musicEntries.map(([id, url]) => (
          <div
            key={id}
            style={{
              background: '#131d35',
              border: playingUrl === url && url ? '2px solid #facc15' : '2px solid #1e293b',
              padding: 14,
            }}
          >
            <div style={{ fontWeight: 700, textTransform: 'uppercase', marginBottom: 8 }}>{id}</div>
            {url ? (
              <button
                onClick={() => playUrl(url)}
                style={{
                  background: '#2563eb',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  width: '100%',
                }}
              >
                {playingUrl === url ? 'Playing...' : 'Play Track'}
              </button>
            ) : (
              <div style={{ color: '#64748b', fontSize: 13 }}>Not yet generated</div>
            )}
          </div>
        ))}
      </div>

      <h2 style={{ fontFamily: "'Chakra Petch', sans-serif", color: '#38bdf8', borderBottom: '2px solid #1e293b', paddingBottom: 6 }}>
        SOUND EFFECTS ({sfxEntries.reduce((acc, [, t]) => acc + t.length, 0)} takes)
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
        {sfxEntries.map(([id, takes]) => (
          <div key={id} style={{ background: '#131d35', border: '2px solid #1e293b', padding: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{id}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {takes.length === 0 ? (
                <span style={{ color: '#64748b', fontSize: 13 }}>Pending generation</span>
              ) : (
                takes.map((url, idx) => (
                  <button
                    key={url}
                    onClick={() => playUrl(url)}
                    style={{
                      background: playingUrl === url ? '#facc15' : '#1e293b',
                      color: playingUrl === url ? '#050811' : '#f1f5f9',
                      border: '1px solid #334155',
                      padding: '6px 12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Take {idx + 1}
                  </button>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<SoundsAuditionApp />);
