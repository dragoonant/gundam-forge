#!/usr/bin/env node
/**
 * Plans 13 bespoke 4K 3x3 card art sheets (107 unique cards: 71 Units + T-SHIELD-FUNNEL = 72 Units across 8 sheets,
 * 14 Pilots across 2 sheets, 15 Commands + 6 Bases = 21 Support cards across 3 sheets) plus 18 2x2 attack video grids
 * (72 Units = 18 exact 2x2 grids).
 *
 * Follows PLAN.md D6 (MGSD mecha + 2-head-tall chibi pilots + cel-shaded anime scenes) and KB Rule 41
 * (every panel has a distinct bespoke scene, pose, lighting, and background — zero repeated backdrops).
 */
import fs from 'node:fs';
import path from 'node:path';

const UNITS = [
  // === Sheet 01: Headline LR & 08th MS / G Gundam / 00 / AGE Aces ===
  [
    'GD07-001',
    'gundam-ez8-blue-unit',
    'white battle-scarred Gundam Ez8 with chin guard, antenna-less V-crest, and blue chest plate bracing a 100mm machine gun and riot shield while knee-sliding down a misty Southeast Asian rainforest riverbank under dappled jungle shafts',
    'Gundam Ez8 bracing behind shield firing rapid blazing bursts from its 100mm machine gun with muzzle sparks and flying rainforest mist',
  ],
  [
    'GD07-019',
    'gouf-custom-green-unit',
    'cobalt-blue Gouf Custom with mono-eye visor, three-barrel Gatling shield, and coiled heat rod leaping off a ruined steel suspension bridge over a smoky river canyon at golden dusk',
    'Gouf Custom lashing out a crackling golden heat wire while unleashing roaring Gatling shield tracer fire',
  ],
  [
    'GD07-020',
    'gundam-age-3-normal-green-unit',
    'blue-and-white Gundam AGE-3 Normal with heavy chest A-emblem and massive twin-barrel SigMaxiss Rifle hovering over sunlit emerald ocean clouds above an orbital elevator tower',
    'Gundam AGE-3 Normal bracing its massive SigMaxiss Rifle unleashing a colossal blinding cyan-green plasma beam',
  ],
  [
    'GD07-038',
    'noble-gundam-berserker-mode-red-unit',
    'glowing scarlet-aura Noble Gundam in Berserker Mode with flared blazing hair-fins, sailor collar armor, and snapping neon-pink beam ribbon tearing across a cracked volcanic tournament ring at twilight',
    'Noble Gundam Berserker Mode erupting in crimson aura whipping glowing pink beam ribbons in fierce slashing arcs',
  ],
  [
    'GD07-039',
    '00-gundam-red-unit',
    'heroic white-blue-red 00 Gundam with twin shoulder-mounted GN Drives radiating emerald twin-drive particle wings and crossed GN Sword II blades amid starry upper-atmosphere auroras',
    '00 Gundam flaring twin emerald GN Drive wings and lunging forward with crossed blazing GN Sword II blades',
  ],
  [
    'GD07-055',
    'cherudim-gundam-purple-unit',
    'emerald-and-white sniper Cherudim Gundam aiming its long GN Sniper Rifle II with crystalline green Shield Bits hovering in formation among drifting asteroid ice crystals in violet space',
    'Cherudim Gundam locking sniper optics and firing a piercing emerald GN beam as orbiting Shield Bits fan outward',
  ],
  [
    'GD07-073',
    'unicorn-gundam-02-banshee-norn-awakened-white-unit',
    'obsidian-black Banshee Norn Awakened with blazing luminous emerald-green psychoframe cracks, golden lion-mane collar, and Armed Armor XC gliding before a radiant turquoise colony sunrise',
    'Banshee Norn Awakened blazing with emerald psychoframe firing a devastating beam magnum blast through golden sparks',
  ],
  [
    'GD07-074',
    'burning-gundam-white-unit',
    'heroic white-blue-gold Burning Gundam with unfolded fiery golden-ringed back halo and glowing molten-orange Burning Finger gauntlet charging forward in front of a raging sunset ocean wave',
    'Burning Gundam igniting its golden back ring and thrusting a blinding molten-orange Burning Finger energy strike',
  ],
  [
    'GD07-003',
    'masurao-trans-am-blue-unit',
    'crimson-flushing samurai mecha Masurao in Trans-Am overdrive with sweeping horned kabuto crest and twin glowing magenta beam katanas darting across stormlit midnight clouds',
    'Masurao Trans-Am blazing crimson leaving afterimages while cross-slashing twin glowing magenta beam katanas',
  ],

  // === Sheet 02: 08th MS Team & Earth Federation Ground Units ===
  [
    'GD07-004',
    'gundam-ground-type-blue-unit',
    'white-blue-yellow Gundam Ground Type kneeling beside an open metal weapon backpack aiming a long 180mm cannon from a muddy jungle hilltop clearing in pouring tropical rain',
    'Gundam Ground Type firing a thunderous 180mm cannon shell with orange recoil shockwaves and splashing rain',
  ],
  [
    'GD07-009',
    'gundam-ground-type-gm-head-blue-unit',
    'field-repaired Gundam Ground Type fitted with a visor-faced GM head bracing a spiked short shield and beam rifle among mossy ancient temple ruins in sunlit bamboo foliage',
    'Gundam Ground Type GM Head raising its shield and firing crisp yellow beam rifle bursts forward',
  ],
  [
    'GD07-015',
    'gm-ground-type-blue-unit',
    'sand-tan and burnt-orange GM Ground Type with green visor advancing with a 100mm submachine gun across sun-baked red desert cliffs and dust plumes',
    'GM Ground Type striding forward firing rapid bursts from its 100mm machine gun through desert sparks',
  ],
  [
    'GD07-021',
    'apsaras-ii-green-unit',
    'spherical white-and-olive experimental mobile armor Apsaras II with glowing center mega-particle emitter floating over snowy Himalayan mountain peaks under icy blue skies',
    'Apsaras II charging its central golden sphere and firing a massive scorching mega-particle beam downward',
  ],
  [
    'GD07-025',
    'apsaras-iii-green-unit',
    'colossal triple-ringed emerald-and-white Apsaras III fortress mobile armor hovering above a glowing lava caldera canyon as heat ripples distort the air',
    'Apsaras III erupting with blinding crimson-white mega-particle energy vaporizing the sky ahead',
  ],
  [
    'GD07-031',
    'apsaras-i-green-unit',
    'prototype white-grey disc-shaped Apsaras I test mobile armor rising on blue Minovsky craft rings inside a cavernous underground mountain hangar illuminated by floodlights',
    'Apsaras I surging upward with flaring cyan Minovsky levitation rings and shockwave gusts',
  ],
  [
    'GD07-032',
    'dom-green-unit',
    'heavy purple-and-black Zeon Dom with glowing pink cross-track mono-eye hover-skating with a giant bazooka across dusty concrete airfield ruins at sunset',
    'Dom hover-sliding rapidly firing a fiery giant bazooka rocket straight ahead with smoke trails',
  ],
  [
    'GD07-033',
    'gouf-flight-type-green-unit',
    'sky-blue Gouf Flight Type with enlarged thermonuclear leg hover-jets and Gatling shield banking through sunlit cumulus clouds above emerald mountain valleys',
    'Gouf Flight Type sweeping through clouds firing blazing Gatling bursts with roaring blue thruster plumes',
  ],
  [
    'GD07-010',
    'gundam-gp03s-stamen-blue-unit',
    'sleek white-and-cobalt Gundam GP03S Stamen with extended folding arm manipulators, yellow thruster binders, and folding bazooka gliding past sunlit orbital dock girders',
    'Gundam GP03S Stamen extending folding arms to fire twin rapid bazooka and beam rifle volleys',
  ],

  // === Sheet 03: Gundam 00 (Celestial Being & A-Laws) Units ===
  [
    'GD07-007',
    'ahead-quantum-brainwave-type-smultron-blue-unit',
    'crimson-and-white high-mobility Ahead Smultron with pointed crown sensor and curved GN beam rifle banking sharply through glowing orange orbital debris rings',
    'Ahead Smultron curving at blinding speed firing rapid amber GN beam rifle volleys with pink thruster trails',
  ],
  [
    'GD07-011',
    'ahead-blue-unit',
    'heavy boxy crimson A-Laws Ahead mobile suit with glowing central visor gripping a GN submachine gun and beam saber inside a steel orbital elevator shaft',
    'Ahead surging forward firing crimson GN submachine gun bursts and slashing a glowing beam saber',
  ],
  [
    'GD07-018',
    'gn-x-iii-a-laws-type-blue-unit',
    'crimson-and-white X-binder GN-X III A-Laws Type wielding a long GN Lance charging across a sunlit sapphire stratosphere above curved Earth horizon',
    'GN-X III A-Laws Type thrusting its glowing GN Lance forward in a piercing crimson energy streak',
  ],
  [
    'GD07-043',
    'seravee-gundam-red-unit',
    'heavy armored white-black-red Seravee Gundam with dual shoulder GN Bazooka II cannons and hidden backpack face hovering before a blazing orange solar furnace ring',
    'Seravee Gundam firing twin linked GN Bazooka II hyper-burst cannons in a searing pink-white beam wave',
  ],
  [
    'GD07-046',
    'gundam-exia-red-unit',
    'agile blue-and-white Gundam Exia deploying its metallic GN Sword blade while skimming low over rain-slick neon metropolitan rooftops at night',
    'Gundam Exia lunging forward with sparkling emerald GN particles slashing its gleaming GN Sword',
  ],
  [
    'GD07-047',
    '00-gundam-uncommon-red-unit',
    '00 Gundam in dynamic mid-air combat stance holding dual glowing beam sabers over a shattered orbital mirror array reflecting golden starlight',
    '00 Gundam spinning through emerald GN stardust unleashing twin sweeping pink beam saber slashes',
  ],
  [
    'GD07-048',
    '0-gundam-type-acd-red-unit',
    'classic tricolor white-blue-red 0 Gundam Type A.C.D. with feathered glowing green GN particle wings hovering serenely above a burnt-amber wasteland crater',
    '0 Gundam Type A.C.D. raising its beam rifle firing a blazing beam shot flanked by glowing green particle feathers',
  ],
  [
    'GD07-054',
    'seraphim-gundam-red-unit',
    'sleek jet-black compact Seraphim Gundam with glowing red Trial Field chest sensor unfurling twin bright pink beam sabers in deep violet space nebula',
    'Seraphim Gundam flashing magenta Trial Field rings while lunging forward with twin beam sabers',
  ],
  [
    'GD07-064',
    'cherudim-gundam-uncommon-purple-unit',
    'emerald Cherudim Gundam perched on a jagged lunar crater ridge dual-wielding twin GN Beam Pistols II with glowing orange targeting optics under silver Earthlight',
    'Cherudim Gundam firing rapid dual GN Beam Pistol blasts with emerald particle recoil flashes',
  ],

  // === Sheet 04: Gundam 00 Extra Units + Gundam AGE Units ===
  [
    'GD03-057',
    'gn-armor-type-e-blocker-purple-unit',
    'massive white-and-blue winged GN Armor Type-E mobile armor docked around Gundam Exia projecting a shimmering cyan GN Field barrier in asteroid belt twilight',
    'GN Armor Type-E flaring giant twin beam cannons and gigantic GN Sword forward through glowing energy arcs',
  ],
  [
    'GD04-034',
    'gundam-kyrios-red-unit',
    'vivid orange-and-white Gundam Kyrios with sleek pointed helmet fins opening its clawed GN Shield needle and beam submachine gun over stormy crimson clouds',
    'Gundam Kyrios jetting forward slashing with its glowing clawed GN Shield and rapid beam bursts',
  ],
  [
    'GD04-063',
    'gn-armor-type-e-lv4-purple-unit',
    'heavy armored GN Armor Type-E surging straight out of a glowing catapult tunnel with dual wing claw-blades charged in blinding blue plasma',
    'GN Armor Type-E rocketing forward slashing dual energized claw blades and twin forward beam blasts',
  ],
  [
    'GD07-089',
    'graham-s-union-flag-white-unit',
    'sleek jet-black custom Union Flag with crimson visor and swept aircraft wings gripping a linear rifle and plasma sword soaring through golden sunset cirrus clouds',
    'Graham Union Flag banking hard firing high-velocity linear rifle rounds and slashing a cyan plasma sword',
  ],
  [
    'GD03-031',
    'gundam-age-1-flat-green-unit',
    'classic white-blue-red Gundam AGE-1 Flat without chest A-emblem holding a Zelrd Launcher and shield in front of a rotating cylinder colony interior park',
    'Gundam AGE-1 Flat dashing forward firing rapid green beam rifle shots with thruster sparks',
  ],
  [
    'GD05-024',
    'gundam-age-2-normal-sp-ver-green-unit',
    'pure-white special-colors Gundam AGE-2 Normal SP Ver. with four swept white shoulder wings aiming its Hyper DODS Rifle across a brilliant starlit colony dock',
    'Gundam AGE-2 Normal SP Ver. flaring four white wings and firing a piercing blue Hyper DODS beam',
  ],
  [
    'GD07-022',
    'gundam-age-3-fortress-green-unit',
    'heavy desert-tan and crimson Gundam AGE-3 Fortress with quadruple forearm and shoulder SigMaxiss Cannons braced on roaring sand dunes under an amber desert sky',
    'Gundam AGE-3 Fortress unleashing all four SigMaxiss Cannons simultaneously in blazing crimson-gold blasts',
  ],
  [
    'GD07-023',
    'gundam-age-1-glansa-green-unit',
    'heavily armored white-and-navy Gundam AGE-1 Glansa with thick composite chest plating and dual arm Shield Rifles standing guard on a moonlit battleship hull',
    'Gundam AGE-1 Glansa firing twin forearm Shield Rifles and shoulder missile pods in bright salvos',
  ],
  [
    'GD07-024',
    'gundam-age-fx-green-unit',
    'sleek white-and-azure Gundam AGE-FX surrounded by fourteen razor-sharp translucent cyan C-Funnels orbiting in swirling rings above a glowing blue planetary horizon',
    'Gundam AGE-FX launching a whirlwind swarm of blazing cyan C-Funnels slicing forward in luminous arcs',
  ],

  // === Sheet 05: More Gundam AGE & Vagan Units ===
  [
    'GD07-028',
    'gundam-age-1-full-glansa-green-unit',
    'fortress-armored Gundam AGE-1 Full Glansa equipped with dual massive shoulder Glastron Launcher mega-cannons bracing amid fiery space debris and sparks',
    'Gundam AGE-1 Full Glansa firing dual colossal shoulder Glastron Launchers in blinding golden plasma beams',
  ],
  [
    'GD07-036',
    'gundam-age-3-orbital-green-unit',
    'crimson-and-white high-speed Gundam AGE-3 Orbital with swept rear thruster pods aiming its long SigMaxiss Long Cannon across a curved violet-blue planetary aurora',
    'Gundam AGE-3 Orbital curving through zero-G firing a bending crimson SigMaxiss Long Cannon beam',
  ],
  [
    'GD07-078',
    'gundam-age-2-dark-hound-white-unit',
    'matte-black and white pirate Gundam AGE-2 Dark Hound with tricorne skull-crest head, eye-patch optic, and silver DODS Lancer diving past a crimson space nebula',
    'Gundam AGE-2 Dark Hound lunging through shadows thrusting its blazing DODS Lancer and launching anchor shots',
  ],
  [
    'GD07-091',
    'g-exes-jackedge-white-unit',
    'midnight-black pirate G-Exes Jackedge with skull-mask faceplate and glowing cyan DODS Rifle aiming from the rigging of a dark asteroid pirate dock',
    'G-Exes Jackedge leaping forward firing rapid cyan DODS rifle bursts and slashing a beam tomahawk',
  ],
  [
    'GD07-060',
    'ghirarga-purple-unit',
    'organic crimson dragon-like Vagan mobile suit Ghirarga with glowing green chest core, segmented whip-tail, and floating scarlet X-Transmitter bits in an eerie teal void',
    'Ghirarga whipping its blazing tail and unleashing crimson X-Transmitter laser beams forward',
  ],
  [
    'GD07-061',
    'fawn-farsia-purple-unit',
    'graceful magenta-and-pink Vagan mobile suit Fawn Farsia holding a flower-petalled beam baton with five floating pink Farsia Bits circling against sunlit golden space dust',
    'Fawn Farsia twirling its baton as five pink Farsia Bits fire shimmering rose-gold laser beams',
  ],
  [
    'GD07-065',
    'xamdrag-purple-unit',
    'hulking crimson-and-grey heavy Vagan assault mecha Xamdrag with massive clawed crusher arms stomping across cracked Martian red canyon rocks under dust storms',
    'Xamdrag slamming forward firing heavy palm beam cannons and scorching amber shockwaves',
  ],
  [
    'GD07-066',
    'ghirarga-custom-purple-unit',
    'sleek deep-violet and crimson upgraded Ghirarga Custom wielding a twin-bladed beam spear with flaring dragon wing binders amid crackling purple plasma lightning',
    'Ghirarga Custom lunging forward spinning its twin-bladed beam spear in dazzling violet arcs',
  ],
  [
    'GD07-072',
    'jilsbain-purple-unit',
    'angular scarlet-and-black three-eyed Vagan interceptor Jilsbain with razor-sharp wing blades swooping past metallic space fortress spires',
    'Jilsbain diving forward unleashing synchronized palm beam blasts and crimson wing energy slashes',
  ],

  // === Sheet 06: G Gundam Mobile Fighters ===
  [
    'GD05-035',
    'dragon-gundam-red-unit',
    'jade-green, white, and yellow martial-arts Dragon Gundam with extending dragon-head forearm claws and long braided crest leaping over misty Guilin karst mountain spires',
    'Dragon Gundam extending blazing twin dragon-head arms breathing roaring golden dragon flames forward',
  ],
  [
    'GD07-041',
    'bolt-gundam-red-unit',
    'massive broad-shouldered navy-and-gold Bolt Gundam swinging a chained iron Graviton Hammer across a frozen Siberian tundra glacier under pale aurora skies',
    'Bolt Gundam hurling its roaring spiked Graviton Hammer smashing forward in icy golden shockwaves',
  ],
  [
    'GD07-050',
    'cobra-gundam-red-unit',
    'emerald-and-gold cobra-hooded Cobra Gundam coiled with a mechanical serpent turret rising over sun-baked sandstone palace arches at noon',
    'Cobra Gundam lunging with glowing crimson fangs unleashing twin emerald venom beam strikes',
  ],
  [
    'GD07-051',
    'noble-gundam-normal-red-unit',
    'cheerful white-blue-red sailor-uniform Noble Gundam twirling a luminous pink beam ribbon in a graceful gymnastic leap over a sparkling harbor stadium',
    'Noble Gundam spinning gracefully snapping its glowing pink beam ribbon in swift luminous strikes',
  ],
  [
    'GD07-052',
    'mandala-gundam-red-unit',
    'golden temple-bell lower-bodied Mandala Gundam with saffron monastic scarf and glowing curved staff floating serenely before misty sunrise mountain pagodas',
    'Mandala Gundam spinning its blazing golden staff unleashing ringing shockwave blades of light',
  ],
  [
    'GD07-076',
    'gundam-rose-white-unit',
    'regal blue-white-gold Gundam Rose with asymmetrical shoulder cape and rapier-like Chevalier Saber releasing glowing pink Rose Bits above a sunlit marble colonnade',
    'Gundam Rose thrusting its Chevalier Saber as swirling pink Rose Bits fire sparkling rose beams',
  ],
  [
    'GD07-080',
    'dragon-gundam-white-unit',
    'Dragon Gundam planting its twin Feilong Flag spears in a defensive stance across glowing stone courtyard lanterns in warm evening mist',
    'Dragon Gundam vaulting off twin Feilong Flag poles kicking forward in blazing emerald chi fire',
  ],
  [
    'GD07-081',
    'burning-gundam-uncommon-white-unit',
    'Burning Gundam standing in a coiled martial-arts horse stance with twin beam sword hilts on hips atop a storm-swept rocky sea cliff under lightning clouds',
    'Burning Gundam drawing twin blazing beam swords and lunging forward through crackling golden energy',
  ],
  [
    'GD07-086',
    'shining-gundam-gd07-white-unit',
    'blue-and-white Shining Gundam with open face-vents charging a radiant emerald Shining Finger right hand amid swirling cherry blossom petals at twilight',
    'Shining Gundam surging forward thrusting a blinding emerald Shining Finger energy blast',
  ],

  // === Sheet 07: More G Gundam, Unicorn, Hathaway & Gundam X Units ===
  [
    'GD07-087',
    'hurricane-gundam-white-unit',
    'quirky sky-blue windmill-chested Hurricane Gundam spinning four giant golden-edged chest sails on a breezy emerald hillside filled with white tulips',
    'Hurricane Gundam spinning its massive chest windmill blades unleashing a roaring cyan hurricane cyclone',
  ],
  [
    'ST12-002',
    'shining-gundam-st12-red-unit',
    'Shining Gundam glowing with blazing golden Super Mode aura unsheathing its long emerald Shining Beam Sword inside a shattered skyscraper arena',
    'Shining Gundam Super Mode leaping forward delivering a titanic golden-emerald Shining Finger Sword slash',
  ],
  [
    'GD07-005',
    'kshatriya-repaired-blue-unit',
    'battle-mended olive-green Kshatriya Repaired with two asymmetrical wing binders, white prosthetic leg strut, and glowing beam javelin hovering in charred industrial colony ruins',
    'Kshatriya Repaired firing rapid mega-particle cannon blasts and launching glowing green funnels',
  ],
  [
    'GD07-006',
    'xi-gundam-blue-unit',
    'angular colossal white-and-navy Xi Gundam with triangular shoulder Minovsky Flight wings gliding through glowing azure monsoon storm clouds above a coastal city',
    'Xi Gundam streaking through storm clouds unleashing blue beam rifle shots and homing funnel missiles',
  ],
  [
    'GD07-017',
    'gawman-s-messer-type-m01-blue-unit',
    'rust-orange and charcoal heavy Messer Type-M01 with spiked shoulder armor bracing its beam rifle and shield on a rain-drenched tropical tarmac at night',
    'Messer Type-M01 boosting forward firing crisp yellow beam rifle rounds through splashing night rain',
  ],
  [
    'GD07-075',
    'unicorn-gundam-awakened-gd07-white-unit',
    'radiant pure-white Unicorn Gundam Awakened glowing with shimmering emerald-crystal psychoframe seams floating before a golden luminous nebula rift',
    'Unicorn Gundam Awakened raising both palms releasing blinding emerald psychoframe wave beams',
  ],
  [
    'T-SHIELD-FUNNEL',
    'shield-funnel-token',
    'three autonomous white-and-emerald crystal-glowing Unicorn Shield Funnel remote weapon units arrayed in a hexagonal defensive barrier with twin beam gatlings glowing in starry space',
    'Three glowing emerald Shield Funnels fanning outward firing synchronized bright blue gatling beam volleys',
  ],
  [
    'GD07-079',
    'jesta-cannon-white-unit',
    'tactical midnight-navy Jesta Cannon fitted with heavy shoulder-mounted beam cannon and quadruple grenade launcher bracing on an asteroid trench barricade',
    'Jesta Cannon firing its heavy shoulder beam cannon and rapid grenade salvo through orange muzzle flashes',
  ],
  [
    'GD07-083',
    'jesta-white-unit',
    'sleek dark-navy special-ops Jesta with glowing orange visor aiming a scoped beam carbine from behind an orbital warship bulkhead',
    'Jesta leaning from cover firing crisp triple-burst beam carbine shots with blue thruster flare',
  ],

  // === Sheet 08: Stardust Memory (0083), ZZ Neo Zeon & Gundam X Units ===
  [
    'GD07-042',
    'gundam-virsago-chest-break-red-unit',
    'sinister crimson-and-black Gundam Virsago Chest Break opening its gleaming triple-barrel Megasonic Chest Cannon with extended claw arms under a red eclipse moon',
    'Gundam Virsago Chest Break opening its torso unleashing a catastrophic triple crimson Megasonic Cannon beam',
  ],
  [
    'GD07-053',
    'daughtress-neo-red-unit',
    'angular slate-blue and white mass-production Daughtress Neo aiming a beam rifle across cracked post-apocalyptic highway overpasses under amber haze',
    'Daughtress Neo sprinting forward firing rapid yellow beam rifle blasts with dust kicking up',
  ],
  [
    'GD07-058',
    'gerbera-tetra-purple-unit',
    'curvaceous crimson-pink high-speed Gerbera Tetra with massive rear Sturm Booster jet pack firing a multi-barrel beam machine gun through glittering golden stardust',
    'Gerbera Tetra rocketing forward at blistering speed spraying crimson beam machine gun volleys',
  ],
  [
    'GD07-062',
    'anavel-gato-s-gelgoog-purple-unit',
    'royal-blue and emerald custom Gelgoog of Anavel Gato gripping a heavy prototype beam rifle and curved shield floating past glowing green space colony debris',
    'Anavel Gato Gelgoog aiming steadily firing a scorching high-output emerald-white prototype beam blast',
  ],
  [
    'GD07-063',
    'gelgoog-marine-commander-type-purple-unit',
    'olive-and-khaki horned Gelgoog Marine Commander Type firing its heavy beam machine gun with knuckle shield raised amid flaming space wreckage',
    'Gelgoog Marine Commander Type lunging forward firing blazing beam machine gun bursts with thruster flares',
  ],
  [
    'GD07-067',
    'gelgoog-marine-purple-unit',
    'dark-purple and maroon mass-production Gelgoog Marine bracing its curved knuckle shield and 90mm machine gun near jagged asteroid shadows',
    'Gelgoog Marine boosting forward firing rapid 90mm machine gun bursts and slashing a yellow beam saber',
  ],
  [
    'GD07-026',
    'hamma-hamma-green-unit',
    'ornate forest-green and white long-necked Hamma-Hamma extending twin wire-guided three-barrel beam claw arms before shimmering amber colony mirrors',
    'Hamma-Hamma launching twin wired beam claw arms firing crisscross triple yellow laser beams',
  ],
  [
    'GD07-027',
    'dreissen-green-unit',
    'bulky navy-and-red heavy Neo Zeon Dreissen swinging a glowing three-bladed beam tomahawk and deploying tri-blade boomerangs in a crimson minefield nebula',
    'Dreissen charging forward hurling spinning crimson tri-blades and slashing its glowing beam tomahawk',
  ],
  [
    'GD07-034',
    'ga-zowmn-green-unit',
    'mauve-and-teal transformable Neo Zeon Ga-Zowmn aiming a heavy hyper knuckle buster cannon while soaring over silver lunar crater ridges',
    'Ga-Zowmn banking swiftly unleashing twin hyper knuckle buster beams and shoulder missile streaks',
  ],
];

const PILOTS = [
  // === Sheet 09: 9 Pilots (2-head-tall chibi!) ===
  [
    'GD07-094',
    'shiro-amada-blue-pilot',
    'earnest young Federation officer Shiro Amada with spiky brown hair, white headband, and blue-and-yellow jungle pilot jacket gripping cockpit controls inside a sunlit rainforest tent camp',
  ],
  [
    'GD07-095',
    'aina-sakhalin-green-pilot',
    'gentle aristocratic Zeon pilot Aina Sakhalin with long dark teal hair and emerald-and-gold pilot suit holding a white helmet beside a glowing cavern test hangar',
  ],
  [
    'GD07-097',
    'norris-packard-green-pilot',
    'stoic clean-shaven veteran Zeon ace Norris Packard with shaved sides, dark black short top hair tuft, browless stern face, and charcoal-grey armored pilot suit with high rigid collar and crimson chest stripes adjusting his gloves before a Gouf Custom in smoky city dusk',
  ],
  [
    'GD07-096',
    'kio-asuno-green-pilot',
    'determined young boy pilot Kio Asuno with bright green spiky hair, big emerald eyes, and white-and-green pilot suit leaning forward in a glowing holographic AGE cockpit',
  ],
  [
    'GD07-098',
    'setsuna-f-seiei-red-pilot',
    'focused intense pilot Setsuna F. Seiei with dark blue-black hair, amber eyes, and white-and-blue Celestial Being flight suit surrounded by drifting luminous emerald GN particles',
  ],
  [
    'GD07-099',
    'allenby-beardsley-red-pilot',
    'energetic blonde Neo Sweden fighter Allenby Beardsley with short golden bob hair, hairclip, and blue-and-yellow fighter suit throwing a cheerful peace sign before bright arena floodlights',
  ],
  [
    'GD07-102',
    'lockon-stratos-lyle-purple-pilot',
    'cool charismatic sniper pilot Lockon Stratos Lyle with windswept brown hair, green eyes, and emerald-and-white flight suit winking beside a glowing targeting haro sphere in purple starlight',
  ],
  [
    'GD04-090',
    'hallelujah-haptism-red-pilot',
    'fierce grinning Super Soldier Hallelujah Haptism with windswept apricot-orange hair covering one eye, razor-sharp golden eye gleaming, and white-and-orange flight suit amid electric red sparks',
  ],
  [
    'GD07-092',
    'mr-bushido-blue-pilot',
    'dramatic masked samurai ace Mr. Bushido wearing a sleek white-and-crimson visor mask, flowing blonde hair, and navy-gold haori flight jacket with crossed arms in glowing blue twilight',
  ],

  // === Sheet 10: 5 Pilots (2-head-tall chibi!) ===
  [
    'GD07-093',
    'louise-halevy-blue-pilot',
    'intense young blonde A-Laws pilot Louise Halevy with wavy golden bob hair, crimson A-Laws uniform with gold trim, and fierce sapphire eyes inside a red-lit orbital cockpit',
  ],
  [
    'GD07-101',
    'fram-nara-purple-pilot',
    'graceful crimson-haired Vagan pilot Fram Nara with sweeping scarlet bob hair, white-and-violet Vagan pilot suit, and poised expression inside a glowing magenta crystalline bridge',
  ],
  [
    'GD07-103',
    'cima-garahau-purple-pilot',
    'fierce smirking Zeon space pirate commander Cima Garahau with wavy chestnut hair, crimson admiral cape, and gold epaulets holding an ornate fan on a dim violet warship deck',
  ],
  [
    'GD07-104',
    'captain-ash-white-pilot',
    'dashing masked space pirate Captain Ash wearing a white-and-crimson visor, flowing blonde hair, and billowing dark pirate coat standing on an illuminated asteroid deck',
  ],
  [
    'GD07-105',
    'nigel-garrett-white-pilot',
    'calm veteran Londo Bell captain Nigel Garrett with short cropped dark hair, sunglasses perched on forehead, and sleek navy-and-white Federation flight suit in a bright catapult bay',
  ],
];

const SUPPORT = [
  // === Sheet 11: 9 Commands ===
  [
    'GD07-107',
    'reaper-sanders-blue-command',
    'veteran pilot Terry Sanders Jr. shouting orders over cockpit radio as two Gundam Ground Types charge side-by-side through dense jungle smoke firing synchronized 100mm bursts',
  ],
  [
    'GD07-108',
    'senior-noncom-blue-command',
    'tough red-haired pilot Karen Joshua smirking in cockpit lighting as a GM-head Gundam Ground Type lines up a point-blank beam rifle shot on a downed enemy mobile suit in mud',
  ],
  [
    'GD07-109',
    'power-of-the-people-blue-command',
    'dramatic wave of illuminated colony citizens raising glowing lanterns beneath soaring Federation mobile suits pushing an enemy warship backward into open starry sky',
  ],
  [
    'GD07-110',
    'driving-fury-green-command',
    'three generations of AGE Gundams blazing with synchronized emerald aura streaking forward together in V-formation through shattered golden beams',
  ],
  [
    'GD07-111',
    'difference-in-ability-green-command',
    'cobalt Gouf Custom outmaneuvering a hulking shielded Federation mobile suit at lightning speed, heat sword slicing sparks straight across the enemy armor in ruined city dusk',
  ],
  [
    'GD07-117',
    'mandala-enjin-gokurakuojo-red-command',
    'golden Mandala Gundam engulfed in radiant saffron mandala rings of spinning lotus light blasting concentric shockwaves across a misty mountain temple',
  ],
  [
    'GD07-118',
    'mutual-trust-purple-command',
    'twin glowing emerald GN Drives from 00 Gundam and Cherudim Gundam synchronizing beams back-to-back in a luminous violet asteroid nebula',
  ],
  [
    'GD07-119',
    'betrayal-purple-command',
    'crimson Gerbera Tetra unleashing a sudden point-blank volley across a shadowed fleet bridge as explosions erupt between rival purple Zeon warships in space',
  ],
  [
    'GD07-121',
    'marie-s-memories-purple-command',
    'gentle silver-haired Soma Peries surrounded by floating golden light memories while a shimmering violet GN shield barrier deflects incoming crimson beams around an allied Gundam',
  ],

  // === Sheet 12: 6 Commands + 3 Bases ===
  [
    'GD07-122',
    'erupting-burning-finger-white-command',
    'Burning Gundam engulfed in a colossal blazing golden-orange phoenix aura thrusting a blinding molten-fire giant gauntlet straight toward the viewer shattering dark shockwave rings',
  ],
  [
    'GD07-123',
    'mysterious-phenomenon-white-command',
    'radiant emerald psychoframe aurora wave rippling across orbital space like northern lights, gently halting and dimming two charging enemy mobile suits in crystalline stardust',
  ],
  [
    'GD07-125',
    'anti-federation-group-white-command',
    'clandestine white-and-blue Mafty mobile suits gliding silently over moonlit ocean waves beneath a dark cargo transport plane releasing supply flares',
  ],
  [
    'GD05-112',
    'hoka-kyoten-juzetsujin-red-command',
    'Dragon Gundam leaping amid four blazing emerald Feilong Flag spears summoning a roaring spiral golden flame dragon crashing down across a martial arts arena',
  ],
  [
    'GD05-121',
    'cyclone-punch-white-command',
    'Gundam Maxter dashing through swirling silver tornado wind rings delivering a blazing golden boxing uppercut packed with lightning sparks',
  ],
  [
    'ST12-013',
    'the-final-victor-red-command',
    'two rival heroic mobile suits clashing beam blades dead-center in a blinding cross-shaped shockwave of crimson and sapphire lightning across a starry void',
  ],
  [
    'GD04-125',
    'trinity-warship-red-base',
    'sleek angular crimson-and-black Celestial Being Trinity assault warship gliding above burnt-orange atmosphere clouds with glowing red GN thruster trails',
  ],
  [
    'GD05-128',
    'gundam-fight-red-base',
    'colossal illuminated neon martial-arts tournament ring built atop towering urban skyscrapers under dramatic stadium spotlights and soaring fireworks',
  ],
  [
    'GD07-127',
    'lhasa-base-green-base',
    'fortified green-steel Zeon mountain stronghold carved deep into rugged Himalayan cliffs with open hangar blast doors, defensive turrets, and swirling mountain mist',
  ],

  // === Sheet 13: 3 Remaining Bases ===
  [
    'GD07-128',
    'ptolemaios-2-red-base',
    'sleek white-and-blue armored Celestial Being mothership Ptolemaios 2 emerging from shimmering azure ocean waves with four glowing emerald GN Drive containers firing upward',
  ],
  [
    'GD07-129',
    'space-fortress-la-gramis-purple-base',
    'gargantuan organic crimson-and-violet Vagan mobile space fortress La Gramis unfolding its massive glowing core plasma cannon amid swirling deep-space purple nebulae',
  ],
  [
    'GD07-130',
    '13th-gundam-fight-tournament-finals-arena-white-base',
    'grand sunlit golden-marble island colosseum arena surrounded by turquoise ocean bays, towering stone pillars, and fluttering ceremonial tournament banners under radiant skies',
  ],
];

// Verify exact counts
if (UNITS.length !== 72) throw new Error(`Expected 72 units, got ${UNITS.length}`);
if (PILOTS.length !== 14) throw new Error(`Expected 14 pilots, got ${PILOTS.length}`);
if (SUPPORT.length !== 21) throw new Error(`Expected 21 support cards, got ${SUPPORT.length}`);

const sheets = [];
let sheetNum = 1;

function addSheets(items, category) {
  for (let i = 0; i < items.length; i += 9) {
    const chunk = items.slice(i, i + 9);
    const id = `gd07-sheet-${String(sheetNum).padStart(2, '0')}`;
    sheets.push({
      id,
      category,
      file: `art/audition/gd07/${id}.png`,
      cards: chunk.map(([cardId, slug, subject]) => ({ cardId, slug, subject })),
    });
    sheetNum++;
  }
}

addSheets(UNITS, 'UNIT');
addSheets(PILOTS, 'PILOT');
addSheets(SUPPORT, 'SUPPORT');

const outDir = path.resolve('art/audition/gd07');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'sheets-plan.json'), JSON.stringify({ sheets }, null, 2), 'utf8');

// Also write the 18 2x2 attack video grid plan for all 72 Units!
const gridDir = path.resolve('art/video-grids');
fs.mkdirSync(gridDir, { recursive: true });
const videoGrids = [];
for (let i = 0; i < UNITS.length; i += 4) {
  const num = String(Math.floor(i / 4) + 1).padStart(2, '0');
  const items = UNITS.slice(i, i + 4).map(([cardId, slug, _subject, action]) => ({ cardId, slug, action }));
  videoGrids.push({
    id: `gd07-grid-${num}`,
    png: path.join('art', 'video-grids', `gd07-grid-${num}.png`),
    rawMp4: path.join('art', 'video-grids', 'raw', `gd07-grid-${num}.mp4`),
    items,
  });
}
fs.writeFileSync(path.join(gridDir, 'gd07-grids-plan.json'), JSON.stringify(videoGrids, null, 2), 'utf8');

console.log(`Planned ${sheets.length} 4K 3x3 art sheets (${UNITS.length} Units, ${PILOTS.length} Pilots, ${SUPPORT.length} Commands/Bases = ${UNITS.length + PILOTS.length + SUPPORT.length} cards) and ${videoGrids.length} 2x2 attack video grids.`);
