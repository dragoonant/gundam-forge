// Auto-updated by tools/art/slice-gemini-sheets.mjs & tools/art/gen-gemini-playmat.py
// Checked by tools/check-art.mjs (RIFF/WEBP magic bytes, exact case, content hashes)

export const CARD_ART_MANIFEST: Record<string, string> = {};

export const PLAYMAT_ART_MANIFEST: Record<string, string> = {};

export function getCardArtUrl(cardId: string): string | null {
  return CARD_ART_MANIFEST[cardId] ?? null;
}

export function getPlaymatArtUrl(): string | null {
  return PLAYMAT_ART_MANIFEST.default ?? null;
}
