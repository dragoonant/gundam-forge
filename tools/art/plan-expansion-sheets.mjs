#!/usr/bin/env node
/**
 * HISTORY: made the current art. Its shared COLOR_BG backdrops break Rule 41, so do not plan new art
 * with it; write scenes in scenes.json and use gen-scene-sheet.mjs instead.
 *
 * Plans expansion 3x3 Card Art Sheets (ONLY missing slugs — preserves all 162 existing WebPs!).
 * Writes art/audition/gemini/expansion-sheets-plan.json with complete 280-card + 14-token mapping
 * and exact Nano Banana MGSD/Chibi/Cel-Shaded prompts for the 12 new 3x3 sheets.
 */
import fs from 'node:fs';
import path from 'node:path';

const cardsSrc = fs.readFileSync(path.resolve('src/data/cards.ts'), 'utf8');
const match = cardsSrc.match(/export const CARDS: Record<string, CardDef> = (\{[\s\S]*?\n\});/);
if (!match) throw new Error('Could not parse CARDS from src/data/cards.ts');
const CARDS = JSON.parse(match[1]);

const origPlanPath = path.resolve('art/audition/gemini/sheets-plan.json');
const origPlan = fs.existsSync(origPlanPath) ? JSON.parse(fs.readFileSync(origPlanPath, 'utf8')) : { cardIdToSlug: {} };

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/∀/g, 'turn-a')
    .replace(/ξ/g, 'xi')
    .replace(/ü/g, 'u')
    .replace(/ä/g, 'a')
    .replace(/ⅱ/g, 'ii')
    .replace(/ⅰ/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const COLOR_BG = {
  Blue: 'starlit blue orbital space colony backdrop with glowing cyan thruster trails',
  Green: 'emerald nebula deep-space asteroid field with dramatic tactical spotlighting',
  Red: 'blazing crimson colony battle sky with glowing plasma embers and debris',
  White: 'brilliant high-altitude orbital sunlight above Earth curvature and white clouds',
  Purple: 'dramatic violet-indigo twilight battlefield with glowing magenta energy sparks',
};

const COLOR_ARMOR = {
  Blue: 'cobalt blue, white, and gold-trimmed',
  Green: 'olive-emerald green and dark gunmetal',
  Red: 'crimson-scarlet and gold-accented',
  White: 'gleaming pearl-white, navy, and gold-crested',
  Purple: 'royal violet, charcoal-slate, and gold-lined',
};

const UNIT_HINTS = {
  "Zechs' Leo": 'sleek cobalt-blue and white OZ commander Leo mobile suit with square emerald sensor head, large shield, and beaming saber',
  "Char's Gelgoog": 'iconic salmon-pink and crimson Zeon commander mobile suit with flared bell skirts, horned commander head, twin-blade yellow beam naginata, and blue-and-yellow shield',
  'Rick Dom': 'bulky royal-purple and charcoal heavy space hover mobile suit with glowing pink mono-eye cross visor and giant rocket bazooka',
  'Duel Gundam (Assault Shroud)': 'heavily armored navy-blue and silver-grey Assault Shroud over-armor mobile suit with right shoulder railgun, left missile pod, and beam rifle',
  'Buster Gundam': 'rugged olive-green and burnt-orange heavy artillery mobile suit combining its twin hip-mounted high-energy sniper rifle and anti-armor shotgun into a massive long cannon',
  'Blitz Gundam': 'sleek pitch-black, crimson, and gold stealth ninja mobile suit with Mirage Colloid shimmer, Trikeros shield beam saber, and Gleipnir grappling claw',
  'Duel Gundam': 'crisp pearl-white, pale-blue, and orange-accented agile GAT-X mobile suit with golden V-crest, beam rifle, and shield',
  'BuCUE': 'sleek crimson-and-black quadrupedal mechanical beast-wolf mobile suit with dual dorsal missile pods and glowing pink jaw beam fangs',
  'Darilbalde': 'vivid scarlet-crimson armored Jeturk mobile suit with long white sweeping horn crests, floating red shoulder shield drones, and glowing green beam javelin',
  'Gundam Lfrith': 'clean white and vibrant magenta-pink prototype mobile suit with glowing luminous pink Permet circuit chest plates and detachable bit-on shield staves',
  'Gundam Epyon': 'ferocious dark-crimson and midnight-navy winged demon mobile suit with huge mechanical bat wings, giant blazing emerald beam sword, and segmented dragon heat rod whip',
  'Tallgeese': 'regal pure-white, black, and gold Roman-centurion mobile suit with sweeping golden plumed helmet crest, huge Vernier twin shoulder boosters, and long Dober Gun cannon',
  'Elmeth': 'sleek emerald-green and white bell-shaped Newtype mobile armor hovering majestically with glowing golden remote bit pods orbiting in psychic light trails',
  'Gundam AGE-1 Normal': 'heroic white, cobalt, and red sleek mobile suit with emerald glowing A-chest emblem, sharp V-crest, and DODS beam rifle',
  'Gundam AGE-1 Spallow': 'agile midnight-navy and white ninja high-speed mobile suit slashing rapidly with its sleek Shigal Blade knife',
  'Gundam AGE-1 Titus': 'heavily muscled crimson-red and white brawler mobile suit with glowing pink plasma beam spikes flaring from both massive shoulders and knees',
  'Gundam X': 'heroic white, cobalt, and gold mobile suit with massive X-shaped silver-cyan solar reflector wings deployed wide, charging its blazing shoulder Satellite Cannon',
  'Gundam Airmaster': 'bright crimson-red and white sleek aerial fighter mobile suit with swept jet wings wielding dual buster rifles mid-flight',
  'Gundam Leopard': 'heavy teal-green and white fire-support mobile suit with left-arm giant multi-barrel gatling gun, chest missiles, and shoulder cannons firing',
  'Jenice Custom': 'rugged purple-slate and charcoal mercenary custom mobile suit with mono-eye visor, heat hawk, and machine gun',
  'Gundam Kimaris': 'noble lavender-white and royal-purple knightly mobile suit charging forward with its gigantic Gungnir jousting lance and armored leg boosters',
  "Gaelio's Schwalbe Graze": 'sleek royal-violet and white commander high-mobility mobile suit with sharp finned helmet and gleaming knightly lance',
  'Gundam NT-1': 'crisp pure-white and cobalt-blue prototype Federation mobile suit firing a hidden forearm gatling gun with glowing emerald optic eyes and clean tricolor shield',
  'Kämpfer': 'aggressive deep metallic-blue Zeon assault mobile suit bristling with white shoulder spikes, twin giant bazookas, shotgun, and glowing orange chain mine whip',
  'Altron Gundam': 'emerald-green, white, and red martial-arts mobile suit with twin extending dragon-head fang arms flaming orange and spinning twin emerald beam trident',
  'Gundam AGE-2 Normal': 'sleek white, cobalt, and gold winged mobile suit with four angular swept shoulder wing binders aiming a powerful Hyper DODS rifle',
  'Providence Gundam': 'menacing silver-grey, dark-navy, and gold heavy boss mobile suit with a colossal circular turtle-shell dorsal DRAGOON pod launching a storm of glowing laser funnels',
  'Ξ Gundam (Flight Form)': 'massive angular white, navy, and gold futuristic mobile suit soaring at supersonic altitude surrounded by crackling golden Minovsky Flight energy rings and funnel missiles',
  'Gundam Exia (Trans-Am)': 'blazing luminous rose-crimson and neon-pink glowing Trans-Am aura mobile suit streaking at afterimage speed with an electrified GN Sword and shimmering red particles',
  'Zeydra': 'sleek crimson-red alien dragon-like Vagan mobile suit with glowing green eyes, tail-blade sword, and blazing palm beam cannon',
  'Zedas R': 'menacing deep-crimson and black predatory high-speed Vagan mobile suit with swept bat-wings and razor tail sword',
  'Penelope (Flight Form)': 'colossal white, blue, and gold dragon-like heavy flight mobile suit enveloped in sweeping aerodynamic Fixed Flight armor panels streaking through clouds with funnel missiles',
  'Victory Gundam': 'compact crisp white, cobalt, and crimson League Militaire mobile suit with glowing pink beam shield and bright hexagonal beam saber',
  'Zeong': 'towering blue-grey, navy, and gold legless Newtype space boss mobile suit with horned mono-eye head firing blinding yellow beams from both detached wire-guided five-finger hands',
  'Gundam Pharact': 'sleek dark-indigo, slate, and cyan-trimmed sniper mobile suit with wide sweeping wing thrusters, floating stun bit drones, and long Corvus beam arquebus rifle',
  'GN Armor Type-D (Trans-Am)': 'colossal glowing crimson-pink Trans-Am armed heavy fortress unit docked around a sniper Gundam, firing massive twin emerald-and-red GN mega beam cannons',
  'Gundam Aerial Rebuild': 'upgraded emerald-and-white academy mobile suit with glowing teal Permet chest circuits aiming a massive combined multi-barrel beam rifle surrounded by floating bit staves',
  'Neo Zeong': 'colossal towering crimson-red and gold mobile armor hull fortress with six massive articulated multi-arms and a glowing golden psychic halo ring behind its shoulders',
  'Gundam DX': 'majestic white, obsidian-navy, and blazing-gold mobile suit with huge golden honeycombed reflector wings spread wide, firing its devastating Twin Satellite Cannon',
  'Gundam Virtue (Trans-Am)': 'hulking bulky white-and-black heavy mobile suit blazing entirely with luminous magenta-crimson Trans-Am overdrive light, unleashing a colossal GN Bazooka burst',
  '∀ Gundam': 'iconic sleek pearl-white mobile suit with unmistakable sweeping white crescent mustache faceplate, cobalt chest cross, glowing emerald eyes, beam rifle, and rainbow Moonlight Butterfly shimmer',
  'Flat (Militia)': 'curious rounded mint-teal and silver insectoid streamlined Militia mobile suit with sleek dome visor and sonic emitter',
  'Borjarnon': 'vintage olive-green Militia relic mobile suit with mono-eye snout cables, spiked shoulder, and classic machine gun under bright blue Earth sky',
  'V2 Gundam': 'radiant white, royal-blue, and gleaming-gold mobile suit igniting massive sweeping blazing translucent gold-and-cyan V-shaped Wings of Light across starry space',
  'Gundam Calibarn': 'pristine stark-white witch mobile suit glowing with dazzling iridescent rainbow Permet Score Eight circuit veins across its chest, riding a massive white Variable Rod Rifle broomstick thruster',
  'Gundam AGE-2 Double Bullet': 'bold white, crimson-red, and navy twin-wing mobile suit with massive twin shoulder-mounted hyper beam cannons firing simultaneously',
  'Gundam Schwarzette': 'striking stark-white, obsidian-black, and pale-violet knightly mobile suit with circular halo horn crest wielding a colossal Guardian greatsword-sheath',
  'Michaelis': 'regal lavender-white and royal-purple fencing mobile suit with ornate curved knight crest and giant golden right-arm Beam Bracer claw launching wire-guided beams',
  "Elpeo Ple's Qubeley Mk-Ⅱ": 'striking obsidian-black, neon-pink, and gold organic-styled Newtype mobile suit with huge sweeping black shoulder wing binders and glowing pink funnels',
  'Turn X': 'alien asymmetrical mint-sage-green and teal ancient war-machine mobile suit with X-shaped chest scar, glowing eye slit, and its detached shining right claw hand crackling with Shining Finger plasma',
  'Zssan': 'compact bright-yellow and olive heavy artillery mobile suit bristling with open chest, shoulder, and booster missile pods',
  'ZZ Gundam': 'heroic bulky white, cobalt, and crimson super-heavy mobile suit with iconic golden forehead High Mega Cannon charging blinding golden-cyan beam energy and swinging a gigantic hyper beam saber',
  'Gundam Bael': 'noble pure-white, cobalt, and gold angelic winged knight mobile suit with twin swept aero-wings, blazing golden V-horns, dual-wielding gleaming gold-hilted Bael Swords',
  'Zeta Gundam': 'iconic sleek angular white, navy, and crimson transforming mobile suit with sharp pointed flying-armor wings, long hyper mega launcher, and glowing pink beam saber',
  'Gundam Vidar': 'sleek cerulean-blue and midnight-black aristocratic duelist mobile suit with dual hip burst-saber holsters, knee hunter blades, and glowing blue visor eyes',
  'Gundam Kimaris Vidar': 'imposing royal-purple, silver-white, and gold heavily armored knight mobile suit wielding a colossal drill-lance shield and dual sub-arm shields',
  "Julieta's Reginlaze": 'vivid emerald-green and white agile Gjallarhorn ace mobile suit dual-wielding twin curved gauntlet blades',
  'Hyaku-Shiki': 'dazzling gleaming metallic-gold high-mobility mobile suit with sleek black-and-red inner accents, cool glowing emerald visor shades, swept golden wing binders, and beam rifle',
  'SUMO Gold Type': 'majestic gleaming metallic-gold curved dome-headed Royal Guard mobile suit with glowing emerald cross-visor, golden heat fan, and crackling yellow IF Bunker beam fist',
  'Aries': 'sleek navy-blue and charcoal aerial flight OZ mobile suit with wide folding jet wing pack and chain rifle diving through clouds',
  'Messer Type-F01': 'bulky rust-crimson and dark-slate heavy commander mobile suit with wide sloped shoulder armor, glowing mono-eye, and beam rifle descending through night clouds',
  'Penelope': 'colossal ornate white, cobalt, and gold heavy flight-armored mobile suit with towering dragon-crest cowl, wide wing binders, and beam rifle firing over ocean clouds',
  'Gustav Karl Type-00': 'heavily armored chunky slate-blue and off-white Federation security mobile suit with thick shoulder shield and grenade launcher',
};

const PILOT_HINTS = {
  'Chang Wufei': 'chibi fierce martial-arts male pilot with long black ponytail, determined sharp eyes, wearing a traditional blue-and-yellow Chinese tunic',
  'Yzak Jule': 'chibi fiery proud male pilot with spiky silver-white hair, narrow bandage scar across cheek, in a vivid crimson-and-black ZAFT elite red-coat uniform',
  'Dearka Elthman': 'chibi confident tan-skinned male pilot with tousled light-brown hair and cheeky smirk in a crimson-and-black ZAFT red-coat uniform',
  'Flit Asuno': 'chibi earnest young boy pilot with bright teal-green hair and big hopeful eyes in a crisp white-and-blue pilot flight jacket',
  'Lalah Sune': 'chibi serene mystical Indian young female Newtype pilot with long flowing emerald-green hair, crimson forehead bindi jewel, golden teardrop earrings, in a flowing pale-yellow dress',
  'Garrod Ran & Tiffa Adill': 'chibi energetic brown-haired boy pilot in red-white jacket smiling protectively beside a gentle silver-haired girl with soft green eyes in a cream dress, both framed together',
  'Christina Mackenzie': 'chibi warm cheerful female Federation test pilot with wavy amber-orange hair and bright emerald eyes in a crisp white-and-pink test flight suit',
  'Asemu Asuno': 'chibi spirited young male pilot with bright golden-blonde hair and determined eyes in a white-and-crimson Earth Federation pilot suit',
  'Mikhail Kaminsky': 'chibi rugged veteran Zeon commando pilot with weathered brown hair, stubble, and confident smirk in an olive-green Cyclops Team flight jacket',
  'Rau Le Creuset': 'chibi enigmatic long-haired platinum-blonde commander wearing a sleek metallic silver-white full-face mask and pristine white-and-gold ZAFT commander coat',
  'Zeheart Galette': 'chibi regal silver-haired Vagan commander wearing a sleek crimson-and-gold half-visor mask and flowing crimson royal military cape',
  'Üso Ewin': 'chibi bright-eyed brown-haired boy pilot in a crisp blue-and-yellow League Militaire normal suit with red helmet under arm',
  'Suletta Mercury': 'chibi radiant cheerful female pilot with voluminous red-orange hair, thick cute eyebrows, wearing a green-and-gold academy normal suit surrounded by rainbow shimmer',
  'Loran Cehack': 'chibi kind gentle dark-skinned pilot with long flowing silver-white hair and emerald eyes in a crisp white-and-blue Militia flight uniform',
  'Lauda Neill': 'chibi intense dark-haired pilot with bangs covering one eye in a sleek dark-green and gold Jeturk academy officer uniform',
  'Elpeo Ple': 'chibi adorable energetic young girl pilot with short wavy auburn hair and huge sparkling eyes in a bright pink-and-white Neo Zeon pilot suit',
  'Gym Ghingnham': 'chibi flamboyant theatrical wild-haired blonde warrior commander with manic battle grin in an ornate emerald-and-gold samurai-styled military tunic with katana',
  'Judau Ashta': 'chibi brash upbeat brown-haired teenage pilot with spiked hair and huge fearless grin in an orange-and-white AEUG flight jacket',
  'McGillis Fareed': 'chibi cold charismatic blonde ace commander in an ornate crimson-and-gold trimmed ceremonial Gjallarhorn knight coat with piercing blue eyes',
  'Vidar': 'chibi mysterious blonde masked knight pilot wearing a sleek midnight-blue and gold aristocratic half-mask and crimson-lined Gjallarhorn coat',
  'Harry Ord': 'chibi cool stylish dark-haired Royal Guard captain wearing sleek tinted blue sunglasses and an ornate golden-trimmed white military coat',
  'Zechs Merquise': 'chibi majestic long-haired blonde ace pilot wearing an iconic white-and-silver visor mask and crisp cobalt-blue OZ aristocrat uniform with gold trim',
  'Hathaway Noa': 'chibi earnest dark-brown-haired young pilot with quiet resolute eyes in a sleek crimson-and-white Mafty flight normal suit',
  'Lane Aim': 'chibi confident young Federation ace pilot with swept sandy-brown hair in a sharp cobalt-blue and white Circe Unit pilot uniform',
};

const SUPPORT_HINTS = {
  'Zanzibar': 'sleek emerald-green and white atmospheric Zeon mobile cruiser warship with swept delta wings launching through glowing reentry clouds',
  'Gamow': 'imposing crimson-and-gunmetal ZAFT Nazca-class high-speed space destroyer warship accelerating through starry space with twin plasma engines blazing',
  '9th Tactical Testing Sector': 'high-tech orbital space testing hangar and illuminated mobile-suit calibration bay surrounded by glowing emerald holographic telemetry rings',
  'Freeden Ⅱ': 'sturdy cobalt-and-violet heavy space carrier battleship cruising through deep starry void with glowing catapult launch rails',
  'Argama': 'iconic sleek white, crimson, and grey AEUG assault carrier warship with twin rotating gravity habitation wheels cruising through space',
  'Skipjack-class Warship': 'sleek crimson-and-white Gjallarhorn orbital patrol frigate with clean armored prow flying across Martian space',
  'Davao': 'dramatic sunlit tropical coastal resort city skyline and ocean bay with gleaming Federation mobile-suit transport hovering over turquoise water',
  'First Contact': 'iconic awe-inspiring anime moment of a towering white mobile suit extending a gentle hand toward a glowing orbital sunrise over Earth',
  'The Desert Tiger': 'fierce crimson-and-gold sandstorm charge of armored desert mobile suits roaring across golden dunes with glowing beam cannons blazing',
  'The Witch and the Bride': 'luminous ethereal scene of shimmering cyan-and-gold Permet light ribbons swirling around a proud white mobile suit raising its glowing shield',
  'AGE Device': 'glowing high-tech emerald-and-white crystalline tactical data drive projecting dazzling holographic mobile-suit blueprints in midair',
  'God of War Ghingnham': 'explosive emerald-and-gold shockwave of crackling plasma lightning erupting around a fierce silhouette drawing a blazing warrior blade',
  'Familial Love': 'dramatic radiant golden-crimson energy surge shielding two heroic mobile suits standing back-to-back amid blazing sparks',
  'Siege Ploy': 'tactical orbital pincer maneuver with cobalt-blue laser target grids and synchronized thruster trails closing in from above',
  'Lady Luck': 'dazzling crimson-and-gold orbital flare erupting across storm clouds as a sleek winged mobile suit dives through blinding lightning',
};

function buildSubject(entry) {
  const { name, type, color, id } = entry;
  const bg = COLOR_BG[color] ?? 'dramatic orbital starfield backdrop with glowing energy trails';
  if (type === 'PILOT') {
    const base = PILOT_HINTS[name] ?? `chibi 2D Japanese anime mecha pilot character in ${COLOR_ARMOR[color] ?? 'tactical'} flight suit with expressive eyes`;
    return `${base}, set against a ${bg}`;
  }
  if (type === 'BASE' || type === 'COMMAND') {
    const base = SUPPORT_HINTS[name] ?? `dramatic cel-shaded anime mecha ${type.toLowerCase()} scene with ${COLOR_ARMOR[color] ?? 'armored'} styling`;
    return `${base}, ${bg}`;
  }
  const base = UNIT_HINTS[name] ?? `${COLOR_ARMOR[color] ?? 'armored'} heroic mobile suit with glowing optic visor and beam weapon`;
  return `${base}, dynamic heroic action pose in a ${bg} (variant ${id.slice(0, 4)})`;
}

function buildSheetPrompt(sheet) {
  const cards = sheet.cards;
  const cat = sheet.category;
  let styleNote;
  let itemPrefix;
  if (cat === 'UNIT') {
    styleNote =
      'Unified art style across all 9 panels: high-detail 2D Japanese anime mecha collector illustration ' +
      'with Master Grade Super Deformed (MGSD) proportions — heroic large finely-sculpted mechanical armored head ' +
      'with crisp V-crest and glowing optic visor, intricate layered Master Grade armor panel lines, vents, ' +
      'exposed mechanical inner-frame pistons, broad heroic armored shoulders, compact sturdy articulated limbs, ' +
      'and dynamic oversized beam weapons. Razor-clean tapered cel ink lineart, rich multi-step glossy cel shading, ' +
      'vivid rim highlights, dramatic orbital lighting, pure 2D anime key-visual aesthetic, completely wordless and untitled.';
    itemPrefix = 'MGSD Master Grade Super Deformed mecha mobile suit: ';
  } else if (cat === 'PILOT') {
    styleNote =
      'Unified art style across all 9 panels: vibrant glossy 2D Japanese anime chibi character illustration ' +
      'matching super-deformed mecha card art — expressive 2.5-head chibi proportions, big luminous anime eyes, ' +
      'crisp tapered black cel ink lineart, rich multi-step cel shading, dramatic cockpit and space-hangar rim lighting, ' +
      'dynamic energetic poses, pure 2D Japanese anime collector card aesthetic, completely wordless and untitled.';
    itemPrefix = 'Chibi 2D anime pilot character: ';
  } else {
    styleNote =
      'Unified art style across all 9 panels: dramatic theatrical 2D Japanese mecha anime collector key-visual illustration, ' +
      'razor-clean tapered ink lineart, rich multi-step cel shading, luminous plasma beam glows, crisp mechanical detail, ' +
      'sweeping space-colony and orbital warship cinematography, completely wordless and untitled.';
    itemPrefix = '2D Japanese mecha anime scene: ';
  }

  const lines = [
    'An exact, rigid, edge-to-edge 3 columns by 3 rows (3x3) grid sheet containing 9 completely separate, ' +
      'independent 4:3 rectangular 2D Japanese anime collector illustrations, separated strictly by razor-thin ' +
      'uniform solid black (#000000) straight grid divider lines (4 pixels wide) with zero outer margin, zero padding, ' +
      'zero borders, zero rounded corners, zero text, zero letters, zero numbers, wordless and untitled. Every single ' +
      'one of the 9 panels is an exact equal one-third width by one-third height rectangle filled edge-to-edge with its ' +
      'own distinct scene, lighting, and background.',
    '',
    styleNote,
    '',
    'Exact 9 panels (left-to-right, top-to-bottom):',
  ];

  for (let idx = 0; idx < 9; idx++) {
    const row = Math.floor(idx / 3) + 1;
    const col = (idx % 3) + 1;
    if (idx < cards.length) {
      lines.push(`Row ${row} Column ${col}: ${itemPrefix}${cards[idx].subject}.`);
    } else {
      lines.push(`Row ${row} Column ${col}: Solid uniform flat pitch-black (#000000) empty panel.`);
    }
  }
  return lines.join('\n');
}

const existingWebps = new Set(
  fs.readdirSync(path.resolve('public/art/cards')).map(f => f.replace(/\.webp$/, ''))
);

const cardIdToSlug = { ...origPlan.cardIdToSlug };
const keyToSlug = new Map();
const missingItems = [];

for (const c of Object.values(CARDS).sort((a, b) => a.id.localeCompare(b.id))) {
  const vKey = `${c.type}|${c.color}|${c.name}`;
  let slug = cardIdToSlug[c.id] || keyToSlug.get(vKey);
  if (!slug) {
    slug = slugify(`${c.name}-${c.color}-${c.type}`);
    keyToSlug.set(vKey, slug);
  } else {
    keyToSlug.set(vKey, slug);
  }
  cardIdToSlug[c.id] = slug;
  if (!existingWebps.has(slug) && !missingItems.some(m => m.slug === slug)) {
    missingItems.push({
      slug,
      name: c.name,
      type: c.type,
      color: c.color,
      id: c.id,
      subject: buildSubject(c),
    });
  }
}

// Ensure all 14 tokens are mapped cleanly (existing + 5 new expansion tokens!)
cardIdToSlug['EX-BASE'] = cardIdToSlug['EX-BASE'] || 'token-ex-base';
cardIdToSlug['T-FATUM-00'] = cardIdToSlug['T-FATUM-00'] || 'token-t-fatum-00';
cardIdToSlug['T-MASTER-ASIA'] = cardIdToSlug['T-MASTER-ASIA'] || 'token-t-master-asia';
cardIdToSlug['T-GUNDAM'] = cardIdToSlug['ST01-001'];
cardIdToSlug['T-GUNCANNON'] = cardIdToSlug['ST01-004'];
cardIdToSlug['T-GUNTANK'] = cardIdToSlug['ST01-004'];
cardIdToSlug['T-ZAKU-II'] = cardIdToSlug['ST03-008'];
cardIdToSlug['T-CHARS-ZAKU-II'] = cardIdToSlug['ST03-006'];
// 5 new expansion tokens mapped to their exact parent suit artwork:
cardIdToSlug['T-PARTS'] = cardIdToSlug['GD04-003']; // Victory Gundam Parts
cardIdToSlug['T-TURN-X-ARMS'] = cardIdToSlug['GD06-019']; // Turn X (Arms)
cardIdToSlug['T-TURN-X-LEGS'] = cardIdToSlug['GD06-019']; // Turn X (Legs)
cardIdToSlug['T-WIRE-ARM'] = cardIdToSlug['GD04-017']; // Zeong Wire-Guided Arm
cardIdToSlug['T-ZEONG-HEAD'] = cardIdToSlug['GD04-017']; // Zeong (Head)

const unitBucket = missingItems.filter(x => x.type === 'UNIT');
const pilotBucket = missingItems.filter(x => x.type === 'PILOT');
const supportBucket = missingItems.filter(x => x.type === 'BASE' || x.type === 'COMMAND');

const sheets = [];
let sheetNum = 1;
function chunkBucket(items, category) {
  for (let i = 0; i < items.length; i += 9) {
    const slice = items.slice(i, i + 9);
    const id = `exp-sheet-${String(sheetNum).padStart(2, '0')}`;
    const sh = {
      id,
      category,
      file: `art/audition/gemini/${id}.png`,
      cards: slice,
    };
    sh.prompt = buildSheetPrompt(sh);
    sheets.push(sh);
    sheetNum++;
  }
}

chunkBucket(unitBucket, 'UNIT');
chunkBucket(pilotBucket, 'PILOT');
chunkBucket(supportBucket, 'SUPPORT');

const outPath = path.resolve('art/audition/gemini/expansion-sheets-plan.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      totalCardsAndTokens: Object.keys(cardIdToSlug).length,
      newUniqueArtworks: missingItems.length,
      sheetsCount: sheets.length,
      buckets: { UNIT: unitBucket.length, PILOT: pilotBucket.length, SUPPORT: supportBucket.length },
      cardIdToSlug,
      sheets,
    },
    null,
    2
  ),
  'utf8'
);

console.log(
  `Planned ${sheets.length} expansion 3x3 sheets (${missingItems.length} new artworks: UNIT=${unitBucket.length}, PILOT=${pilotBucket.length}, SUPPORT=${supportBucket.length}). Total mapped IDs: ${Object.keys(cardIdToSlug).length}.`
);
for (const sh of sheets) {
  console.log(`  ${sh.id} [${sh.category}] (${sh.cards.length}/9): ${sh.cards.map(c => c.name).join(', ')}`);
}
