#!/usr/bin/env node
/**
 * Generates ONE 3x3 sheet from scenes.json with Gemini and cuts nothing into the game.
 * Usage: node tools/art/gen-scene-sheet.mjs <name> <9 card ids...>
 * Writes art/audition/gemini/<name>.<ext> (gitignored). Every call costs money: it never retries by itself.
 * Needs GEMINI_API_KEY, or a proxy that adds the key (then run it with NODE_USE_ENV_PROXY=1).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadScenes, sheetPrompt } from './scene-prompts.mjs';

const [name, ...ids] = process.argv.slice(2);
if (!name || ids.length !== 9) {
  console.error('Usage: gen-scene-sheet.mjs <name> <9 card ids>');
  process.exit(1);
}
execFileSync(process.execPath, [new URL('./lint-prompts.mjs', import.meta.url).pathname], { stdio: 'inherit' });

const scenes = loadScenes();
const missing = ids.filter(id => !scenes[id]);
if (missing.length) throw new Error(`No scene written for ${missing.join(', ')}`);

const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY ?? 'added-by-proxy' },
  body: JSON.stringify({
    contents: [{ parts: [{ text: sheetPrompt(ids.map(id => scenes[id])) }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:3', imageSize: '4K' } },
  }),
  signal: AbortSignal.timeout(280_000),
});
const body = await res.json();
if (!res.ok) throw new Error(`Gemini ${res.status}: ${body.error?.message ?? 'unknown error'}`);
const part = body.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
if (!part) throw new Error(`No image came back (${body.candidates?.[0]?.finishReason ?? 'no reason given'})`);

const dir = path.resolve('art/audition/gemini');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${name}.${part.inlineData.mimeType.includes('png') ? 'png' : 'jpg'}`);
fs.writeFileSync(file, Buffer.from(part.inlineData.data, 'base64'));
console.log(`${file} (${part.inlineData.mimeType}) usage: ${JSON.stringify(body.usageMetadata ?? {})}`);
