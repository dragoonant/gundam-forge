#!/usr/bin/env node
/**
 * Builds 13 clean 1280x720 2x2 starting-frame PNG grids for the 52 new v0.15.0 Units,
 * and (with --slice) slices generated 1280x720 3s MP4 grids into 52 crisp 640x360 H.264 24fps
 * silent +faststart MP4 attack cut-ins and non-destructively appends them to src/client/attackVideos.ts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const UNITS = [
  ['GD01-008', 'guntank-blue-unit-gd01-008', 'Guntank firing twin shoulder artillery cannons'],
  ['GD01-015', 'ball-blue-unit', 'Ball firing top recoilless cannon with glowing sparks'],
  ['GD01-016', 'jegan-blue-unit', 'Jegan dashing forward firing beam rifle'],
  ['GD01-051', 'kshatriya-red-unit-gd01-051', 'Kshatriya flaring four green binders launching glowing funnels'],
  ['GD02-079', 'rick-dias-white-unit', 'Rick Dias banking sharply firing clay bazooka'],
  ['GD03-003', 'messala-blue-unit', 'Messala diving with blazing blue thrusters firing mega particle cannons'],
  ['GD03-008', 'bolinoak-sammahn-blue-unit', 'Bolinoak Sammahn lunging forward slashing glowing green beam tomahawk'],
  ['GD03-035', 'gfred-red-unit', 'GFreD unleashing crackling magenta psycommu energy rings'],
  ['GD03-056', 'gundam-barbatos-adapt-purple-unit', 'Barbatos Adapt lunging forward swinging massive iron mace'],
  ['GD03-063', '0-gundam-purple-unit', '0 Gundam raising beam rifle surrounded by swirling green GN particles'],
  ['GD04-006', 'v-dash-gundam-blue-unit', 'V-Dash Gundam firing blazing blue overhang mega beam cannon'],
  ['GD04-016', 'zoloat-league-militaire-blue-unit', 'Zoloat bracing amber beam shield firing rapid beam rifle bursts'],
  ['GD04-068', 'silver-bullet-white-unit', 'Silver Bullet launching wired incom hands firing twin laser beams'],
  ['GD05-003', 'waldfeld-s-murasame-blue-unit', 'Waldfeld Murasame skimming forward slashing glowing pink beam saber'],
  ['GD05-004', 'akatsuki-oowashi-blue-unit', 'Mirror-gold Akatsuki deflecting crimson beams in dazzling golden flares'],
  ['GD05-010', 'kira-s-strike-rouge-blue-unit', 'Strike Rouge rocketing forward firing beam rifle with thruster bloom'],
  ['GD05-015', 'm1-astray-shrike-blue-unit', 'M1 Astray Shrike banking sharply firing twin beam bursts'],
  ['GD05-016', 'murasame-blue-unit', 'Murasame accelerating diagonally firing beam rifle through vapor trails'],
  ['GD05-034', 'gaia-gundam-red-unit', 'Gaia Gundam leaping forward slashing twin bright green beam blades'],
  ['GD05-039', 'chaos-gundam-red-unit', 'Chaos Gundam launching twin mobile weapon pods firing laser salvos'],
  ['GD05-040', 'abyss-gundam-red-unit', 'Abyss Gundam firing multi-barrel shoulder beam cannons with lightning'],
  ['GD05-041', 'gaia-gundam-ma-mode-red-unit', 'Gaia Hound mode sprinting forward firing twin back beam cannons'],
  ['GD05-046', 'abyss-gundam-ma-mode-red-unit', 'Abyss submersible mode surging forward through rushing bubble streams'],
  ['GD05-047', 'exass-red-unit', 'Exass banking hard as wired gunbarrel pods fire violet lasers'],
  ['GD05-058', 'shiden-custom-ryusei-go-purple-unit', 'Shiden Custom Ryusei-Go charging forward firing rifle from behind shield'],
  ['GD05-060', 'gundam-flauros-ryusei-go-purple-unit', 'Gundam Flauros unleashing blinding twin shoulder Dainsleif railgun blasts'],
  ['GD05-069', 'gundam-maxter-white-unit', 'Gundam Maxter throwing a blazing golden fiery cyclone uppercut'],
  ['GD05-071', 'gundam-sandrock-custom-ew-white-unit', 'Sandrock Custom EW sweeping twin glowing curved Heat Shotels in snow'],
  ['GD05-077', 'leo-white-unit', 'Leo stepping forward firing rapid muzzle-flashing drum machine gun'],
  ['GD05-079', 'gundam-heavyarms-custom-ew-white-unit', 'Heavyarms Custom EW unleashing twin double-gatling tracer barrages'],
  ['GD06-009', 'gm-custom-blue-unit', 'GM Custom dashing forward firing crisp beam rifle shots'],
  ['GD06-013', 'zaku-ii-f2-efsf-blue-unit', 'Zaku II F2 EFSF advancing firing rapid machine gun rounds in desert dust'],
  ['GD06-014', 'gm-type-c-blue-unit', 'GM Type C boosting forward firing beam spray gun behind shield'],
  ['GD06-016', 'dom-trooper-blue-unit', 'Dom Trooper hover-gliding across snow firing heavy bazooka blast'],
  ['GD06-041', 'neo-lorrnoke-s-windam-jet-striker-red-unit', 'Neo Windam diving through clouds launching blazing wing missiles'],
  ['GD06-047', 'windam-red-unit', 'Windam boosting skyward firing beam rifle shots'],
  ['GD06-053', 'xavier-s-gyan-hakuji-packs-gq-purple-unit', 'Xavier Gyan thrusting gleaming white-gold jousting lance forward'],
  ['GD06-062', 'gyan-hakuji-packs-gq-purple-unit', 'Gyan Hakuji-Packs sprinting forward slashing bright pink beam saber'],
  ['GD06-068', 'gundam-heavyarms-custom-ew-white-unit-gd06-068', 'Heavyarms Custom EW firing full-open chest gatlings and leg missiles'],
  ['GD06-073', 'wing-gundam-zero-ew-white-unit-gd06-073', 'Wing Gundam Zero EW firing blinding blue Twin Buster Rifle beam amidst feathers'],
  ['ST05-006', 'hyakuren-purple-unit', 'Hyakuren lunging forward slashing heavy metallic katana blade'],
  ['ST11-001', 'char-s-z-gok-blue-unit', 'Char ZGok bursting upward out of waterfall slashing silver iron claws'],
  ['ST11-003', 'zock-blue-unit', 'Zock firing blinding yellow torso mega-particle beam across swamp water'],
  ['ST11-007', 'gundam-leopard-purple-unit-st11-007', 'Gundam Leopard power-sliding firing roaring arm gatling cannon'],
  ['ST11-008', 'daughseat-purple-unit', 'Daughseat skimming ocean waves thrusting glowing cyan beam trident'],
  ['ST11-009', 'kapool-purple-unit', 'Kapool lunging forward through splashing water with silver claws'],
  ['ST11-010', 'abyss-gundam-purple-unit', 'Abyss Gundam thrusting glowing green triple beam lance forward'],
  ['ST12-006', 'unicorn-gundam-02-banshee-destroy-mode-purple-unit', 'Banshee Destroy Mode roaring with blazing golden psychoframe firing beam magnum'],
  ['ST13-001', 'qubeley-green-unit', 'Qubeley launching swirling pink glowing funnels firing crisscross lasers'],
  ['ST13-006', 'gundam-aerial-red-unit', 'Gundam Aerial firing beam rifle as orbiting shield bit-staves unleash blue lasers'],
  ['ST13-008', 'gundam-throne-zwei-red-unit', 'Throne Zwei swinging giant Buster Sword as crimson Fang drones streak forward'],
  ['ST14-005', 'g-falcon-dx-white-unit', 'G-Falcon DX charging golden solar wings firing colossal twin Satellite Cannon beams'],
];

const MASTERS_DIR = path.resolve('art/masters');
const GRID_DIR = path.resolve('art/video-grids');
const RAW_VID_DIR = path.resolve('art/video-grids/raw');
const OUT_VID_DIR = path.resolve('public/video/attacks');
fs.mkdirSync(GRID_DIR, { recursive: true });
fs.mkdirSync(RAW_VID_DIR, { recursive: true });
fs.mkdirSync(OUT_VID_DIR, { recursive: true });

const doSlice = process.argv.includes('--slice');

const grids = [];
for (let i = 0; i < UNITS.length; i += 4) {
  const num = String(Math.floor(i / 4) + 1).padStart(2, '0');
  grids.push({
    id: `v15-grid-${num}`,
    png: path.join(GRID_DIR, `v15-grid-${num}.png`),
    rawMp4: path.join(RAW_VID_DIR, `v15-grid-${num}.mp4`),
    items: UNITS.slice(i, i + 4).map(([cardId, slug, action]) => ({ cardId, slug, action })),
  });
}

if (!doSlice) {
  for (const g of grids) {
    const tiles = await Promise.all(
      g.items.map(it =>
        sharp(path.join(MASTERS_DIR, `${it.slug}.png`))
          .resize(636, 356, { fit: 'cover', position: 'attention' })
          .png()
          .toBuffer()
      )
    );
    await sharp({
      create: { width: 1280, height: 720, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
    })
      .composite([
        { input: tiles[0], left: 2, top: 2 },
        { input: tiles[1], left: 642, top: 2 },
        { input: tiles[2], left: 2, top: 362 },
        { input: tiles[3], left: 642, top: 362 },
      ])
      .png()
      .toFile(g.png);
    console.log(`[GRID PNG] ${g.id} -> ${g.items.map(x => x.cardId).join(', ')}`);
  }
  fs.writeFileSync(path.join(GRID_DIR, 'v15-grids-plan.json'), JSON.stringify(grids, null, 2), 'utf8');
  console.log(`Built ${grids.length} 1280x720 2x2 grids (${UNITS.length} Units).`);
  process.exit(0);
}

// --slice mode: slice every generated 1280x720 grid MP4 into 4 crisp 640x360 H.264 24fps 3s silent MP4s
function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

const newByCard = {};
const newBySlug = {};
let sliced = 0;

for (const g of grids) {
  if (!fs.existsSync(g.rawMp4) || fs.statSync(g.rawMp4).size < 10_000) {
    console.warn(`[SKIP] Missing raw grid MP4: ${g.rawMp4}`);
    continue;
  }
  const crops = [
    'crop=628:350:6:5',
    'crop=628:350:646:5',
    'crop=628:350:6:365',
    'crop=628:350:646:365',
  ];
  for (let q = 0; q < g.items.length; q++) {
    const it = g.items[q];
    const outPath = path.join(OUT_VID_DIR, `${it.slug}.mp4`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        g.rawMp4,
        '-t',
        '3',
        '-vf',
        `${crops[q]},scale=640:360:flags=lanczos`,
        '-r',
        '24',
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '27',
        '-preset',
        'medium',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { stdio: 'inherit' }
    );
    const url = `./video/attacks/${it.slug}.mp4?v=${sha256(outPath)}`;
    newByCard[it.cardId] = url;
    newBySlug[it.slug] = url;
    sliced++;
  }
  console.log(`[SLICED] ${g.id} -> 4 MP4s`);
}

// Safely merge into src/client/attackVideos.ts without dropping a single existing entry!
const vidTsPath = path.resolve('src/client/attackVideos.ts');
let src = fs.readFileSync(vidTsPath, 'utf8');

function mergeRecord(source, marker, additions) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Marker not found: ${marker}`);
  const objStart = source.indexOf('{', start);
  const objEnd = source.indexOf('\n};', objStart) + 2;
  const existing = JSON.parse(source.slice(objStart, objEnd));
  Object.assign(existing, additions);
  const sorted = Object.fromEntries(Object.entries(existing).sort(([a], [b]) => a.localeCompare(b)));
  return source.slice(0, objStart) + JSON.stringify(sorted, null, 2) + source.slice(objEnd);
}

src = mergeRecord(src, 'export const ATTACK_VIDEO_BY_CARD_ID: Record<string, string> = ', newByCard);
src = mergeRecord(src, 'export const ATTACK_VIDEO_BY_SLUG: Record<string, string> = ', newBySlug);
fs.writeFileSync(vidTsPath, src, 'utf8');
console.log(`DONE: sliced & wired ${sliced} Unit attack cut-in MP4s into src/client/attackVideos.ts.`);
