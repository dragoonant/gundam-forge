#!/usr/bin/env node
/**
 * HISTORY: made the current art. Its shared COLOR_BG backdrops break Rule 41, so do not plan new art
 * with it; write scenes in scenes.json and use gen-scene-sheet.mjs instead.
 *
 * Plans Gemini Nano Banana 3 4K 3x3 Card Sheets (9 cards per API call) for Gundam Forge.
 * Groups strictly by category (UNIT -> MGSD Mecha sheets, PILOT -> Chibi Pilot sheets,
 * BASE/COMMAND -> Warship & Tactical Action sheets) so every sheet holds 100% style purity!
 * Writes art/audition/gemini/sheets-plan.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const cardsSrc = fs.readFileSync(path.resolve('src/data/cards.ts'), 'utf8');
const match = cardsSrc.match(/export const CARDS: Record<string, CardDef> = (\{[\s\S]*?\n\});/);
if (!match) throw new Error('Could not parse CARDS from src/data/cards.ts');
const CARDS = JSON.parse(match[1]);

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/ξ/g, 'xi')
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
  Purple: 'dramatic violet-indigo Martian orbital twilight with glowing magenta energy sparks',
};

const COLOR_ARMOR = {
  Blue: 'cobalt blue, white, and gold-trimmed',
  Green: 'olive-emerald green and dark gunmetal',
  Red: 'crimson-scarlet and gold-accented',
  White: 'gleaming pearl-white, navy, and gold-crested',
  Purple: 'royal violet, charcoal-slate, and gold-lined',
};

// Hand-crafted visual anchors for iconic hero mobile suits, pilots, bases, and commands
const VISUAL_HINTS = {
  // Iconic Units (MGSD Mecha visual cues)
  'Gundam': 'classic white, blue, red, and yellow heroic armored mobile suit with twin golden V-fin crest, red chin vent, glowing yellow eyes, white-and-red cross shield, and glowing pink beam saber',
  'Gundam (MA Form)': 'classic white-blue-red armored mobile suit transforming mid-flight with booster core jet thrusters and glowing beam rifle',
  'Guntank': 'blue and white armored artillery tank-tread mobile suit with dual shoulder-mounted long recoil cannons and transparent cockpit dome head',
  'GM': 'clean red-and-white Federation grunt mobile suit with emerald-green square optic visor, compact beam spray gun, and red-white shield',
  'Gundam Aerial (Permet Score Six)': 'sleek white-and-blue futuristic academy mobile suit with glowing luminous cyan circuit shell panels across chest and thighs, blue-white shield bit staves orbiting in formation',
  'Gundam Aerial Rebuild': 'heavily upgraded navy-white futuristic mobile suit wielding a massive multi-barrel combined beam rifle with glowing cobalt-blue circuit chest plates and flight backpack',
  'Demi Trainer': 'compact pastel-beige and slate industrial academy trainer mobile suit with rounded camera head, stubby antenna, and practice rifle',
  'Zowort': 'angular charcoal-grey and teal armored aerospace mobile suit with sleek flight thrusters and visor head',
  'Wing Gundam': 'heroic white, cobalt, and crimson winged mobile suit with sweeping angular aero-wings, golden V-crest, green chest orb, and long buster rifle',
  'Wing Gundam (Bird Mode)': 'white-blue-red winged mobile suit transformed into high-speed sleek aerospace jet bird mode streaking through clouds with blazing cyan thrusters',
  'Wing Gundam Zero': 'majestic white-and-blue winged mobile suit firing twin linked buster rifles with massive swept white armor wing binders and glowing emerald chest sensor',
  'Wing Gundam Zero (EW)': 'angelic white-and-cobalt armored mobile suit with four sweeping mechanical feathered angel wings glowing with celestial silver feathers, wielding twin buster rifles',
  'Gundam Deathscythe': 'black, midnight-navy, and white stealth reaper mobile suit with golden V-crest, bat-wing cloak armor, and blazing emerald-green beam scythe',
  'Shenlong Gundam': 'white, crimson, and cobalt martial-arts mobile suit wielding a glowing emerald dragon beam trident and extending crimson dragon-fang arm',
  'Altron Gundam (EW)': 'emerald-green and white martial-arts mobile suit with twin extending green dragon-head fang arms, twin beam trident, and scorpion tail stinger',
  'Maganac': 'rugged sand-tan and olive desert tactical mobile suit with boxy shoulder armor, visor sensor, and heat tomahawk',
  'Sinanju': 'sleek glossy crimson-red commander mobile suit with ornate black-and-gold sleeve cuffs, single glowing emerald mono-eye, sweeping crimson thruster wings, and golden beam naginata',
  "Angelo's Geara Zulu": 'royal violet and white ornate commander mobile suit with gas-mask mono-eye helmet, spiked shoulder armor, and long purple beam cannon',
  'Geara Zulu': 'olive-green tactical mobile suit with gas-mask mono-eye helmet, shoulder shield, and beam machine gun',
  'Gaza D (Sleeves)': 'magenta-violet and black ornate sleeves mobile suit with knuckle buster beam cannon and wide shoulder binders',
  'Dra-C (Sleeves)': 'sleek dark-slate space-only mobile suit with massive cylindrical leg thrusters and arm-mounted beam gatling',
  "Char's Zaku Ⅱ": 'iconic salmon-pink and crimson commander mobile suit with curved blade antenna on rounded helmet, single glowing pink mono-eye, spiked right shoulder, and glowing orange heat hawk',
  'Zaku Ⅰ': 'vintage dark-green and navy early-model mobile suit with smooth mono-eye head, heavy armored shoulder tackle pose, and heat axe',
  'Zaku Ⅱ': 'classic olive-green grunt mobile suit with power cables on snout, glowing pink mono-eye, spiked shoulder, and drum-fed machine gun',
  'Gouf': 'cobalt-blue heavy close-combat mobile suit with curved commander horn, wicked spiked shoulder pads, glowing mono-eye, and crackling electric heat whip',
  'Aile Strike Gundam': 'crisp white, blue, and red multi-role mobile suit with red-and-black Aile jet-wing flight pack, golden V-crest, beam rifle, and tricolor shield',
  'Strike Gundam': 'sharp white, cobalt, and red heroic mobile suit in dynamic launch stance with dual armor schneider combat knives and phase-shift sheen',
  'Moebius': 'compact white-and-orange space fighter mobile armor pod with twin rear thrusters and linear cannon',
  'Aegis Gundam': 'crimson-pink transforming mobile suit with tall sweeping crest sensor, four long articulated claw binders, and glowing beam rifle',
  'Freedom Gundam': 'iconic white, navy, and crimson winged mobile suit unleashing full-burst plasma wing cannons and hip railguns with ten splayed navy-blue aerospace wings',
  'Strike Freedom Gundam': 'radiant white, navy, and gleaming metallic-gold inner-frame mobile suit with eight glowing cyan-aura dragoon wing fins flaring behind it and twin combined beam rifles',
  'Justice Gundam': 'magenta-crimson heroic mobile suit with massive twin-winged Fatum-00 crimson flight backpack mounted overhead and twin glowing pink beam sabers',
  'Infinite Justice Gundam': 'vivid crimson-magenta armored mobile suit with sleek silver-trimmed backpack wings, glowing emerald beam shield, and twin pink beam leg-blades',
  'Strike Rouge (Ootori)': 'rose-pink and crimson armored mobile suit equipped with massive sweeping multi-weapon Ootori aerospace jet wings and anti-ship sword',
  'Gundam Barbatos 4th Form': 'fierce white-and-blue weathered mobile suit with huge sweeping golden V-horn, exposed dark mechanical piston waist frame, red shoulder emblem, swinging a massive brutal metal mace',
  'Gundam Barbatos 2nd Form': 'white mobile suit with blue-and-white striped curved shoulder armor, golden twin-horn crest, exposed mechanical waist pistons, and long smoothbore cannon',
  'Gundam Barbatos 1st Form': 'lean white mobile suit with asymmetrical dark metal gauntlet left forearm, golden V-horn, exposed mechanical inner frame, wielding heavy demolition mace',
  'Gundam Barbatos Lupus': 'predatory white, cobalt, and crimson-shouldered wolf-like mobile suit with massive golden V-horns, fierce glowing emerald eyes, swinging a huge brutal sword-mace',
  'Gundam Barbatos Lupus Rex': 'ferocious white-and-blue beast-king mobile suit with massive clawed golden fingertips, long whip-blade tail streaking behind, burning red eye-trails, and colossal ultra-large mace',
  'Gundam Gusion Rebake': 'heavy tan-and-brown desert-armored mobile suit with flip-up sniper visor head, bulky quad sub-arms, huge solid shield, and long halberd',
  'CGS Mobile Worker': 'compact olive-yellow four-wheeled armored scout tankette with roof twin machine guns kicking up red Martian dust',
  'Graze Custom': 'sleek matte-white and dark-green modified grunt mobile suit with opening face-plate glowing sensor eye and battle axe',
  "McGillis' Schwalbe Graze": 'royal-blue high-mobility armored mobile suit with sharp finned helmet, wire claw launcher, and gleaming knightly battle axe',
  'Graze Commander Type': 'emerald-green sleek armored mobile suit with sweeping white commander blade fin and rifle',
  'Gundam Exia': 'sleek white, cobalt, and crimson melee mobile suit with glowing emerald GN chest condenser orb, GN sword blade folding over right forearm, and sparkling green GN particles',
  'Gundam Exia Repair': 'battle-scarred white-and-blue melee mobile suit draped in a tattered dark-brown cloak over its missing left arm, one glowing red damaged optic eye, gripping a chipped GN sword',
  'Gundam Virtue': 'massively bulky white, black, and yellow heavy armored mobile suit with glowing green chest condenser and huge twin shoulder GN bazooka cannons',
  'Gundam Dynames': 'forest-green and white tactical sniper mobile suit with armored shoulder cloak shields, orange target visor sliding down, aiming a long GN sniper rifle',
  'Gundam Kyrios': 'bright safety-orange and white high-speed transforming mobile suit with sleek pointed aerodynamic shoulders and glowing GN submachine gun',
  'Impulse Gundam': 'crisp white, blue, and red modular mobile suit with golden V-crest launching from carrier catapult with beam rifle and shield',
  'Force Impulse Gundam': 'white, cobalt, and crimson heroic mobile suit equipped with crimson-and-white swept Force Silhouette jet wings and glowing pink beam saber',
  'Sword Impulse Gundam': 'bold crimson-red and white close-combat mobile suit wielding twin massive combined Excalibur anti-ship laser swords',
  'Blast Impulse Gundam': 'emerald-green and white heavy artillery mobile suit firing twin over-shoulder Kerberos high-energy beam cannons and beam javelin',
  'Destiny Gundam': 'dramatic pearl-white, dark-blue, and crimson winged mobile suit with blazing translucent rainbow-pink wings of light, glowing blue palm beam cannon, and giant anti-ship sword',
  'Legend Gundam': 'silver-grey, charcoal, and crimson armored mobile suit with a large circular dorsal dragoon backpack launching glowing blue remote beam pods',
  'Saviour Gundam': 'vivid crimson-red sleek high-speed transforming mobile suit with swept forward wings and twin over-shoulder plasma beam cannons',
  'Zaku Warrior': 'emerald-green modernized grunt mobile suit with glowing pink mono-eye, spiked right shoulder, left shield, and beam assault rifle',
  'Unicorn Gundam (Unicorn Mode)': 'pristine pure-white armored mobile suit with single iconic straight golden forehead horn, sleek closed armored faceplate, and glowing blue visor slit',
  'Unicorn Gundam (Destroy Mode)': 'radiant white armored mobile suit with split golden V-fin horn and blazing neon ruby-crimson luminous psycho-frame seams shining through every expanded armor panel',
  'Unicorn Gundam (Awakened)': 'transcendent white armored mobile suit glowing with radiant luminous emerald-teal psycho-frame crystals and swirling emerald Newtype light rings around floating shields',
  'Full Armor Unicorn Gundam (Destroy Mode)': 'heavily armed white mobile suit glowing with emerald psycho-frame seams, dual twin beam gatlings, three floating armored shields, and twin giant white rear fuel boosters',
  'Unicorn Gundam 02 Banshee Norn (Unicorn Mode)': 'menacing obsidian-black and metallic-gold mobile suit with curved golden lion-mane horn crest and glowing orange visor',
  'Unicorn Gundam 02 Banshee Norn (Destroy Mode)': 'ferocious obsidian-black mobile suit with blazing golden-amber psycho-frame glowing through expanded armor, ornate golden lion-mane crest, and armed armor shield',
  'Stark Jegan': 'mint-teal and dark-navy Federation special-ops mobile suit with bulky armored shoulder missile pods and beam rifle',
  'ReZEL': 'turquoise-blue and white sleek transforming Federation mobile suit with high-output backpack thrusters and beam rifle',
  'Nu Gundam': 'iconic noble white, midnight-navy, and gold heroic mobile suit with six long asymmetrical white-and-navy fin funnels fanning from its left shoulder like a wing',
  'Re-GZ': 'seafoam-teal and white sleek high-performance mobile suit with beam rifle and aerodynamic backpack',
  'Re-GZ BWS': 'seafoam-teal and white sleek aerospace fighter craft with long nose beam cannon streaking through space',
  'Jegan': 'clean pale-mint green Federation mobile suit with amber visor, white shield, and beam rifle',
  'Sazabi': 'colossal glossy crimson-red heavy commander mobile suit with broad spiked crimson shoulders, golden power pipes, emerald mono-eye, funnel container backpack, and glowing green beam tomahawk',
  "Quess's Jagd Doga": 'vivid crimson-red and silver-grey heavy mobile suit with winged shoulder funnel binders and glowing mono-eye',
  "Gyunei's Jagd Doga": 'striking turquoise-teal and gold-trimmed commander mobile suit with sweeping shoulder funnel shields and beam assault rifle',
  'Geara Doga': 'sturdy military-green grunt mobile suit with spiked shoulder armor, glowing mono-eye, and heavy beam machine gun',
  'Shining Gundam': 'heroic white, cobalt, and crimson martial-arts mobile suit in blazing kung-fu stance with emerald-glowing Shining Finger right hand',
  'Shining Gundam (Super Mode)': 'radiant golden-aura martial-arts mobile suit with open faceplate vents, flaring golden shoulder fins, and blinding golden-emerald Shining Finger energy fist',
  'Master Gundam': 'sinister midnight-black, indigo, and crimson dark martial-arts mobile suit with massive folded bat-like crimson-lined wings and crackling violet Darkness Finger claw',
  'Haow Gundam': 'ornate crimson-and-gold martial-arts mobile suit radiating fiery golden battle aura in dramatic palm-strike pose',
  'Rising Gundam': 'bright sky-blue and white agile martial-arts mobile suit wielding a glowing pink beam naginata and forearm beam bow',
  'Royal Gundam': 'regal crimson, white, and navy armored knight mobile suit with plumed helmet crest and ornate shield',
  'Neros Gundam': 'sleek silver-white and crimson high-speed kickboxing mobile suit with sharp angular leg thrusters',
  'The-O': 'massive golden-ochre heavy armored mobile suit with towering conical helmet, thick layered yellow armor skirts, and four glowing emerald beam sabers including hidden sub-arms',
  'Psycho Gundam': 'towering obsidian-black, crimson, and gold colossal armored fortress mobile suit firing crackling yellow beam blasts from its chest and fingertip cannons',
  'Psycho Gundam (MA Mode)': 'massive obsidian-black and red floating armored mobile fortress hovering ominously over a neon night skyline',
  'Qubeley': 'graceful pearl-white, lavender, and magenta curved organic-styled mobile suit with huge sweeping white wing-like shoulder binders and glowing pink funnels orbiting around it',
  'Kshatriya': 'imposing forest-green heavy mobile suit with four colossal curved quad-wing binders bearing white-and-gold sleeves trim and glowing beam cannons',
  'Kshatriya Besserung': 'battle-repaired forest-green heavy mobile suit with asymmetric skeletal thruster binder and white-and-gold sleeves trim',
  'Gundam GP01Fb': 'sleek white, blue, and red high-mobility space mobile suit with twin massive white Vernier shoulder pods and glowing blue thrusters',
  "Haman Karn's Gaza C": 'pale rose-pink and charcoal sleek mobile suit with sharp mono-eye visor and knuckle buster beam cannon',
  'GQuuuuuuX (Omega Psycommu)': 'avant-garde white, blue, and neon-red angular next-gen mobile suit with glowing crimson eyes, intricate mechanical crest, sleek agile silhouette, and crackling heat axe',
  'GFreD': 'striking royal-purple, neon-green, and slate avant-garde angular mobile suit with glowing emerald sensors and sleek high-mobility frame',
  'Gundam GP02A': 'heavily armored hulking white, blue, and crimson tactical mobile suit with broad thruster shoulder binders, massive radiant cooling shield, and huge shoulder-mounted atomic bazooka',
  "Karius' Rick Dom Ⅱ": 'bulky violet, charcoal, and magenta heavy space mobile suit with glowing pink cross-visor eye and giant bazooka',
  'Dom Tropen': 'rugged sand-tan and olive heavy hover mobile suit with cross-visor eye and heavy rocket bazooka',
  'Ξ Gundam': 'massive angular white, navy, and gold high-altitude atmospheric flight mobile suit with huge triangular shoulder armor plates, twin V-crests, and glowing Minovsky flight aura',
  // Tokens & EX Base
  'EX Base': 'fortified orbital steel launch bunker bastion with glowing cyan holographic energy defense grid and launch catapult rails',
  'Fatum-00': 'sleek unmanned crimson-and-silver twin-wing aerospace attack drone with twin forward beam cannons and glowing thrusters',
  'Master Asia': 'chibi martial-arts master in flowing traditional teal-and-gold warrior robes channeling blazing violet-gold qi aura with a glowing energy sash',
};

const PILOT_HINTS = {
  'Amuro Ray': 'chibi young male mecha pilot with messy brown hair in a crisp white-and-yellow Federation pilot suit with red shoulder stripes, determined eyes',
  'Suletta Mercury': 'chibi cheerful female academy pilot with voluminous bright red-orange hair, thick cute eyebrows, white hairband, and white-and-gold academy uniform',
  'Heero Yuy': 'chibi stoic male pilot with windswept dark-brown hair, piercing cobalt eyes, green tank top and dark tactical shorts',
  'Duo Maxwell': 'chibi energetic male pilot with long braided chestnut hair, mischievous grin, dark priest-collar black tactical outfit',
  'Kira Yamato': 'chibi gentle determined male pilot with tousled chestnut hair and crisp white-and-blue Orb flight suit with gold trim',
  'Athrun Zala': 'chibi composed male pilot with sleek dark-blue hair and vivid crimson-and-gold elite officer uniform',
  'Cagalli Yula Athha': 'chibi fiery female pilot with short golden-blonde hair in a crisp white-and-crimson desert flight jacket',
  'Char Aznable': 'chibi charismatic blonde-haired ace pilot wearing an iconic white-and-silver full-eye visor mask and dramatic crimson commander uniform with gold cape trim',
  'Full Frontal': 'chibi regal long-haired blonde ace pilot wearing an ornate white-and-gold visor mask and crimson-and-gold Neo Zeon sleeves coat',
  'Mikazuki Augus': 'chibi intense deadpan young pilot with dark spiky hair, wearing a dusty khaki Tekkadan flight jacket with red collar and open chest',
  'Akihiro Altland': 'chibi muscular determined pilot with short dark hair, sleeveless dark olive Tekkadan tactical vest, and confident smirk',
  'McGillis Fareed': 'chibi aristocratic blonde officer with blue eyes in a pristine white-and-blue gold-epaulette Gjallarhorn uniform',
  'Setsuna F. Seiei': 'chibi cool-headed young pilot with dark tousled hair in a cobalt-blue and white Celestial Being pilot suit with glowing green collar',
  'Tieria Erde': 'chibi poised violet-haired pilot wearing sharp rectangular glasses and a pink-trimmed Celestial Being uniform',
  'Lockon Stratos (Neil)': 'chibi charismatic green-haired sniper pilot with warm confident smile in an emerald-and-white Celestial Being flight suit',
  'Allelujah Haptism': 'chibi soft-spoken orange-haired pilot with bangs covering one eye in a sleek orange-and-white Celestial Being flight suit',
  'Shinn Asuka': 'chibi passionate young pilot with spiky dark-indigo hair and red eyes in a crimson-and-black ZAFT elite red-coat uniform',
  'Rey Za Burrel': 'chibi calm pale-blonde pilot with violet eyes in a crisp white-and-navy ZAFT pilot uniform',
  'Banagher Links': 'chibi earnest brown-haired teenage pilot in a white-and-slate Vist Foundation space normal suit with glowing blue visor collar',
  'Riddhe Marcenas': 'chibi sharp-featured dark-brown-haired Federation ace pilot in a navy-and-white flight jacket with gold wings pin',
  'Domon Kasshu': 'chibi fiery martial-arts pilot with spiky black hair, dramatic red headband fluttering in the wind, dark-blue fighting suit and torn crimson cape',
  'Master Asia': 'chibi legendary older martial-arts master with long silver-grey braid and moustache in flowing traditional teal-and-gold martial robes',
  'Paptimus Scirocco': 'chibi calculating tall-haired lilac-blonde commander in an ornate pure-white military tunic with gold sash',
  'Four Murasame': 'chibi melancholic teal-blue haired pilot with soft luminous eyes in a pale lavender-and-white jacket under glowing night lights',
  'Haman Karn': 'chibi commanding rose-pink-haired empress commander in a striking black-and-gold high-collared Neo Zeon gown',
  'Marida Cruz': 'chibi serene auburn-haired ace pilot in a sleek crimson-and-black Neo Zeon normal suit with soft golden eyes',
  'Amate Yuzuriha (Machu)': 'chibi lively tomato-red-haired girl pilot with big bright amber eyes in a vivid modern teal-and-yellow school jacket and headphones',
  'Anavel Gato': 'chibi stern green-haired veteran ace pilot with braided ponytail in a royal-blue and gold-trimmed Delaz Fleet officer coat',
};

const BASE_COMMAND_HINTS = {
  'White Base': 'iconic white, blue, and red Pegasus-class space assault carrier warship with twin wide forward catapult legs cruising above sunlit Earth',
  'Asticassia School of Technology, Earth House': 'warm bustling orbital space-colony agricultural dome greenhouse and mobile-suit hangar dock surrounded by sunlight',
  'Underground Desert Base': 'fortified canyon rock hangar bunker tucked inside golden desert cliffs with armored blast doors and glowing landing beacons',
  'Rewloola': 'sleek crimson-red Neo Zeon flagship space battleship with angled command bridge and blazing plasma engines in asteroid space',
  'Falmel': 'classic emerald-green Zeon Musai-class space cruiser warship with sweeping twin rear engine pods against starry space',
  'Kusanagi': 'sleek white-and-amber Orb orbital battleship accelerating through space with dual side catapult decks glowing',
  'Archangel': 'heroic white-and-navy winged assault battleship with sweeping forward catapult arms firing bright positron defense beams',
  'Isaribi': 'rugged heavy dark-grey and crimson armored space hammerhead transport ship flying through orange Martian orbit',
  'Ptolemaios': 'futuristic white-and-cyan rotating four-container orbital carrier vessel surrounded by shimmering emerald GN particles',
  'Minerva': 'sleek dark-crimson, white, and gold high-speed ZAFT assault battleship launching bright beam blasts through space',
  'Nahel Argama': 'sleek white-and-grey Federation assault carrier warship firing its massive forward hyper-mega particle cannon beam',
  'Diva': 'blue-and-white multi-deck Federation space carrier ship cruising through bright starry colony space',
  'Freeden': 'sturdy terrestrial land-battleship carrier moving across dusty plains with elevated command bridge',
  'Alexandria': 'menacing dark-navy and gunmetal Titans heavy space cruiser warship gliding silently through deep space',
  'Jupitris': 'colossal ultra-long white-and-grey Jupiter energy transport mothership looming majestically across starry space',
  'Clan Battle': 'neon-lit underground space colony arena hangar with dramatic holographic battle spotlights and mecha launch bays',
  'Valiant': 'stealthy crimson-and-charcoal oceanic stealth carrier ship slicing through stormy twilight waves with glowing deck lights',
  // Commands
  'Intercept Orders': 'tactical orbital radar interception scene with luminous blue targeting beams locking onto incoming mobile suit silhouettes',
  'A Show of Resolve': 'dramatic heroic mecha cockpit launch sequence with blinding golden thruster ignition and soaring energy streaks',
  'Darkness Finger': 'blazing violet-and-crimson martial-arts energy wave erupting from an armored dark-indigo gauntlet tearing across a stormy sky',
  'Thoroughly Damaged': 'dramatic close-up of a smoking battle-damaged enemy mobile suit illuminated by blue-white artillery muzzle flashes',
  'Unforeseen Incident': 'surprising blinding white-cyan EMP flare and energy disruption shockwave halting a charging mobile suit mid-swing',
  'Simultaneous Fire': 'blinding barrage of twin emerald-and-gold beam cannon blasts converging in an explosive space flash',
  'Indignation': 'surging crimson-gold battle aura flaring explosively around an armored crimson mobile suit raising its beam weapon',
  'Close Combat': 'sparks exploding violently as two glowing pink and emerald beam sabers lock together in intense close-quarters clash',
  'Hawk of Endymion': 'gleaming white-and-orange high-speed wire-guided gunbarrel pods weaving brilliant golden laser trails in space',
  'With Iron and Blood': 'fierce crimson-violet sparks and glowing red eye-trails igniting around a battle-scarred armored mace slamming down',
  'Fatal Strike': 'decisive purple-and-gold plasma blade slash cleaving straight through a burst of glowing sparks and debris',
  'Tactical Visionary': 'luminous emerald GN particle radar field illuminating orbital star charts and twin glowing green beam crosshairs',
  'Giant Killing': 'compact violet-and-white agile mobile suit leaping heroically upward with a blazing beam saber to strike a towering shadowed giant',
};

function buildSubject(entry) {
  const { name, type, color, id } = entry;
  const bg = COLOR_BG[color] ?? 'dramatic orbital starfield backdrop with glowing energy trails';
  if (type === 'PILOT') {
    const base = PILOT_HINTS[name] ?? `chibi 2D Japanese anime mecha pilot character in ${COLOR_ARMOR[color] ?? 'tactical'} flight suit with expressive eyes`;
    return `${base}, set against a ${bg}`;
  }
  if (type === 'BASE' || type === 'COMMAND') {
    const base = BASE_COMMAND_HINTS[name] ?? `dramatic cel-shaded anime mecha ${type.toLowerCase()} scene with ${COLOR_ARMOR[color] ?? 'armored'} styling`;
    return `${base}, ${bg}`;
  }
  // UNIT (or UNIT_TOKEN)
  const base = VISUAL_HINTS[name] ?? `${COLOR_ARMOR[color] ?? 'armored'} heroic mobile suit with glowing optic visor and beam weapon`;
  // Add slight pose variation when multiple cards share a name or just keep unique by name!
  return `${base}, dynamic heroic action pose in a ${bg} (variant ${id.slice(0, 4)})`;
}

// Deduplicate by visual key (unique card name + color so Blue Amuro vs Green Amuro or Red Shining vs White Shining each get their own distinct art!)
const visualItems = [];
const keyToSlug = new Map();
const cardIdToSlug = {};

const allCardList = Object.values(CARDS).sort((a, b) => a.id.localeCompare(b.id));
for (const c of allCardList) {
  // Unique art per (name + color + type) so e.g. White Shining Gundam & Red Shining Gundam or Blue Kira & White Kira each get distinct art!
  const vKey = `${c.type}|${c.color}|${c.name}`;
  let slug = keyToSlug.get(vKey);
  if (!slug) {
    slug = slugify(`${c.name}-${c.color}-${c.type}`);
    keyToSlug.set(vKey, slug);
    visualItems.push({
      slug,
      name: c.name,
      type: c.type,
      color: c.color,
      id: c.id,
      subject: buildSubject(c),
    });
  }
  cardIdToSlug[c.id] = slug;
}

// Add EX-BASE & unique Unit Tokens
const extraTokens = [
  { id: 'EX-BASE', name: 'EX Base', type: 'BASE', color: 'Blue' },
  { id: 'T-FATUM-00', name: 'Fatum-00', type: 'UNIT', color: 'Red' },
  { id: 'T-MASTER-ASIA', name: 'Master Asia', type: 'PILOT', color: 'Red' },
];
for (const t of extraTokens) {
  const slug = slugify(`token-${t.id}`);
  visualItems.push({
    slug,
    name: t.name,
    type: t.type,
    color: t.color,
    id: t.id,
    subject: buildSubject(t),
  });
  cardIdToSlug[t.id] = slug;
}
// Map remaining tokens to existing matching suits
cardIdToSlug['T-GUNDAM'] = cardIdToSlug['ST01-001'];
cardIdToSlug['T-GUNCANNON'] = cardIdToSlug['ST01-004'];
cardIdToSlug['T-GUNTANK'] = cardIdToSlug['ST01-004'];
cardIdToSlug['T-ZAKU-II'] = cardIdToSlug['ST03-008'];
cardIdToSlug['T-CHARS-ZAKU-II'] = cardIdToSlug['ST03-006'];

// Group strictly into pure category buckets so Unit sheets ONLY hold MGSD Mecha, Pilot sheets ONLY hold Chibi Pilots, and Base/Command sheets ONLY hold Warships/Actions!
const unitBucket = visualItems.filter(x => x.type === 'UNIT');
const pilotBucket = visualItems.filter(x => x.type === 'PILOT');
const supportBucket = visualItems.filter(x => x.type === 'BASE' || x.type === 'COMMAND');

const sheets = [];
let sheetNum = 1;
function chunkBucket(items, category) {
  for (let i = 0; i < items.length; i += 9) {
    const slice = items.slice(i, i + 9);
    const id = `sheet-${String(sheetNum).padStart(2, '0')}`;
    sheets.push({
      id,
      category,
      file: `art/audition/gemini/${id}.png`,
      cards: slice,
    });
    sheetNum++;
  }
}

chunkBucket(unitBucket, 'UNIT');
chunkBucket(pilotBucket, 'PILOT');
chunkBucket(supportBucket, 'SUPPORT');

const outDir = path.resolve('art/audition/gemini');
fs.mkdirSync(outDir, { recursive: true });
const plan = {
  generatedAt: new Date().toISOString(),
  totalUniqueIllustrations: visualItems.length,
  totalSheets: sheets.length,
  cardIdToSlug,
  sheets,
};
fs.writeFileSync(path.join(outDir, 'sheets-plan.json'), JSON.stringify(plan, null, 2), 'utf8');
console.log(
  `Planned ${sheets.length} Gemini 4K 3x3 sheets (${unitBucket.length} MGSD Units, ${pilotBucket.length} Chibi Pilots, ${supportBucket.length} Bases/Commands = ${visualItems.length} unique illustrations covering ${Object.keys(cardIdToSlug).length} card/token IDs).`
);
