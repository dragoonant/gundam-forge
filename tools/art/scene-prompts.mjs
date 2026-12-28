// Turns the bespoke scenes in scenes.json into prompts (Rule 41). Nothing about a backdrop is
// shared: the only text every panel has in common is the drawing style, stated once per sheet.
import fs from 'node:fs';

export const SCENES_URL = new URL('./scenes.json', import.meta.url);

const FIGURE = {
  // PLAN.md D6: owner-approved proportions for this project's 2D card art
  unit: 'MGSD-proportioned anime mecha. ',
  pilot: 'Chibi-proportioned anime characters. ',
  scene: 'Anime mecha story scene. ',
};

export function loadScenes() {
  return JSON.parse(fs.readFileSync(SCENES_URL, 'utf8'));
}

export function panelPrompt(s) {
  return `${FIGURE[s.kind]}${s.subject}. Place: ${s.setting}. Light and weather: ${s.light}. Framing: ${s.camera}.`;
}

export function sheetPrompt(scenes) {
  if (scenes.length !== 9) throw new Error('A sheet holds exactly 9 scenes');
  return [
    'Generate an image: an exact, rigid 3 columns by 3 rows grid of 9 completely separate 4:3 illustrations, each panel exactly one third of the width and one third of the height, divided only by thin straight solid black lines, no outer margin, no rounded corners.',
    'Drawing style for every panel: high-detail 2D Japanese anime collector illustration, crisp tapered ink lines, rich multi-step cel shading, layered mechanical armor detail, expressive faces. Fully wordless: no writing, symbols, signatures or logos anywhere.',
    'Every panel shows a different place, time of day, weather, color mood and camera angle. No two backgrounds may look alike. Each scene fills its own panel and nothing crosses a dividing line.',
    'The 9 panels, left to right, top to bottom:',
    ...scenes.map((s, i) => `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${panelPrompt(s)}`),
  ].join('\n');
}
