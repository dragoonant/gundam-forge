#!/usr/bin/env node
/**
 * Builds all 24 2x2 (1920x1080) starting-frame sheets + tailored anime attack prompts
 * covering all 96 unique Unit artworks in public/art/cards/*-unit.webp.
 *
 * Output (gitignored): video/raw/attack-grids/
 *   - sheets/sheet-01.png .. sheet-24.png
 *   - raw/sheet-01.mp4 (copied from POC if present) .. sheet-24.mp4
 *   - plan.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ART_DIR = path.resolve('public/art/cards');
const OUT_DIR = path.resolve('video/raw/attack-grids');
const SHEETS_DIR = path.join(OUT_DIR, 'sheets');
const RAW_DIR = path.join(OUT_DIR, 'raw');
fs.mkdirSync(SHEETS_DIR, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });

// Sheet 01 is already generated & verified in POC!
const SHEET_01_SLUGS = [
  'gundam-blue-unit',
  'wing-gundam-zero-ew-white-unit',
  'sinanju-red-unit',
  'gundam-barbatos-lupus-rex-purple-unit',
];

// Parse canonical display names from artManifest + cards.ts where available
const artFiles = fs
  .readdirSync(ART_DIR)
  .filter((f) => f.endsWith('-unit.webp'))
  .map((f) => f.replace(/\.webp$/, ''))
  .sort();

if (artFiles.length !== 96) {
  console.warn(`Expected 96 unit artworks, found ${artFiles.length}`);
}

const remaining = artFiles.filter((s) => !SHEET_01_SLUGS.includes(s));
const orderedSlugs = [...SHEET_01_SLUGS, ...remaining];

function humanName(slug) {
  const clean = slug
    .replace(/-(blue|red|green|white|purple)-unit$/, '')
    .replace(/-s-/g, "'s ")
    .replace(/-/g, ' ');
  return clean
    .replace(/\b(ew|ma|bws|cgs|gm|gp01fb|gp02a|re gz|rezel|ii|i)\b/gi, (m) => m.toUpperCase())
    .replace(/\bgquuuuuux\b/i, 'GQuuuuuuX')
    .replace(/\bgfred\b/i, 'GFreD')
    .replace(/\bre gz\b/i, 'Re-GZ')
    .replace(/\brezel\b/i, 'ReZEL')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function signatureAction(slug) {
  if (slug === 'gundam-blue-unit')
    return 'fires a blinding pink plasma beam blast and sweeps its glowing pink beam saber forward with blazing thrusters';
  if (slug === 'wing-gundam-zero-ew-white-unit')
    return 'flares its angelic feathered wings wide in a storm of glowing feathers and unleashes twin golden-cyan buster rifle energy beams';
  if (slug === 'sinanju-red-unit')
    return 'rockets forward in crimson afterimages while firing its beam rifle and slashing with a blazing golden beam axe';
  if (slug === 'gundam-barbatos-lupus-rex-purple-unit')
    return 'glows with fierce red eye-trails, whips its razor blade tail, and smashes its giant metal mace downward in a burst of electric crimson sparks';

  if (slug.includes('barbatos'))
    return 'ignites fierce crimson eye-trails and swings its massive solid-metal mace downward in a violent shockwave of crimson sparks and debris';
  if (slug.includes('gusion'))
    return 'surges forward with roaring thrusters and crushes forward with heavy armored gauntlets and twin halberd strikes in explosive sparks';
  if (slug.includes('wing-gundam-zero'))
    return 'aims its twin buster rifle straight ahead and unleashes a colossal blinding golden-blue plasma beam with radial shockwave rings';
  if (slug.includes('wing-gundam'))
    return 'flares its winged thrusters and fires a piercing emerald-gold buster rifle blast with blazing anime speed lines';
  if (slug.includes('deathscythe'))
    return 'vanishes in shadowy afterimages and carves a huge glowing emerald plasma arc with its beam scythe';
  if (slug.includes('shenlong') || slug.includes('altron'))
    return 'extends its dragon fang flamethrower arm forward in roaring crimson flames while thrusting its glowing emerald beam trident';
  if (slug.includes('freedom') || slug.includes('strike-freedom'))
    return 'flares its wing binders wide in a golden-blue halo and fires a full-burst salvo of multi-colored plasma beams and railguns';
  if (slug.includes('justice') || slug.includes('infinite-justice'))
    return 'rockets forward on its winged lifter unit and slashes across with blazing twin pink beam sabers and shield beam blade';
  if (slug.includes('destiny'))
    return 'unfurls luminous cyan-pink Wings of Light in rapid afterimages while swinging its colossal glowing anti-ship laser sword';
  if (slug.includes('legend'))
    return 'launches glowing DRAGOON beam pods outward in all directions that fire converging streams of magenta plasma beams';
  if (slug.includes('sword-impulse'))
    return 'dashes through speed lines swinging dual blazing crimson anti-ship beam swords in a massive X-slash';
  if (slug.includes('blast-impulse'))
    return 'braces its shoulder cannons and fires twin blazing emerald hyper-velocity plasma rail beams with recoil flare';
  if (slug.includes('impulse') || slug.includes('strike') || slug.includes('aegis') || slug.includes('saviour'))
    return 'boosts forward with bright thruster flares while firing rapid pink beam rifle bolts and sweeping a glowing beam saber';
  if (slug.includes('unicorn') && slug.includes('banshee'))
    return 'flares glowing golden-amber psycho-frame vents across its black armor and fires a devastating beam magnum shockwave';
  if (slug.includes('unicorn') && slug.includes('awakened'))
    return 'radiates blinding luminous emerald psycho-frame crystal energy and unleashes a sweeping emerald beam blast';
  if (slug.includes('unicorn'))
    return 'ignites glowing crimson psycho-frame seams and fires a massive white-hot beam magnum blast with concentric shockwave rings';
  if (slug.includes('exia'))
    return 'blazes with turquoise GN particles and lunges forward slicing cleanly with its gleaming GN Sword blade in bright cyan arcs';
  if (slug.includes('dynames'))
    return 'locks on with a glowing green targeting reticle flare and fires a pinpoint emerald GN sniper beam across the frame';
  if (slug.includes('kyrios'))
    return 'streaks forward with blazing orange-green GN thruster trails firing rapid beam machine-gun bursts and slashing with its claw shield';
  if (slug.includes('virtue'))
    return 'ignites a glowing turquoise GN Field halo and fires a colossal devastating twin GN bazooka plasma cannon blast';
  if (slug.includes('aerial'))
    return 'ignites glowing blue-cyan Permet shell lines and deploys swarming glowing GUND-BIT staves firing synchronized turquoise laser beams';
  if (slug.includes('shining') || slug.includes('rising') || slug.includes('royal'))
    return 'ignites a blazing golden-emerald aura around its right hand and thrusts a blinding Shining Finger energy palm strike forward';
  if (slug.includes('master-gundam'))
    return 'flares crimson-violet Dark Aura energy from its cloak wings and unleashes a devastating glowing Darkness Finger strike';
  if (slug.includes('haow') || slug.includes('neros'))
    return 'bursts forward in fiery martial-arts anime speed lines delivering a blazing energy kick and rapid beam barrage';
  if (slug.includes('nu-gundam'))
    return 'deploys glowing Fin Funnels forming a radiant barrier while firing a piercing pink beam rifle blast';
  if (slug.includes('sazabi'))
    return 'flares massive thrusters launching green funnel bits while sweeping its blazing yellow-green beam tomahawk and chest mega particle cannon';
  if (slug.includes('kshatriya'))
    return 'spreads all four massive winged binders open launching swarms of glowing funnel beams and firing emerald mega particle cannons';
  if (slug.includes('qubeley'))
    return 'flares its sculpted shoulder binders and unleashes a dazzling fan of rose-pink funnel laser beams across the frame';
  if (slug.includes('xi-gundam'))
    return 'blazes with glowing Minovsky flight rings and fires a storm of funnel missiles and massive white-hot beam rifle blasts';
  if (slug.includes('psycho-gundam'))
    return 'charges its chest and fingertip mega-particle cannons and unleashes a towering blinding barrage of golden-red plasma beams';
  if (slug.includes('the-o'))
    return 'surges forward with overwhelming golden-yellow pressure and crosses dual glowing beam sabers in a crushing downward slash';
  if (slug.includes('gp02a'))
    return 'braces its heavy shield and fires its massive shoulder atomic bazooka in a blinding white-gold shockwave flare';
  if (slug.includes('gp01fb'))
    return 'ignites full-burnern twin vernier thrusters in bright blue flames while firing its beam rifle and slashing with a pink beam saber';
  if (slug.includes('gquuuuuux') || slug.includes('gfred'))
    return 'flares electric crimson-violet psycommu lightning arcs and dashes forward swinging a blazing glowing heat axe and beam saber';
  if (slug.includes('char-s-zaku'))
    return 'streaks forward three times faster in crimson thruster trails slashing with a glowing orange-hot heat hawk and machine gun fire';
  if (slug.includes('zaku') || slug.includes('gouf'))
    return 'charges forward firing blazing machine-gun muzzle flashes and swinging a molten glowing heat weapon in flying sparks';
  if (slug.includes('dom') || slug.includes('rick-dom'))
    return 'skims forward at high speed firing its giant bazooka in a fiery orange rocket blast with billowing anime smoke';
  if (slug.includes('guntank'))
    return 'braces its treads and fires twin roaring shoulder artillery cannons and arm autocannons in bright fiery recoil blasts';
  if (slug.includes('jagd-doga') || slug.includes('geara') || slug.includes('gaza') || slug.includes('dra-c'))
    return 'boosts aggressively through battle smoke firing bright yellow-pink beam rifle blasts and slashing with a glowing beam saber';
  if (slug.includes('graze') || slug.includes('maganac') || slug.includes('demi-trainer') || slug.includes('zowort') || slug.includes('cgs') || slug.includes('moebius'))
    return 'charges forward with bright thruster exhaust firing rapid glowing rifle bursts and swinging its melee weapon in sharp anime sparks';

  return 'boosts forward with roaring vernier flames, firing a bright glowing plasma beam rifle blast and sweeping a blazing beam saber in crisp anime speed lines';
}

const POSITIONS = ['Top-left', 'Top-right', 'Bottom-left', 'Bottom-right'];
const sheets = [];

for (let i = 0; i < orderedSlugs.length; i += 4) {
  const sheetNum = Math.floor(i / 4) + 1;
  const id = `sheet-${String(sheetNum).padStart(2, '0')}`;
  const group = orderedSlugs.slice(i, i + 4);
  const panels = group.map((slug, idx) => ({
    index: idx,
    pos: POSITIONS[idx],
    slug,
    name: humanName(slug),
    artPath: path.join(ART_DIR, `${slug}.webp`),
    action: signatureAction(slug),
  }));

  const sheetPng = path.join(SHEETS_DIR, `${id}.png`);
  const filter = [
    '[0:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p0]',
    '[1:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p1]',
    '[2:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p2]',
    '[3:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p3]',
    'color=c=black:s=1920x1080[bg]',
    '[bg][p0]overlay=0:0[b1]',
    '[b1][p1]overlay=972:0[b2]',
    '[b2][p2]overlay=0:552[b3]',
    '[b3][p3]overlay=972:552[out]',
  ].join(';');

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      panels[0].artPath,
      '-i',
      panels[1].artPath,
      '-i',
      panels[2].artPath,
      '-i',
      panels[3].artPath,
      '-filter_complex',
      filter,
      '-map',
      '[out]',
      '-frames:v',
      '1',
      sheetPng,
    ],
    { stdio: 'inherit' }
  );

  const prompt = [
    'Use this 2x2 split-screen image as the exact starting frame.',
    'In a single unbroken 2D cel-shaded Japanese mecha anime animation with NO scene cuts, keep the four quadrants strictly separated by the completely motionless, locked solid-black cross-shaped dividing bars at all times — never move, zoom, or shift the dividing lines, and never let energy beams, sparks, or explosions cross into neighboring panels.',
    'Inside each independent panel simultaneously, animate that exact Master Grade Super Deformed mobile suit launching an explosive signature attack straight out of its starting pose with vibrant anime speed lines and cel-shaded energy flares:',
    ...panels.map((p) => `${p.pos} (${p.name}): ${p.action}.`),
    'Crisp high-frame-rate 2D anime cel-shading matching the starting frame art style. Zero text, zero UI, zero logos, no dialogue.',
  ].join(' ');

  sheets.push({
    id,
    sheetNum,
    sheetPng,
    rawMp4: path.join(RAW_DIR, `${id}.mp4`),
    panels,
    prompt,
  });
}

// Copy already-verified POC MP4 into raw/sheet-01.mp4 if available
const pocRaw = path.resolve('video/raw/attack-poc/flow-grid-raw.mp4');
if (fs.existsSync(pocRaw) && !fs.existsSync(sheets[0].rawMp4)) {
  fs.copyFileSync(pocRaw, sheets[0].rawMp4);
  console.log(`Reused verified POC video for sheet-01: ${sheets[0].rawMp4}`);
}

const planPath = path.join(OUT_DIR, 'plan.json');
fs.writeFileSync(planPath, JSON.stringify({ totalUnits: orderedSlugs.length, totalSheets: sheets.length, sheets }, null, 2));
console.log(`Built ${sheets.length} sheets covering ${orderedSlugs.length} unique units -> ${planPath}`);
