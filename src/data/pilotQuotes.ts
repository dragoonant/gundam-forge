// Authentic Anime Pilot Callouts & Rival Clash Banter for all 55 Pilots in Gundam Forge.
// Every line supports an optional `audioUrl` so voiceover clips can drop straight in later.
import { CARDS } from './cards.ts';
import { getPilotVoiceUrl } from './pilotVoiceManifest.ts';

export interface PilotLine {
  text: string;
  /** Future voiceover clip URL (e.g. ElevenLabs character voice MP3). */
  audioUrl?: string;
}

export interface PilotProfile {
  name: string;
  series: string;
  deployLines: PilotLine[];
  linkLines?: PilotLine[];
  /** TODO(GD07): Set while VoxCPM2 Japanese MP3 voiceover clips have not yet been generated for this preview pilot. */
  voicePending?: boolean;
}

export interface RivalBanterPair {
  pilotA: string;
  pilotB: string;
  series: string;
  /** Exchanges when pilotA attacks pilotB (or pilotB blocks pilotA). */
  aToB: Array<{ attacker: PilotLine; defender: PilotLine }>;
  /** Exchanges when pilotB attacks pilotA (or pilotA blocks pilotB). */
  bToA: Array<{ attacker: PilotLine; defender: PilotLine }>;
}

const L = (text: string, audioUrl?: string): PilotLine => (audioUrl ? { text, audioUrl } : { text });

export const PILOT_PROFILES: Record<string, PilotProfile> = {
  // === UNIVERSAL CENTURY ===
  'Amuro Ray': {
    name: 'Amuro Ray',
    series: 'MOBILE SUIT GUNDAM',
    deployLines: [
      L('Amuro Ray, launching!'),
      L('I can handle this mobile suit—watch me!'),
      L("I won't let anyone else die on my watch!"),
      L('Even a Newtype has to keep moving forward.'),
    ],
    linkLines: [
      L('Amuro Ray—Gundam, launching!'),
      L('This Gundam is not just for show!'),
      L('I can feel the psycoframe resonating—here I go!'),
    ],
  },
  'Char Aznable': {
    name: 'Char Aznable',
    series: 'MOBILE SUIT GUNDAM',
    deployLines: [
      L('Let me test the performance of this mobile suit.'),
      L('Show me what the Federation can really do!'),
      L('A true pilot sees three steps ahead on the battlefield.'),
      L('Now—witness the speed of the Red Comet!'),
    ],
    linkLines: [
      L('At three times the speed—Char Aznable, moving in!'),
      L('With this machine, humanity’s future will finally turn!'),
      L('Come! Let us settle the weight of history right here!'),
    ],
  },
  'Lalah Sune': {
    name: 'Lalah Sune',
    series: 'MOBILE SUIT GUNDAM',
    deployLines: [
      L('I can see time itself flowing across the battlefield...'),
      L('Colonel... I will protect you from the light.'),
      L('Why do people keep fighting when they can understand each other?'),
    ],
    linkLines: [
      L('The bits are answering my thoughts—I can see everything!'),
      L('This radiance... it connects us across the stars.'),
    ],
  },
  'Hayato Kobayashi': {
    name: 'Hayato Kobayashi',
    series: 'MOBILE SUIT GUNDAM',
    deployLines: [
      L("I'm not Amuro, but I'll still hold this line!"),
      L('Guntank support moving in—cover me!'),
      L("Don't underestimate the White Base crew!"),
    ],
  },
  'Four Murasame': {
    name: 'Four Murasame',
    series: 'ZETA GUNDAM',
    deployLines: [
      L('If I fight... will I finally get my memories back?'),
      L('My head is ringing... stay away from me!'),
      L('The Psyco Gundam is calling—I have no choice!'),
    ],
    linkLines: [
      L('Psyco Gundam, full output—I cannot stop anymore!'),
      L('Everything burns when this machine awakens...'),
    ],
  },
  'Paptimus Scirocco': {
    name: 'Paptimus Scirocco',
    series: 'ZETA GUNDAM',
    deployLines: [
      L('Mere mortals cannot comprehend the will of Jupiter.'),
      L('The board is mine to shape—watch from the shadows.'),
      L('I will be the one to witness the new era of history.'),
    ],
    linkLines: [
      L('The O responds to my thoughts alone—bow before genius!'),
      L('Feel the crushing pressure of a true Newtype!'),
    ],
  },
  'Haman Karn': {
    name: 'Haman Karn',
    series: 'ZETA / ZZ GUNDAM',
    deployLines: [
      L('How dare a fool stand before Neo Zeon!'),
      L('Know your place and kneel to the House of Zabi.'),
      L('You lack the resolve to survive this battlefield.'),
    ],
    linkLines: [
      L('Qubeley’s funnels will tear your illusions apart!'),
      L('Disappear before the pride of Axis!'),
    ],
  },
  'Judau Ashta': {
    name: 'Judau Ashta',
    series: 'GUNDAM ZZ',
    deployLines: [
      L("Alright, let's shake things up!"),
      L("Adults always make a mess—guess we'll clean it up ourselves!"),
      L("Don't blink! I'm coming straight through the front!"),
    ],
    linkLines: [
      L('Double Zeta, full power—High Mega Cannon ready!'),
      L("This ain't anime—it's the real deal!"),
    ],
  },
  'Elpeo Ple': {
    name: 'Elpeo Ple',
    series: 'GUNDAM ZZ',
    deployLines: [
      L('Ple, Ple, Ple! Time to play!'),
      L("If I win, you'll stay with me, right?"),
      L("Don't be mean—or my funnels will get mad!"),
    ],
    linkLines: [
      L('Go, funnels! Dance across the sky for me!'),
      L("I'm super strong when I'm in my Qubeley!"),
    ],
  },
  'Banagher Links': {
    name: 'Banagher Links',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L('Even so... I still believe in human possibility!'),
      L("I won't let anyone else be swallowed by this curse!"),
      L('If you hear my voice—please, stop fighting!'),
    ],
    linkLines: [
      L('Unicorn! Lend me your strength!'),
      L('NT-D engaged—open the path to the future!'),
    ],
  },
  'Riddhe Marcenas': {
    name: 'Riddhe Marcenas',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L('I carry the name of Marcenas—I will not falter!'),
      L('Move! You have no idea what hangs in the balance!'),
      L('I will close the Box myself if I have to!'),
    ],
    linkLines: [
      L('Banshee Norn, unleash the black lion’s roar!'),
      L('Everything in my way—get out of my sight!'),
    ],
  },
  'Marida Cruz': {
    name: 'Marida Cruz',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L('Master... I will fulfill my duty to the very end.'),
      L('Funnels deployed. Locking onto all hostile signatures.'),
      L('Even a broken blade can still protect what matters.'),
    ],
    linkLines: [
      L('Kshatriya, all four binders open—engaging!'),
      L('I am not a puppet. I fight by my own will now!'),
    ],
  },
  'Full Frontal': {
    name: 'Full Frontal',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L('I am merely a vessel for the hopes of Spacenoids.'),
      L('Show me if your resolve can withstand the Second Coming.'),
      L('There is no need for anger—only inevitable history.'),
    ],
    linkLines: [
      L('Sinanju, intercepting—witness the crimson ghost!'),
      L('If you cannot match my speed, step aside.'),
    ],
  },
  'Angelo Sauper': {
    name: 'Angelo Sauper',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L("You filthy Federation dogs won't lay a finger on the Captain!"),
      L('Know your insolence! I will crush you myself!'),
      L('For Full Frontal and the Sleeves—fire!'),
    ],
  },
  'Christina Mackenzie': {
    name: 'Christina Mackenzie',
    series: '0080: WAR IN THE POCKET',
    deployLines: [
      L('NT-1 Alex, test sortie—moving to intercept!'),
      L('I have to protect this colony... everyone here is counting on me!'),
      L('Systems green—Arm Gatling armed and ready!'),
    ],
    linkLines: [
      L('Alex, full throttle! I won’t let you destroy Side 6!'),
      L('Chobham Armor purged—engaging at maximum response!'),
    ],
  },
  'Mikhail Kaminsky': {
    name: 'Mikhail Kaminsky',
    series: '0080: WAR IN THE POCKET',
    deployLines: [
      L('Heh, time to show these rookies how Cyclops Team fights!'),
      L('A quick drink before battle keeps the trigger finger steady.'),
      L('Watch out—one burst from the Kämpfer is all it takes!'),
    ],
    linkLines: [
      L('Kämpfer rolling out! Eat shotgun and chain mines!'),
      L('Nothing beats pure firepower at point-blank range!'),
    ],
  },
  'Anavel Gato': {
    name: 'Anavel Gato',
    series: '0083: STARDUST MEMORY',
    deployLines: [
      L('Solomon! I have returned!'),
      L('The Nightmare of Solomon does not retreat before Federation dogs!'),
      L('Our Zeon ideals will burn brighter than any nuclear flash!'),
    ],
    linkLines: [
      L('Wait for me, Federation—the Nightmare of Solomon strikes!'),
      L('This blade carries the pride of every fallen Zeon soldier!'),
    ],
  },
  'Hathaway Noa': {
    name: 'Hathaway Noa',
    series: "HATHAWAY'S FLASH",
    deployLines: [
      L('Someone has to wake the Earth Federation from its slumber.'),
      L('Mafty Navue Erin—commencing orbital drop.'),
      L("There's no turning back once we cross this sky."),
    ],
    linkLines: [
      L('Xi Gundam, Minovsky Flight online—breaking the sound barrier!'),
      L('Funnel Missiles away! Clear the airspace!'),
    ],
  },
  'Lane Aim': {
    name: 'Lane Aim',
    series: "HATHAWAY'S FLASH",
    deployLines: [
      L('Lane Aim, Circe Unit—intercepting Mafty!'),
      L("I won't let a terrorist run wild in my sky!"),
      L('Track the flight signature—I have him in my sights!'),
    ],
    linkLines: [
      L('Penelope, supersonic pursuit—engaging!'),
      L('Taste the power of the Federation’s finest prototype!'),
    ],
  },
  'Üso Ewin': {
    name: 'Üso Ewin',
    series: 'VICTORY GUNDAM',
    deployLines: [
      L("Please stop! Why do we have to fight like this?!"),
      L("If I don't sortie, everyone at Kasarelia will be in danger!"),
      L('I’ll protect my friends—no matter what comes next!'),
    ],
    linkLines: [
      L('Wings of Light—Victory 2, launching!'),
      L('Stay back! I won’t let you hurt anyone else!'),
    ],
  },

  // === AFTER COLONY (GUNDAM WING) ===
  'Heero Yuy': {
    name: 'Heero Yuy',
    series: 'GUNDAM WING',
    deployLines: [
      L('Mission accepted.'),
      L('Target locked. Eliminating all threats.'),
      L('I will survive—and complete the mission.'),
      L('Confirming shelter shields... no hesitation.'),
    ],
    linkLines: [
      L('Zero System online—show me the path to victory.'),
      L('Twin Buster Rifle locked. Firing!'),
      L('Wing Gundam, engaging target.'),
    ],
  },
  'Duo Maxwell': {
    name: 'Duo Maxwell',
    series: 'GUNDAM WING',
    deployLines: [
      L('The God of Death is back from hell!'),
      L('Anyone who sees me has a date with his maker!'),
      L("Relax, pal—I'll make this quick and flashy!"),
    ],
    linkLines: [
      L('Deathscythe! Time to reap a few mobile suits!'),
      L('Active Cloak engaged—now you see me, now you’re scrap!'),
    ],
  },
  'Chang Wufei': {
    name: 'Chang Wufei',
    series: 'GUNDAM WING',
    deployLines: [
      L('Justice demands strength—prove you deserve to fight!'),
      L('Weakness is a crime on the battlefield. Come at me!'),
      L('Nataku and I will judge your resolve!'),
    ],
    linkLines: [
      L('Show me your justice! Dragon Fang, strike!'),
      L('Nataku, tear down every false peace!'),
    ],
  },
  'Zechs Merquise': {
    name: 'Zechs Merquise',
    series: 'GUNDAM WING',
    deployLines: [
      L('The Lightning Count does not miss his mark.'),
      L('Speed alone decides who lives in this sky.'),
      L('Show me whether your ideals can survive true combat!'),
    ],
    linkLines: [
      L('Tallgeese—push past human limits!'),
      L('Epyon, show me the future of battle!'),
    ],
  },
  'Trowa Barton': {
    name: 'Trowa Barton',
    series: 'GUNDAM WING',
    deployLines: [
      L('All weapons unlocked. Beginning full saturation fire.'),
      L('Those who have laid eyes on a Gundam shall not live to tell.'),
      L('Keep moving—my Gatlings never stop spinning.'),
    ],
  },

  // === FUTURE CENTURY (G GUNDAM) ===
  'Domon Kasshu': {
    name: 'Domon Kasshu',
    series: 'G GUNDAM',
    deployLines: [
      L('This hand of mine is burning red!'),
      L('Its loud roar tells me to grasp victory!'),
      L('Gundam Fight—Ready, Go!!'),
    ],
    linkLines: [
      L('ERUPTING BURNING FINGER!!'),
      L('Answer me, Domon! The School of the Undefeated of the East!!'),
    ],
  },
  'Master Asia': {
    name: 'Master Asia',
    series: 'G GUNDAM',
    deployLines: [
      L('The winds of the King! Zenshin! Keiretsu! Tenpa Kyoran!'),
      L('Look! The East is burning red!'),
      L('Foolish youth—can your fists shatter the heavens?!'),
    ],
    linkLines: [
      L('Master Gundam, descend! Darkness Finger!!'),
      L('Witness the true Undefeated of the East!'),
    ],
  },

  // === AFTER WAR (GUNDAM X) ===
  'Garrod Ran & Tiffa Adill': {
    name: 'Garrod Ran & Tiffa Adill',
    series: 'GUNDAM X',
    deployLines: [
      L('Garrod: "Is the moon out?!" — Tiffa: "Yes... I feel it!"'),
      L("I'll protect Tiffa even if I have to fight the whole world!"),
      L('Flash System linked—Satellite Cannon charging!'),
    ],
    linkLines: [
      L('The moon is out—Double Satellite Cannon, FIRE!!'),
      L("Nothing can stop us when we're flying together!"),
    ],
  },

  // === CORRECT CENTURY (TURN A) ===
  'Loran Cehack': {
    name: 'Loran Cehack',
    series: 'TURN A GUNDAM',
    deployLines: [
      L('I fight so the people of Earth and Moon can live in peace!'),
      L('White Doll, please lend me your strength!'),
      L("I don't want to destroy—I want to protect this world!"),
    ],
    linkLines: [
      L('Turn A Gundam, moving out! Stop this madness!'),
      L('We won’t let Dark History repeat itself!'),
    ],
  },
  'Gym Ghingnham': {
    name: 'Gym Ghingnham',
    series: 'TURN A GUNDAM',
    deployLines: [
      L('At last—a real war! My blood is boiling!'),
      L('Come! Let us dance in the flames of Dark History!'),
      L('A warrior who forgets battle is already dead!'),
    ],
    linkLines: [
      L('Turn X! Shining Finger—tear this era wide open!!'),
      L('I am the sword of the Moon—behold my majesty!'),
    ],
  },
  'Harry Ord': {
    name: 'Harry Ord',
    series: 'TURN A GUNDAM',
    deployLines: [
      L('Royal Guard Captain Harry Ord—stepping forward!'),
      L('For Queen Dianna’s honor, I shall not yield an inch!'),
      L('UNIVERSE!! Feel the brilliance of the golden Sumo!'),
    ],
    linkLines: [
      L('Gold Sumo, I-Field maximum—UNIVERSE!!'),
      L('No villain touches Her Majesty on my watch!'),
    ],
  },

  // === COSMIC ERA (SEED / DESTINY) ===
  'Kira Yamato': {
    name: 'Kira Yamato',
    series: 'GUNDAM SEED',
    deployLines: [
      L("I don't want to fight... but I won't let anyone else die!"),
      L('Feelings alone cannot protect the world—I have to act!'),
      L('Multi-lock engaged. Disabling weapons only!'),
    ],
    linkLines: [
      L('Kira Yamato—Freedom, launching!'),
      L('Full Burst Mode—clearing every threat in the sky!'),
    ],
  },
  'Athrun Zala': {
    name: 'Athrun Zala',
    series: 'GUNDAM SEED',
    deployLines: [
      L('Athrun Zala, moving out!'),
      L('Ask yourself what you are truly fighting for!'),
      L('I will cut through every lie on this battlefield.'),
    ],
    linkLines: [
      L('Justice, launching! Close-quarters intercept!'),
      L('Fatum-00 deployed—break their formation!'),
    ],
  },
  'Yzak Jule': {
    name: 'Yzak Jule',
    series: 'GUNDAM SEED',
    deployLines: [
      L("Out of my way! That Gundam's head is mine!"),
      L('Jule Team, charge! Leave nothing standing!'),
      L("Don't you dare look away from me!"),
    ],
    linkLines: [
      L('Duel Assault Shroud—purge and slice them in half!'),
      L('I’ll settle this score right here and now!'),
    ],
  },
  'Dearka Elthman': {
    name: 'Dearka Elthman',
    series: 'GUNDAM SEED',
    deployLines: [
      L('Great—leave the heavy artillery to me!'),
      L('Locking on from long range. Try dodging this!'),
      L("Hey, don't hog all the targets!"),
    ],
    linkLines: [
      L('Buster Gundam—Anti-Armor Shotgun and Hyper Impulse, fire!'),
      L('Combined cannon locked—say goodnight!'),
    ],
  },
  'Cagalli Yula Athha': {
    name: 'Cagalli Yula Athha',
    series: 'GUNDAM SEED',
    deployLines: [
      L('Running away solves nothing—stand and fight!'),
      L('Orb will never bow to fear or tyranny!'),
      L("I'm right here! Don't underestimate me!"),
    ],
    linkLines: [
      L('Strike Rouge, launching! Protect our home!'),
      L('Akatsuki’s golden wings will reflect every shot!'),
    ],
  },
  'Rau Le Creuset': {
    name: 'Rau Le Creuset',
    series: 'GUNDAM SEED',
    deployLines: [
      L('Knowing is not the same as understanding, my friend.'),
      L('Humanity chose this road—now watch it burn to ash!'),
      L('Hatred is the only true inheritance of mankind.'),
    ],
    linkLines: [
      L('Providence, DRAGOON System deployed—judgment has arrived!'),
      L('This is the door humanity opened for itself!'),
    ],
  },
  'Andrew Waldfeld': {
    name: 'Andrew Waldfeld',
    series: 'GUNDAM SEED',
    deployLines: [
      L('The Desert Tiger always savors a good blend—and a good battle.'),
      L('To end a war, you either crush the enemy or understand them.'),
      L('Watch the flanks—the sand hides more than you think.'),
    ],
  },
  'Mu La Flaga': {
    name: 'Mu La Flaga',
    series: 'GUNDAM SEED',
    deployLines: [
      L('After all—I am the man who makes the impossible possible!'),
      L('Hawk of Endymion, swooping in!'),
      L("Leave the crazy stunts to the adults, kids!"),
    ],
  },
  'Shinn Asuka': {
    name: 'Shinn Asuka',
    series: 'GUNDAM SEED DESTINY',
    deployLines: [
      L("I won't lose anything ever again!"),
      L('If power is what it takes to stop war, then give me power!'),
      L('Get out of my way—everyone who starts wars deserves to fall!'),
    ],
    linkLines: [
      L('Destiny, Wings of Light—full throttle!'),
      L('Arondight drawn! I’ll slice right through you!'),
    ],
  },
  'Rey Za Burrel': {
    name: 'Rey Za Burrel',
    series: 'GUNDAM SEED DESTINY',
    deployLines: [
      L('For the Destiny Plan—every obstacle will be removed.'),
      L('I have no tomorrow of my own... so I will secure the future!'),
      L('DRAGOON array deployed. Calculating firing corridors.'),
    ],
    linkLines: [
      L('Legend Gundam, intercepting—there is no escape!'),
      L('All beams converge—end this rebellion!'),
    ],
  },

  // === ANNO DOMINI (GUNDAM 00) ===
  'Setsuna F. Seiei': {
    name: 'Setsuna F. Seiei',
    series: 'GUNDAM 00',
    deployLines: [
      L('Setsuna F. Seiei—eliminating target.'),
      L('I am Gundam.'),
      L('Celestial Being, commencing armed intervention.'),
    ],
    linkLines: [
      L('Exia—cutting through the distortion of this world!'),
      L('Trans-Am!! Open the path to understanding!'),
    ],
  },
  'Tieria Erde': {
    name: 'Tieria Erde',
    series: 'GUNDAM 00',
    deployLines: [
      L('According to Veda’s plan, your defeat is already certain.'),
      L('You are unworthy to stand against Celestial Being.'),
      L('GN Field maximum—initiating total suppression!'),
    ],
    linkLines: [
      L('Virtue, GN Bazooka burst mode—fire!'),
      L('Trial System... judgment belongs to us!'),
    ],
  },
  'Lockon Stratos (Neil)': {
    name: 'Lockon Stratos (Neil)',
    series: 'GUNDAM 00',
    deployLines: [
      L('Lockon Stratos—sniping the target!'),
      L("Haro, keep the shields up—I've got the shot."),
      L("Aim true and don't blink. One bullet is all I need."),
    ],
    linkLines: [
      L('Dynames, targeting scope locked—bull’s-eye!'),
      L('Trans-Am sniping—never missing from orbit!'),
    ],
  },
  'Allelujah Haptism': {
    name: 'Allelujah Haptism',
    series: 'GUNDAM 00',
    deployLines: [
      L('Allelujah Haptism—Kyrios, intercepting at high speed!'),
      L('Hallelujah... lend me your reflexes just this once!'),
      L('No more innocent lives lost—moving in!'),
    ],
    linkLines: [
      L('Kyrios, flight mode—slicing straight through their ranks!'),
      L('Reflection and thought, fused as one!'),
    ],
  },

  // === ADVANCED GENERATION (GUNDAM AGE) ===
  'Flit Asuno': {
    name: 'Flit Asuno',
    series: 'GUNDAM AGE',
    deployLines: [
      L('I will become the savior who ends this war!'),
      L('AGE System, analyze the enemy—show me the evolution!'),
      L('I will never forgive the Vagan!'),
    ],
    linkLines: [
      L('Gundam AGE-1, launching! Witness our resolve!'),
      L('X-Rounder senses peak—strike true!'),
    ],
  },
  'Asemu Asuno': {
    name: 'Asemu Asuno',
    series: 'GUNDAM AGE',
    deployLines: [
      L("I don't need X-Rounder powers—I'm a Super Pilot!"),
      L('Skill and grit beat destiny every single time!'),
      L('AGE-2, full thrust—try keeping up with me!'),
    ],
    linkLines: [
      L('Super Pilot Asemu Asuno, breaking through!'),
      L('Double Bullet, high-speed assault!'),
    ],
  },
  'Zeheart Galette': {
    name: 'Zeheart Galette',
    series: 'GUNDAM AGE',
    deployLines: [
      L('For Eden—I will shoulder every sin of this war!'),
      L('My X-Rounder vision sees every move you make.'),
      L('Stand aside, Federation—Vagan’s future will not wait!'),
    ],
    linkLines: [
      L('Zeydra, crimson lightning—pierce the front line!'),
      L('For my people’s dream of Eden—charge!'),
    ],
  },

  // === POST DISASTER (IRON-BLOODED ORPHANS) ===
  'Mikazuki Augus': {
    name: 'Mikazuki Augus',
    series: 'IRON-BLOODED ORPHANS',
    deployLines: [
      L('Hey, Orga... what should I do next?'),
      L("You're in Tekkadan's way. So I'll crush you."),
      L("I don't care how big it is—I'll just smash it."),
    ],
    linkLines: [
      L('Give me everything you’ve got, Barbatos!'),
      L('Alaya-Vijnana limiter off—don’t hold back now!'),
    ],
  },
  'Akihiro Altland': {
    name: 'Akihiro Altland',
    series: 'IRON-BLOODED ORPHANS',
    deployLines: [
      L('I am Tekkadan’s shield—nobody gets past me!'),
      L('Come on! Let’s see if your armor holds up!'),
      L("For my brothers who didn't make it—I'm still standing!"),
    ],
    linkLines: [
      L('Gusion Rebake Full City—crushing grip!'),
      L('I’ll smash every last one of you with these nippers!'),
    ],
  },
  'McGillis Fareed': {
    name: 'McGillis Fareed',
    series: 'IRON-BLOODED ORPHANS',
    deployLines: [
      L('True power belongs to those with the will to seize it.'),
      L('The rot inside Gjallarhorn ends today.'),
      L('Bael’s soul still burns—witness the dawn of a new order.'),
    ],
    linkLines: [
      L('Gundam Bael—kneel before the founder’s blades!'),
      L('With Bael in hand, no chain can bind me!'),
    ],
  },
  'Vidar': {
    name: 'Vidar',
    series: 'IRON-BLOODED ORPHANS',
    deployLines: [
      L('I wear this mask for one reason—vengeance.'),
      L('Every thrust of this saber carries the ghosts of my friends.'),
      L('My blade does not miss the guilty.'),
    ],
    linkLines: [
      L('Gundam Vidar—Burst Saber, pierce through the lies!'),
      L('Remember the name of the friend you betrayed!'),
    ],
  },

  // === AD STELLA (WITCH FROM MERCURY) ===
  'Suletta Mercury': {
    name: 'Suletta Mercury',
    series: 'WITCH FROM MERCURY',
    deployLines: [
      L('If you run, you gain one... if you move forward, you gain two!'),
      L("I-I'll do my best! Aerial and I won't lose!"),
      L('Everyone is counting on me—moving forward!'),
    ],
    linkLines: [
      L('Aerial, Permet Score rising—let’s go together!'),
      L('GUND-BITs, form up! We can win this!'),
    ],
  },
  'Lauda Neill': {
    name: 'Lauda Neill',
    series: 'WITCH FROM MERCURY',
    deployLines: [
      L('For Jeturk House and my brother—I will not back down!'),
      L("You've ruined everything! I'll settle this myself!"),
      L('Stay out of my way—this duel is personal!'),
    ],
    linkLines: [
      L('Schwarzette, unleash the Guardian—feel my wrath!'),
      L('Jeturk pride never dies!'),
    ],
  },

  // === GQuuuuuuX ===
  'Amate Yuzuriha (Machu)': {
    name: 'Amate Yuzuriha (Machu)',
    series: 'GUNDAM GQuuuuuuX',
    deployLines: [
      L('I want to see what’s real—beyond this fake sky!'),
      L('Clan Battle starting! Catch me if you can!'),
      L('Whoa—the Kira-Kira is lighting up everywhere!'),
    ],
    linkLines: [
      L('GQuuuuuuX, Omega Psycommu unlocked—let’s fly!'),
      L('Through the Kira-Kira—full speed ahead!!'),
    ],
  },

  // === TOURNAMENT DECKS (v0.15.0) ===
  'Stellar Loussier': {
    name: 'Stellar Loussier',
    series: 'GUNDAM SEED DESTINY',
    deployLines: [
      L("I have to fight... so everyone stays safe!"),
      L("Gaia, transform! Nobody is hurting Shinn!"),
      L("Don't say that word... I won't let you scare me!"),
    ],
    linkLines: [
      L("Gaia Gundam, full speed—stay away from me!!"),
      L("Shinn... I'm right here!"),
    ],
  },
  'Auel Neider': {
    name: 'Auel Neider',
    series: 'GUNDAM SEED DESTINY',
    deployLines: [
      L("Hahaha! Time to sink some sitting ducks!"),
      L("Abyss Gundam moving in—watch your shields!"),
      L("Try keeping up with Phantom Pain's finest!"),
    ],
    linkLines: [
      L("Abyss, all beam cannons open—say goodnight!!"),
      L("Now this is what I call a hunting ground!"),
    ],
  },
  'Quatre Raberba Winner': {
    name: 'Quatre Raberba Winner',
    series: 'GUNDAM WING: ENDLESS WALTZ',
    deployLines: [
      L("Please stand down—I don't want to fight if we don't have to."),
      L("Everyone, hold formation! We win this together!"),
      L("The heart of outer space is weeping... we have to end this war."),
    ],
    linkLines: [
      L("Sandrock, lend me your strength—Heat Shotels ready!"),
      L("Zero System calm... I can hear everyone's hearts!"),
    ],
  },
  'Neo Lorrnoke': {
    name: 'Neo Lorrnoke',
    series: 'GUNDAM SEED DESTINY',
    deployLines: [
      L("Phantom Pain, form up on my wing—let's make this clean."),
      L("Funny... I've got a feeling I've flown this sky before."),
      L("Leave the impossible shots to your commander!"),
    ],
    linkLines: [
      L("Jet Striker full burn—watch how a pro handles this!"),
      L("I'm the man who makes the impossible possible—even behind a mask!"),
    ],
  },
  'Ple-Twelve': {
    name: 'Ple-Twelve',
    series: 'GUNDAM UNICORN',
    deployLines: [
      L("Ple-Twelve, commencing combat sortie... Gundam confirmed."),
      L("I am a weapon built for war—nothing more."),
      L("Locking on... the black lion answers my thoughts."),
    ],
    linkLines: [
      L("Banshee, Destroy Mode engaged—exterminate the Gundam!!"),
      L("My mind is burning... I can feel the psycoframe screaming!"),
    ],
  },
  // === GD07 BLAZING FIST & COMMUNITY DECK PILOTS ===
  'Shiro Amada': {
    name: 'Shiro Amada',
    series: 'THE 08TH MS TEAM',
    voicePending: true,
    deployLines: [
      L('08th MS Team, Ensign Shiro Amada moving out!'),
      L('I am going to live—and bring every one of my squadmates home!'),
      L('Hold the line! We push through this jungle together!'),
    ],
    linkLines: [
      L('Gundam Ez8, full throttle—watch my back, 08th Team!'),
      L('I will survive this fight with everything I have!'),
    ],
  },
  'Aina Sakhalin': {
    name: 'Aina Sakhalin',
    series: 'THE 08TH MS TEAM',
    voicePending: true,
    deployLines: [
      L('Aina Sakhalin, launching for combat test!'),
      L('Even across opposing lines, I believe we can understand each other.'),
      L('Apsaras systems stable—advancing into the sector.'),
    ],
    linkLines: [
      L('Apsaras, mega-particle cannon charging—clear the airspace!'),
      L('I will protect the people I care about, no matter the cost!'),
    ],
  },
  'Norris Packard': {
    name: 'Norris Packard',
    series: 'THE 08TH MS TEAM',
    voicePending: true,
    deployLines: [
      L('Norris Packard, Gouf Custom launching—find me a worthy target!'),
      L('I have found my place to die on this battlefield.'),
      L('Do not mistake a ground-type Zeon ace for easy prey!'),
    ],
    linkLines: [
      L('Gouf Custom, heat wire and Gatling shield—cutting through!'),
      L('For Lady Aina and my fallen comrades—here I come!'),
    ],
  },
  'Terry Sanders Jr.': {
    name: 'Terry Sanders Jr.',
    series: 'THE 08TH MS TEAM',
    voicePending: true,
    deployLines: [
      L('Reaper Sanders here—nobody dies on my third mission!'),
      L('08th MS Team, stay tight—I have your flank covered!'),
      L('Keep moving! Heavy firepower incoming from the ridge!'),
    ],
  },
  'Karen Joshua': {
    name: 'Karen Joshua',
    series: 'THE 08TH MS TEAM',
    voicePending: true,
    deployLines: [
      L('Karen Joshua moving in—quit daydreaming and watch your radar!'),
      L('Even with a GM head, this Gundam still hits hard!'),
      L('Veteran instincts beat textbook drills every single time!'),
    ],
  },
  'Allenby Beardsley': {
    name: 'Allenby Beardsley',
    series: 'G GUNDAM',
    voicePending: true,
    deployLines: [
      L('Neo Sweden representative Allenby Beardsley—ready to spar!'),
      L('Let’s make this Gundam Fight one nobody forgets!'),
      L('Beam ribbon deployed—try keeping up with my footwork!'),
    ],
    linkLines: [
      L('Berserker System engaged—Noble Gundam, full overdrive!!'),
      L('I won’t lose to anyone in this tournament!'),
    ],
  },
  'Sai Saici': {
    name: 'Sai Saici',
    series: 'G GUNDAM',
    voicePending: true,
    deployLines: [
      L('Dragon Gundam, Neo China—here comes the Shuffle Alliance!'),
      L('Watch out for my Dragon Claws—they bite fast!'),
      L('Shaolin martial arts never back down from a challenge!'),
    ],
  },
  'Chibodee Crocket': {
    name: 'Chibodee Crocket',
    series: 'G GUNDAM',
    voicePending: true,
    deployLines: [
      L('Neo America’s champ Chibodee Crocket stepping into the ring!'),
      L('Time for a Boxing Mode knockout—Cyclone Punch!'),
      L('The American Dream hits harder than any beam rifle!'),
    ],
  },
  'Kyral Mekirel': {
    name: 'Kyral Mekirel',
    series: 'G GUNDAM',
    voicePending: true,
    deployLines: [
      L('A warrior sees the battlefield with a calm spirit, not eyes alone.'),
      L('Mandala Gundam—let this bell toll for your defeat.'),
      L('Strike with serenity and precision!'),
    ],
  },
  'Lockon Stratos (Lyle)': {
    name: 'Lockon Stratos (Lyle)',
    series: 'MOBILE SUIT GUNDAM 00',
    voicePending: true,
    deployLines: [
      L('Lockon Stratos, Cherudim Gundam—sniping the target!'),
      L('I’m not my brother—I’ll pull this trigger my own way!'),
      L('Shield Bits deployed—try slipping past my crosshairs!'),
    ],
    linkLines: [
      L('Cherudim Gundam, targeted and firing—Trans-Am lock-on!'),
      L('One shot straight through their defenses!'),
    ],
  },
  'Hallelujah Haptism': {
    name: 'Hallelujah Haptism',
    series: 'MOBILE SUIT GUNDAM 00',
    voicePending: true,
    deployLines: [
      L('Hah! Time to tear their formation wide open!'),
      L('Step aside, Allelujah—let a real Super Soldier fight!'),
      L('Reflexes at maximum—nobody touches this Gundam!'),
    ],
    linkLines: [
      L('Kyrios, full speed—shred every last one of them!!'),
      L('Thought and reflex in perfect sync—try surviving this!'),
    ],
  },
  'Mr. Bushido': {
    name: 'Mr. Bushido',
    series: 'MOBILE SUIT GUNDAM 00',
    voicePending: true,
    deployLines: [
      L('I ask for nothing but a duel worthy of a warrior!'),
      L('Call me Mr. Bushido—draw your blade, Gundam!'),
      L('Speed, edge, and conviction—all poured into a single strike!'),
    ],
    linkLines: [
      L('Masurao, Trans-Am unleashed—cross blades with me now!!'),
      L('Behold the razor edge of a true samurai!'),
    ],
  },
  'Louise Halevy': {
    name: 'Louise Halevy',
    series: 'MOBILE SUIT GUNDAM 00',
    voicePending: true,
    deployLines: [
      L('Louise Halevy, A-Laws sortie—locking onto target!'),
      L('I won’t let Celestial Being take anything else from me!'),
      L('Stay focused... I will finish this mission!'),
    ],
  },
  'Soma Peries': {
    name: 'Soma Peries',
    series: 'MOBILE SUIT GUNDAM 00',
    voicePending: true,
    deployLines: [
      L('Super Soldier Soma Peries, deploying to intercept.'),
      L('Quantum brainwaves synchronized—commencing engagement.'),
      L('My duty is clear—no hesitation on the battlefield.'),
    ],
  },
  'Kio Asuno': {
    name: 'Kio Asuno',
    series: 'MOBILE SUIT GUNDAM AGE',
    voicePending: true,
    deployLines: [
      L('Kio Asuno, Gundam AGE-3 launching!'),
      L('I want to protect everyone without losing who we are!'),
      L('I can feel their voices—there has to be a better way!'),
    ],
    linkLines: [
      L('AGE-FX, C-Funnels deploy—stop this fighting right now!'),
      L('Three generations of the Asuno family are with me!'),
    ],
  },
  'Captain Ash': {
    name: 'Captain Ash',
    series: 'MOBILE SUIT GUNDAM AGE',
    voicePending: true,
    deployLines: [
      L('Bisidian Space Pirates—Captain Ash taking the point!'),
      L('Dark Hound moving in—watch your blind spot!'),
      L('Only a Super Pilot can dance through this crossfire!'),
    ],
    linkLines: [
      L('Gundam AGE-2 Dark Hound, anchor shot—lock them down!'),
      L('The shadows of space belong to Bisidian!'),
    ],
  },
  'Fram Nara': {
    name: 'Fram Nara',
    series: 'MOBILE SUIT GUNDAM AGE',
    voicePending: true,
    deployLines: [
      L('Fram Nara, Fawn Farsia launching for Commander Zeheart!'),
      L('I will carve open the path to Eden myself!'),
      L('Farsia Bits, surround the target!'),
    ],
  },
  'Cima Garahau': {
    name: 'Cima Garahau',
    series: 'GUNDAM 0083',
    voicePending: true,
    deployLines: [
      L('Cima Fleet, move out—nobody leaves us out in the cold again!'),
      L('Gerbera Tetra, full thrust—let’s turn this battle upside down!'),
      L('Keep your head down if you want to survive my barrage!'),
    ],
    linkLines: [
      L('Gerbera Tetra, beam machine gun blazing—clear the deck!'),
      L('You picked the wrong space pirate to cross!'),
    ],
  },
  'Nigel Garrett': {
    name: 'Nigel Garrett',
    series: 'GUNDAM UNICORN',
    voicePending: true,
    deployLines: [
      L('Tri-Star leader Nigel Garrett, Jesta squad moving in!'),
      L('Formation tight—we escort the Unicorn straight to the line!'),
      L('Londo Bell special ops never miss their mark!'),
    ],
  },
};

export const RIVAL_EXCHANGES: RivalBanterPair[] = [
  // 1. Amuro Ray <-> Char Aznable (THE ultimate Gundam rivalry)
  {
    pilotA: 'Amuro Ray',
    pilotB: 'Char Aznable',
    series: 'MOBILE SUIT GUNDAM',
    aToB: [
      {
        attacker: L("You're just a coward who hides behind a mask, Char!"),
        defender: L("I'm not hiding from you, Amuro. You don't understand the burden of my destiny!"),
      },
      {
        attacker: L('Why do you keep throwing lives away for a dead grudge, Char?!'),
        defender: L("Because humanity's souls are still weighed down by gravity, Amuro!"),
      },
      {
        attacker: L("I can read your moves, Char—your Red Comet days end right here!"),
        defender: L("Show me that Newtype brilliance then, Amuro—don't disappoint me!"),
      },
    ],
    bToA: [
      {
        attacker: L('Let me test the mettle of the Federation’s White Devil, Amuro!'),
        defender: L("Bring it on, Char! I won't let you drop another shadow over Earth!"),
      },
      {
        attacker: L('You still cling to naive hope, Amuro—history demands a reckoning!'),
        defender: L("People can still change, Char! That's why I'm stopping you!"),
      },
      {
        attacker: L('Come, Amuro! Only one of us walks out of this sky!'),
        defender: L('Then let’s finish this once and for all, Char!'),
      },
    ],
  },
  // 2. Amuro Ray <-> Lalah Sune
  {
    pilotA: 'Amuro Ray',
    pilotB: 'Lalah Sune',
    series: 'MOBILE SUIT GUNDAM',
    aToB: [
      {
        attacker: L("Lalah! Why are you fighting?! We don't have to destroy each other!"),
        defender: L('You came too late, Amuro... my heart already belongs to the Colonel.'),
      },
      {
        attacker: L('I can hear your voice inside my mind—please, stop the bits!'),
        defender: L('If you strike me down, Amuro, the light will still remain...'),
      },
    ],
    bToA: [
      {
        attacker: L('Forgive me, Amuro... I must protect the man who saved me!'),
        defender: L('Lalah, please—there has to be another way!'),
      },
    ],
  },
  // 3. Amuro Ray <-> Full Frontal
  {
    pilotA: 'Amuro Ray',
    pilotB: 'Full Frontal',
    series: 'UC LEGACY',
    aToB: [
      {
        attacker: L('That voice... that red aura... are you really Char?!'),
        defender: L('A ghost of the past, perhaps—yet sharper than your memories, Amuro Ray.'),
      },
    ],
    bToA: [
      {
        attacker: L('So this is the legendary White Devil—let us test the myth!'),
        defender: L("You're an empty echo of Char—and I won't let you haunt this era!"),
      },
    ],
  },
  // 4. Banagher Links <-> Full Frontal
  {
    pilotA: 'Banagher Links',
    pilotB: 'Full Frontal',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L("You've given up on people—I'll prove possibility still exists!"),
        defender: L('Empty optimism cannot feed Spacenoids, boy. Show me your Unicorn!'),
      },
      {
        attacker: L("Even if humanity fails a hundred times—even so, I'll still believe!"),
        defender: L('"Even so"... how painfully young. Let the Sinanju answer you!'),
      },
    ],
    bToA: [
      {
        attacker: L('Hand over Laplace’s Box, boy—you cannot bear its weight.'),
        defender: L("The Box isn't a weapon for your vengeance! Unicorn, hold the line!"),
      },
      {
        attacker: L('You are nothing more than a child piloting a monster.'),
        defender: L("Then watch what this child can protect, Full Frontal!"),
      },
    ],
  },
  // 5. Banagher Links <-> Marida Cruz
  {
    pilotA: 'Banagher Links',
    pilotB: 'Marida Cruz',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L("Marida! You don't have to be anyone's weapon anymore!"),
        defender: L('A Gundam is my enemy... that is the only truth burned into me!'),
      },
    ],
    bToA: [
      {
        attacker: L('Gundam... I will tear you apart with my own hands!'),
        defender: L('Wake up, Marida! I know your real heart is still in there!'),
      },
    ],
  },
  // 6. Banagher Links <-> Riddhe Marcenas
  {
    pilotA: 'Banagher Links',
    pilotB: 'Riddhe Marcenas',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L("Riddhe, stop! Don't let the Banshee swallow your soul!"),
        defender: L('Shut up, Banagher! You took everything from me—including Audrey!'),
      },
    ],
    bToA: [
      {
        attacker: L('Why does everyone look at YOU, Banagher?! Burn in black fire!'),
        defender: L("I'm not your enemy, Riddhe—look at what this anger is doing to you!"),
      },
    ],
  },
  // 7. Banagher Links <-> Angelo Sauper
  {
    pilotA: 'Banagher Links',
    pilotB: 'Angelo Sauper',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L('Step aside! I need to speak with Full Frontal!'),
        defender: L('Insolent brat! You are not worthy to stand in the Captain’s presence!'),
      },
    ],
    bToA: [
      {
        attacker: L('Die, Gundam! Nobody stains the Captain’s pride!'),
        defender: L("I won't back down—Unicorn, push through!"),
      },
    ],
  },
  // 8. Heero Yuy <-> Zechs Merquise
  {
    pilotA: 'Heero Yuy',
    pilotB: 'Zechs Merquise',
    series: 'GUNDAM WING',
    aToB: [
      {
        attacker: L('Zechs Merquise—Zero predicts your defeat. Preparing to eliminate.'),
        defender: L('Come, Heero Yuy! Let our systems clash at the edge of perfection!'),
      },
      {
        attacker: L('You became a villain just to end war—I will stop you here.'),
        defender: L('Then prove your peace is stronger than my blade, Heero!'),
      },
    ],
    bToA: [
      {
        attacker: L('Show me how far the pilot of Wing can fly, Heero Yuy!'),
        defender: L('Further than you, Zechs. Mission parameters locked.'),
      },
      {
        attacker: L('Epyon sees every move you make—can your Zero keep pace?!'),
        defender: L('I don’t need fate to win. I’ll shoot down your future.'),
      },
    ],
  },
  // 9. Heero Yuy <-> Chang Wufei
  {
    pilotA: 'Heero Yuy',
    pilotB: 'Chang Wufei',
    series: 'GUNDAM WING',
    aToB: [
      {
        attacker: L('Wufei—the war is over. Lower your weapon.'),
        defender: L('Never! Show me if your so-called peace can survive Nataku’s fangs!'),
      },
    ],
    bToA: [
      {
        attacker: L('Answer me, Heero! Are we warriors or mere tools of peace?!'),
        defender: L('We fight so no one else has to pick up a rifle, Wufei.'),
      },
    ],
  },
  // 10. Heero Yuy <-> Duo Maxwell
  {
    pilotA: 'Heero Yuy',
    pilotB: 'Duo Maxwell',
    series: 'GUNDAM WING',
    aToB: [
      {
        attacker: L('Move, Duo. You are in my line of fire.'),
        defender: L("Whoa, easy there, partner—we're supposed to be on the same side!"),
      },
    ],
    bToA: [
      {
        attacker: L('Hey Heero, try dodging the God of Death for once!'),
        defender: L('Predictable. Your stealth pattern has a 0.3-second flaw.'),
      },
    ],
  },
  // 11. Kira Yamato <-> Athrun Zala
  {
    pilotA: 'Kira Yamato',
    pilotB: 'Athrun Zala',
    series: 'GUNDAM SEED',
    aToB: [
      {
        attacker: L("Athrun! Why do we have to point our blades at each other?!"),
        defender: L("Because you chose the enemy's side, Kira! Don't hold back!"),
      },
      {
        attacker: L("I don't want to hurt you, Athrun—please, stop this!"),
        defender: L('Words won’t save us now, Kira—raise your sword!'),
      },
    ],
    bToA: [
      {
        attacker: L("Kira!! Why won't you come back to us?!"),
        defender: L("Because the people I want to protect are right here, Athrun!"),
      },
      {
        attacker: L("If you stand in ZAFT's way, then I have no choice—Kira!"),
        defender: L("Then I'll disarm you myself, Athrun—I won't let either of us die!"),
      },
    ],
  },
  // 12. Kira Yamato <-> Rau Le Creuset
  {
    pilotA: 'Kira Yamato',
    pilotB: 'Rau Le Creuset',
    series: 'GUNDAM SEED',
    aToB: [
      {
        attacker: L('Even if the world is full of pain, I still have a world I want to protect!'),
        defender: L('Brave words from a lab-grown dream—let us see them shatter, Kira Yamato!'),
      },
      {
        attacker: L("You have no right to judge all of humanity, Creuset!"),
        defender: L('I am the ONLY one with that right—for I am the result of their greed!'),
      },
    ],
    bToA: [
      {
        attacker: L('This is mankind’s true face—hate, envy, and ruin! Accept it, Kira!'),
        defender: L("No! People can choose another path—and I'll prove it right now!"),
      },
    ],
  },
  // 13. Kira Yamato <-> Shinn Asuka
  {
    pilotA: 'Kira Yamato',
    pilotB: 'Shinn Asuka',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L('Your anger is blinding you—fighting like this only breeds more grief!'),
        defender: L("Shut up, Freedom! You don't know a thing about what I lost!!"),
      },
    ],
    bToA: [
      {
        attacker: L("You're the one who took everything from me—Freedom, go down!!"),
        defender: L("I won't let your hatred destroy another life—brace yourself!"),
      },
    ],
  },
  // 14. Kira Yamato <-> Yzak Jule
  {
    pilotA: 'Kira Yamato',
    pilotB: 'Yzak Jule',
    series: 'GUNDAM SEED',
    aToB: [
      {
        attacker: L('Stand down—I only want to stop the fighting!'),
        defender: L("Like hell I will! Pay me back for this scar, Strike!!"),
      },
    ],
    bToA: [
      {
        attacker: L("Found you, Gundam! You're mine this time!!"),
        defender: L("Always rushing in headfirst—I'll knock out your weapons!"),
      },
    ],
  },
  // 15. Kira Yamato <-> Andrew Waldfeld
  {
    pilotA: 'Kira Yamato',
    pilotB: 'Andrew Waldfeld',
    series: 'GUNDAM SEED',
    aToB: [
      {
        attacker: L("Why do we have to fight when we've shared a table together?!"),
        defender: L('Because on the battlefield, boy, only the stronger conviction survives!'),
      },
    ],
    bToA: [
      {
        attacker: L('Show the Desert Tiger what you’ve decided to fight for, Kira!'),
        defender: L("I won't run away anymore—here I come!"),
      },
    ],
  },
  // 16. Athrun Zala <-> Shinn Asuka
  {
    pilotA: 'Athrun Zala',
    pilotB: 'Shinn Asuka',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L('Wake up, Shinn! You’re being used as a pawn for war!'),
        defender: L("You betrayed us, Athrun! Don't lecture me now!!"),
      },
    ],
    bToA: [
      {
        attacker: L("Get out of my way, Athrun—I'm the only one who can end this war!"),
        defender: L('Fool! Power without heart only brings ruin, Shinn!'),
      },
    ],
  },
  // 17. Mu La Flaga <-> Rau Le Creuset
  {
    pilotA: 'Mu La Flaga',
    pilotB: 'Rau Le Creuset',
    series: 'GUNDAM SEED',
    aToB: [
      {
        attacker: L('I can always smell your bad vibes across space, Creuset!'),
        defender: L('Ah, my dear brother-in-blood... still playing the gallant hero?'),
      },
    ],
    bToA: [
      {
        attacker: L('Your father’s arrogance lives on in you, Mu La Flaga!'),
        defender: L("Keep my old man out of it—I'm the guy who makes the impossible possible!"),
      },
    ],
  },
  // 18. Domon Kasshu <-> Master Asia
  {
    pilotA: 'Domon Kasshu',
    pilotB: 'Master Asia',
    series: 'G GUNDAM',
    aToB: [
      {
        attacker: L('Master Asia!! Why did you betray the Shuffle Alliance?!'),
        defender: L('Foolish pupil! If you want answers, carve them out with your fists!!'),
      },
      {
        attacker: L('The School of the Undefeated of the East—I will surpass you, Master!'),
        defender: L('Haha! Show me the fire in your soul, Domon!!'),
      },
    ],
    bToA: [
      {
        attacker: L('Come, Domon! Let your old Master test whether your heart still burns!'),
        defender: L('My hand is burning red—I won’t lose to you, Master Asia!!'),
      },
    ],
  },
  // 19. Judau Ashta <-> Haman Karn
  {
    pilotA: 'Judau Ashta',
    pilotB: 'Haman Karn',
    series: 'GUNDAM ZZ',
    aToB: [
      {
        attacker: L("You're the one twisting people's lives for power, Haman!"),
        defender: L('Impudent boy! Feel the crushing pressure of a true ruler!'),
      },
    ],
    bToA: [
      {
        attacker: L('Join me, Judau Ashta—or be erased by my funnels!'),
        defender: L('No thanks! I’m smashing your cold world wide open, Haman!'),
      },
    ],
  },
  // 20. Judau Ashta <-> Elpeo Ple
  {
    pilotA: 'Judau Ashta',
    pilotB: 'Elpeo Ple',
    series: 'GUNDAM ZZ',
    aToB: [
      {
        attacker: L('Hey Ple, knock it off—we’re not supposed to fight!'),
        defender: L('Then stop running away and play with me, Judau!'),
      },
    ],
    bToA: [
      {
        attacker: L('Judau! Look at me—I’m gonna catch you!'),
        defender: L('Whoa, easy with those funnels, Ple!'),
      },
    ],
  },
  // 21. Paptimus Scirocco <-> Haman Karn
  {
    pilotA: 'Paptimus Scirocco',
    pilotB: 'Haman Karn',
    series: 'ZETA GUNDAM',
    aToB: [
      {
        attacker: L('Your Zeon nostalgia is obsolete, Haman Karn.'),
        defender: L('Arrogant man from Jupiter—you will regret crossing Axis!'),
      },
    ],
    bToA: [
      {
        attacker: L('Step down from the stage, Scirocco—this era belongs to Neo Zeon!'),
        defender: L('Amusing. Let us see whose pressure breaks first, Haman.'),
      },
    ],
  },
  // 22. Char Aznable <-> Haman Karn
  {
    pilotA: 'Char Aznable',
    pilotB: 'Haman Karn',
    series: 'ZETA GUNDAM',
    aToB: [
      {
        attacker: L('You are using Mineva as a puppet, Haman—I cannot allow it!'),
        defender: L('You abandoned Axis and dare lecture me, Char Aznable?!'),
      },
    ],
    bToA: [
      {
        attacker: L('Come back to Neo Zeon, Char—or fall before the Qubeley!'),
        defender: L('My path is my own, Haman—I will not bow to your ambition!'),
      },
    ],
  },
  // 23. Char Aznable <-> Paptimus Scirocco
  {
    pilotA: 'Char Aznable',
    pilotB: 'Paptimus Scirocco',
    series: 'ZETA GUNDAM',
    aToB: [
      {
        attacker: L('A manipulator like you has no place guiding humanity, Scirocco!'),
        defender: L('Spoken like a man who still fears his own destiny, Char Aznable.'),
      },
    ],
    bToA: [
      {
        attacker: L('Step aside, Red Comet—the old stars must give way to the new!'),
        defender: L('Then let us see if The O can outrun my resolve, Scirocco!'),
      },
    ],
  },
  // 24. Mikazuki Augus <-> McGillis Fareed
  {
    pilotA: 'Mikazuki Augus',
    pilotB: 'McGillis Fareed',
    series: 'IRON-BLOODED ORPHANS',
    aToB: [
      {
        attacker: L("If you're in Orga's way, McGillis, Barbatos is smashing right through you."),
        defender: L('Magnificent savagery... show me the fangs of Tekkadan’s devil!'),
      },
    ],
    bToA: [
      {
        attacker: L('Let Bael test whether the Demon of Mars deserves his legend!'),
        defender: L('Fine by me. Give me more, Barbatos.'),
      },
    ],
  },
  // 25. Mikazuki Augus <-> Vidar
  {
    pilotA: 'Mikazuki Augus',
    pilotB: 'Vidar',
    series: 'IRON-BLOODED ORPHANS',
    aToB: [
      {
        attacker: L("Weird masked guy... you're annoying. I'll break your sword."),
        defender: L('You and McGillis will pay for every drop of blood you spilled!'),
      },
    ],
    bToA: [
      {
        attacker: L('Barbatos! Feel the wrath of the comrades you cut down!'),
        defender: L("Don't remember you—doesn't matter. I'll still crush you."),
      },
    ],
  },
  // 26. McGillis Fareed <-> Vidar
  {
    pilotA: 'McGillis Fareed',
    pilotB: 'Vidar',
    series: 'IRON-BLOODED ORPHANS',
    aToB: [
      {
        attacker: L('That stance... Gaelio, you crawled back from the grave just for me?'),
        defender: L('Yes, McGillis! To strip away your gilded lies with my own blade!'),
      },
    ],
    bToA: [
      {
        attacker: L('McGillis!! For Carta, for Ein, for our friendship—draw your swords!'),
        defender: L('Then witness the power of Bael—my oldest friend!'),
      },
    ],
  },
  // 27. Suletta Mercury <-> Lauda Neill
  {
    pilotA: 'Suletta Mercury',
    pilotB: 'Lauda Neill',
    series: 'WITCH FROM MERCURY',
    aToB: [
      {
        attacker: L('Lauda, please stop! Guel wouldn’t want you fighting like this!'),
        defender: L("Shut up, Mercury! You witches stole my brother's future!"),
      },
    ],
    bToA: [
      {
        attacker: L("I'll end the curse of Gundams right here—Schwarzette, strike!"),
        defender: L("I won't run away! Aerial, protect everyone!"),
      },
    ],
  },
  // 28. Loran Cehack <-> Gym Ghingnham
  {
    pilotA: 'Loran Cehack',
    pilotB: 'Gym Ghingnham',
    series: 'TURN A GUNDAM',
    aToB: [
      {
        attacker: L('War is not a game, Ghingnham—I will stop the Turn X!'),
        defender: L('Hahaha! Come, little brother of Turn X—let us wake Dark History!'),
      },
    ],
    bToA: [
      {
        attacker: L('Show me the true fangs of the White Doll, boy!!'),
        defender: L('The Turn A is for peace—not your madness, Ghingnham!'),
      },
    ],
  },
  // 29. Asemu Asuno <-> Zeheart Galette
  {
    pilotA: 'Asemu Asuno',
    pilotB: 'Zeheart Galette',
    series: 'GUNDAM AGE',
    aToB: [
      {
        attacker: L('Zeheart! Remember the promise we made at school—stop this war!'),
        defender: L('I left that boy behind for Eden, Asemu—now face me as an enemy!'),
      },
    ],
    bToA: [
      {
        attacker: L('Even without X-Rounder power, you still stand before me, Asemu?!'),
        defender: L("I'm a Super Pilot, Zeheart—I'll beat your fate and bring you back!"),
      },
    ],
  },
  // 30. Hathaway Noa <-> Lane Aim
  {
    pilotA: 'Hathaway Noa',
    pilotB: 'Lane Aim',
    series: "HATHAWAY'S FLASH",
    aToB: [
      {
        attacker: L("You're flying too fast for your own sensors, Lane Aim!"),
        defender: L('Don’t preach to me, Mafty! Penelope will drag you out of the sky!'),
      },
    ],
    bToA: [
      {
        attacker: L('Got you in my sights, Mafty—nowhere left to hide!'),
        defender: L('You only see the bait, Lane—watch the Funnel Missiles!'),
      },
    ],
  },
  // 31. Christina Mackenzie <-> Mikhail Kaminsky
  {
    pilotA: 'Christina Mackenzie',
    pilotB: 'Mikhail Kaminsky',
    series: '0080: WAR IN THE POCKET',
    aToB: [
      {
        attacker: L("I won't let you tear this colony apart—Alex, firing!"),
        defender: L('Heh, pretty quick for a test pilot—let’s see if your armor takes a mine!'),
      },
    ],
    bToA: [
      {
        attacker: L('Nothing personal, kid—Cyclops Team always finishes the job!'),
        defender: L('Not today! Arm Gatling, full burst!'),
      },
    ],
  },
  // 32. Quatre Raberba Winner <-> Zechs Merquise
  {
    pilotA: 'Quatre Raberba Winner',
    pilotB: 'Zechs Merquise',
    series: 'GUNDAM WING',
    aToB: [
      {
        attacker: L("Zechs, stop this madness—the colonies don't want another war!"),
        defender: L('Kindness alone cannot break humanity’s cycle, Quatre—draw your Shotels!'),
      },
    ],
    bToA: [
      {
        attacker: L('Step aside, boy of Winner—your gentle ideals will shatter here!'),
        defender: L('I won’t let you drag the Earth into ruin—Sandrock, hold the line!'),
      },
    ],
  },
  // 33. Stellar Loussier <-> Shinn Asuka
  {
    pilotA: 'Stellar Loussier',
    pilotB: 'Shinn Asuka',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L("Stay back! I have to destroy all the enemies... I don't want to die!!"),
        defender: L("Stellar, stop!! It's me—Shinn! You don't have to fight anymore!!"),
      },
    ],
    bToA: [
      {
        attacker: L("Stellar, please hear me—I promised I'd protect you!!"),
        defender: L('Shinn...? My head hurts... why are we fighting?!'),
      },
    ],
  },
  // 34. Stellar Loussier <-> Kira Yamato
  {
    pilotA: 'Stellar Loussier',
    pilotB: 'Kira Yamato',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L("I'll destroy every Gundam in my way!!"),
        defender: L("Stop—you're going to get yourself killed! I'm disabling your weapons!"),
      },
    ],
    bToA: [
      {
        attacker: L("Please, stop attacking the city—I don't want to shoot you!"),
        defender: L("No! Neo told me to protect everyone—stay away!!"),
      },
    ],
  },
  // 35. Neo Lorrnoke <-> Kira Yamato
  {
    pilotA: 'Neo Lorrnoke',
    pilotB: 'Kira Yamato',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L('Freedom! Let’s see if your reflexes match the rumors, kid!'),
        defender: L('That voice... that flying style... Lieutenant Mu?! Is that really you?!'),
      },
    ],
    bToA: [
      {
        attacker: L("Who are you behind that mask?! Why do you fight just like Mu?!"),
        defender: L("Wrong guy, kid—the name's Neo Lorrnoke. Now watch your six!"),
      },
    ],
  },
  // 36. Neo Lorrnoke <-> Athrun Zala
  {
    pilotA: 'Neo Lorrnoke',
    pilotB: 'Athrun Zala',
    series: 'GUNDAM SEED DESTINY',
    aToB: [
      {
        attacker: L('Long time no see—or have we met before, ZAFT ace?'),
        defender: L("No way... La Flaga?! What did Phantom Pain do to you?!"),
      },
    ],
    bToA: [
      {
        attacker: L('Take off that mask and answer me—are you Mu La Flaga?!'),
        defender: L('Save the sob story for after you dodge my barrels!'),
      },
    ],
  },
  // 37. Ple-Twelve <-> Banagher Links
  {
    pilotA: 'Ple-Twelve',
    pilotB: 'Banagher Links',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L('Unicorn... Gundam... you are my enemy. I will destroy you!!'),
        defender: L("Marida!! Wake up—you're not Ple-Twelve, remember who you are!!"),
      },
    ],
    bToA: [
      {
        attacker: L('Marida, listen to my voice—break free from the Banshee!!'),
        defender: L('Stop calling that name!! I am Ple-Twelve... the black Unicorn!!'),
      },
    ],
  },
  // 38. Ple-Twelve <-> Riddhe Marcenas
  {
    pilotA: 'Ple-Twelve',
    pilotB: 'Riddhe Marcenas',
    series: 'GUNDAM UNICORN',
    aToB: [
      {
        attacker: L('Federation pilot—stand aside or be torn apart by the Banshee!'),
        defender: L("A Cyber-Newtype in a black Unicorn?! I won't let you reach Audrey!"),
      },
    ],
    bToA: [
      {
        attacker: L("You're just a puppet of the Vist Foundation—get out of my sky!!"),
        defender: L('Then test your resolve against the black lion’s claws!'),
      },
    ],
  },
];

// Non-repeating random pick memory (so repeated deploys/clashes always cycle fresh lines!)
const lastDeployIdx = new Map<string, number>();
const lastRivalIdx = new Map<string, number>();

function pickNonRepeating<T>(key: string, pool: T[], cache: Map<string, number>): T {
  if (pool.length <= 1) return pool[0];
  const prev = cache.get(key) ?? -1;
  let idx = Math.floor(Math.random() * pool.length);
  if (idx === prev) idx = (idx + 1) % pool.length;
  cache.set(key, idx);
  return pool[idx];
}

/** Resolve canonical Pilot name from either a PILOT card or a Command-as-Pilot card. */
export function resolvePilotName(cardId?: string | null): string | null {
  if (!cardId) return null;
  const def = CARDS[cardId];
  if (!def) return null;
  if (def.type === 'PILOT') return def.name;
  if (def.commandPilotName) return def.commandPilotName;
  return null;
}

export interface SelectedDeployCallout {
  pilotCardId: string;
  pilotName: string;
  series: string;
  line: PilotLine;
  isLinked: boolean;
}

export function pickPilotDeployCallout(
  pilotCardId: string,
  isLinked: boolean
): SelectedDeployCallout | null {
  const pilotName = resolvePilotName(pilotCardId);
  if (!pilotName) return null;
  const profile = PILOT_PROFILES[pilotName];
  if (!profile) {
    return {
      pilotCardId,
      pilotName,
      series: CARDS[pilotCardId]?.sourceTitle || 'GUNDAM',
      line: L(`${pilotName}, launching!`),
      isLinked,
    };
  }
  const pool =
    isLinked && profile.linkLines && profile.linkLines.length > 0
      ? [...profile.linkLines, ...profile.deployLines.slice(0, 1)]
      : profile.deployLines;
  const key = `${pilotName}|${isLinked ? 'link' : 'pair'}`;
  const rawLine = pickNonRepeating(key, pool, lastDeployIdx);
  const voiceUrl = rawLine.audioUrl ?? getPilotVoiceUrl(profile.name, rawLine.text);
  const line: PilotLine = voiceUrl ? { ...rawLine, audioUrl: voiceUrl } : rawLine;
  return {
    pilotCardId,
    pilotName: profile.name,
    series: profile.series,
    line,
    isLinked,
  };
}

export interface SelectedRivalExchange {
  series: string;
  attackerCardId: string;
  attackerName: string;
  attackerLine: PilotLine;
  defenderCardId: string;
  defenderName: string;
  defenderLine: PilotLine;
}

export function pickRivalClashExchange(
  attackerPilotCardId?: string | null,
  defenderPilotCardId?: string | null
): SelectedRivalExchange | null {
  const attName = resolvePilotName(attackerPilotCardId);
  const defName = resolvePilotName(defenderPilotCardId);
  if (!attName || !defName || attName === defName) return null;

  const withVoice = (pilot: string, raw: PilotLine): PilotLine => {
    const url = raw.audioUrl ?? getPilotVoiceUrl(pilot, raw.text);
    return url ? { ...raw, audioUrl: url } : raw;
  };

  for (const pair of RIVAL_EXCHANGES) {
    if (pair.pilotA === attName && pair.pilotB === defName && pair.aToB.length > 0) {
      const ex = pickNonRepeating(`${attName}>${defName}`, pair.aToB, lastRivalIdx);
      return {
        series: pair.series,
        attackerCardId: attackerPilotCardId!,
        attackerName: attName,
        attackerLine: withVoice(attName, ex.attacker),
        defenderCardId: defenderPilotCardId!,
        defenderName: defName,
        defenderLine: withVoice(defName, ex.defender),
      };
    }
    if (pair.pilotB === attName && pair.pilotA === defName && pair.bToA.length > 0) {
      const ex = pickNonRepeating(`${attName}>${defName}`, pair.bToA, lastRivalIdx);
      return {
        series: pair.series,
        attackerCardId: attackerPilotCardId!,
        attackerName: attName,
        attackerLine: withVoice(attName, ex.attacker),
        defenderCardId: defenderPilotCardId!,
        defenderName: defName,
        defenderLine: withVoice(defName, ex.defender),
      };
    }
  }
  return null;
}
