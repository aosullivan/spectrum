// Whom he can speak to, and what for. The people, what they say, what they ask,
// what they pay and when they will ask it are all the game's own (denizens.ts,
// errands.ts, goals.ts, by way of data/rpg.js); this stands them where they can
// be got to, gives him a key to speak with, and shows it.
//
// Load it after fight.js and play.js and before main.js. It changes neither: it
// goes round WL.goer and WL.scenes.glide.
"use strict";
window.WL = window.WL || {};
(() => {
const G = WL.geo, { clamp, mix, MAT } = G, TAU = Math.PI * 2, GOLD = "#ffd27a", STAND_OFF = 9, page = typeof document !== "undefined";

// ------------------------------------------------------------- who, and where
/**
 * One line for each: who it is in denizens.ts, where, and which figure below.
 * `lines`, `ask`, `waiting` and `thanks` are for words that are wrong from here;
 * with none of them, what is said in the game is said. `after` is for once they have
 * been helped, and have paid for it. `needs` is what has to be
 * loaded before there is anywhere for them to be, and `then` what is different once
 * something more is. `moves` is for somebody who goes elsewhere once something is done,
 * which they do when he is not looking.
 */
const PEOPLE = [
  // By the road, a little on from where he starts, so that the village can wait.
  { id: "village-innkeeper", x: -12, y: 244, face: 1.1, figure: "innkeeper", lines: ["I WOULD NOT GO UP THAT ROAD IF I WERE YOU. FOLK HAVE HEARD THINGS MOVING BY THE KEEP."], ask: ["THERE ARE THREE BANDS OF GOBLINS ON THE ROAD NORTH OF HERE, AND THE LAST OF THEM HAS MY CART.", "SEE THEM OFF, ALL THREE, AND I WILL PAY YOU FOR IT. MIND THE BIG ONE."], thanks: "I SAW THE LIGHTNING FROM HERE. HERE IS YOUR MONEY. AND THERE IS A BED FOR YOU, ANY NIGHT YOU WANT IT. COME TO ME AND I WILL SEE YOU RIGHT.", after: ["THE KETTLE IS ON AND THE BED IS MADE. SIT DOWN BEFORE YOU FALL DOWN.", "THERE. YOU LOOK MORE LIKE YOURSELF. MIND HOW YOU GO."] },
  // Where the greenwood begins, with the camp due north, as is said.
  { id: "elf-warden", x: 400, y: 890, figure: "warden", then: { needs: "homes", x: 458, y: 906, face: -0.12 } },   // looking over the screen at them (homes.js)
  // By his own fire, once there is a hut for him to have one in front of (hermit.js, hut.js). In the game he says to charge up and no more, and not everybody can who has only seen off the goblins.
  { id: "hermit", x: -909, y: 1516, figure: "hermit", needs: "hut", lines: ["EH? OH. YOU ARE ONE OF THE LEY-WALKERS. WE USED TO GET A LOT OF YOU.", "THE STONES EAST OF HERE WERE RAISED TO HOLD SOMETHING DOWN, NOT TO MARK A GRAVE. MIND THAT.", "THE BLACK TOWER IS NORTH OF ME. ON A STILL NIGHT THERE IS A VOICE OVER THE TOP OF IT, ASKING FOR SOMETHING BACK."], ask: ["THE DEAD EAST OF ME HAVE STOPPED LYING DOWN. THEIR SHIELDS TURN LIGHTNING. CHARGE UP AND BREAK THROUGH, IF YOU KNOW HOW, OR WAIT UNTIL A SWORD GOES UP. LET THEM REST."] },
  // Before the town's gate, which they have shut (reeve.js, rook.js), and in the square, where they are in the game, once it is open. Without a town they are further back along the road.
  { id: "reeve", x: 440, y: 214, figure: "reeve", needs: "reeve", lines: ["THE TOWN IS SHUT UNTIL THE RAVENS ARE SEEN TO. IT IS THE ONLY ONE WE HAVE.", "MIND THE HENS. THERE ARE FOUR LEFT, AND THIS ONE IS NOT SPEAKING TO ME."], after: ["THE TOWN IS OPEN AGAIN, EAST ALONG THE ROAD. THE KEY WAS UNDER THE HEN.", "SEVEN EGGS SINCE YOU CAME BY. SEVEN. THIS ONE HAS BEGUN TO SPEAK TO ME AGAIN."], ask: ["THE RAVENS IN THE DEAD PINES HAVE HAD THE HENS, AND NOW THEY ARE LOOKING AT THE CHILDREN.", "THERE IS AN OLD ONE AMONG THEM AS BIG AS A DOG, AND THE REST DO AS IT DOES. IT HAS SEEN OFF EVERYBODY I SENT.", "IT IS NORTH OF HERE, OFF THE ROAD. SEE TO THEM AND THE TOWN WILL SEE TO YOU."], waiting: "THE DEAD PINES, NORTH OF HERE. WHEN THE OLD ONE COMES DOWN, SLIDE OUT OF ITS WAY. SOME OF THE WASHING IN THE TREES IS MINE.", thanks: "NOT A FEATHER OVER THE ROAD THIS MORNING. THE TOWN PAYS WHAT IT OWES. HERE.",
    then: { needs: "town", x: 826, y: 124, face: -1.5, moves: { once: "rookery", x: 1066, y: 134, face: -1.6 }, after: ["THE TOWN IS OPEN AGAIN, AND IT IS STILL THE ONLY ONE WE HAVE. THE KEY WAS UNDER THE HEN.", "SEVEN EGGS SINCE YOU CAME BY. SEVEN. THIS ONE HAS BEGUN TO SPEAK TO ME AGAIN."], ask: ["THE RAVENS IN THE DEAD PINES HAVE HAD THE HENS, AND NOW THEY ARE LOOKING AT THE CHILDREN.", "THERE IS AN OLD ONE AMONG THEM AS BIG AS A DOG, AND THE REST DO AS IT DOES. IT HAS SEEN OFF EVERYBODY I SENT.", "IT IS NORTH OF HERE AND A LITTLE WEST, OFF THE ROAD. SEE TO THEM AND THE TOWN WILL SEE TO YOU."], waiting: "THE DEAD PINES, NORTH OF HERE AND A LITTLE WEST. WHEN THE OLD ONE COMES DOWN, SLIDE OUT OF ITS WAY. SOME OF THE WASHING IN THE TREES IS MINE." } },
  // By their own door in the town, a little way from where they are in the game (baker.js, keep.js). Without a town they were out with the bread when the road was shut, and so still are.
  { id: "baker", x: 352, y: 176, figure: "baker", needs: "baker", lines: ["BREAD? NO, I DO NOT SUPPOSE YOU DO. IT IS NICE TO BE ASKED, THOUGH.", "I WAS OUT WITH THE TRAY WHEN THE REEVE SHUT THE ROAD. SO HERE WE ARE, THE TRAY AND I."], after: ["I HAVE PUT IT WITH HIS THINGS. IT IS A VERY PLAIN RING. HE WAS A PLAIN BOY.", "TAKE A LOAF WITH YOU. I STILL MAKE ONE TOO MANY."],
    then: { needs: "town", x: 1120, y: 88, face: -0.6, lines: ["BREAD? NO, I DO NOT SUPPOSE YOU DO. IT IS NICE TO BE ASKED, THOUGH.", "NOBODY COULD GET IN TO BUY IT WHILE THE GATE WAS SHUT, AND I WENT ON BAKING. IT IS NOT A THING YOU CAN JUST STOP."] } },
  // By a fire in the mire, where they are in the game (reedcutter.js, mire.js).
  { id: "reedcutter", x: -2000, y: 1170, face: 1.7, figure: "reedcutter", needs: "mire", lines: ["MIND YOUR FEET. NOT THAT YOU HAVE ANY. THE WATER WILL BEAR YOU, I EXPECT.", "THE OLD RING IS WEST OF HERE, STANDING IN THE LAKE. SOMETHING WITH TOO MANY LEGS SITS IN THE MIDDLE OF IT."], after: ["IT RANG ALL NIGHT. NOTHING CAME. I HAVE NOT SLEPT SO BADLY OR SO WELL IN A YEAR.", "THE EEL IS READY, IF YOU ARE. IT IS ALWAYS EEL."] },
  // West of the road, where it is in the game, lying down (wyrm.js). It does not turn round: only its neck does. In the game it goes on to speak of the three dark stones, which are not here yet.
  { id: "wyrm", x: -520, y: 420, face: 1.25, girth: 100, figure: "wyrm", needs: "wyrm", only: ["gaoler"], lines: ["HELLO, LITTLE LIGHT. YOU ARE THE FIRST THING TO WALK UP TO ME IN THREE HUNDRED YEARS.", "MOST RUN. IT IS A WASTE - I HAVE NOT EATEN ANYONE SINCE THE OLD KING, AND HE DISAGREED WITH ME."], after: ["I SLEPT LAST NIGHT WITH MY NECK STRAIGHT. YOU WOULD NOT KNOW WHAT THAT IS. YOU HAVE HARDLY ANY NECK.", "COME AND SIT OUT OF THE WIND, LITTLE LIGHT. I AM WARM ON THIS SIDE."],
    then: { needs: "black", only: ["gaoler", "egg"], between: ["I SLEPT LAST NIGHT WITH MY NECK STRAIGHT. YOU WOULD NOT KNOW WHAT THAT IS. YOU HAVE HARDLY ANY NECK.", "COME AND SIT OUT OF THE WIND, LITTLE LIGHT. I AM WARM ON THIS SIDE."], after: ["IT KNOCKS, AND I KNOCK BACK. WE HAVE THREE HUNDRED YEARS TO CATCH UP ON.", "COME AND SIT OUT OF THE WIND, LITTLE LIGHT. THERE ARE TWO OF US TO KEEP WARM BY NOW."] } },
  // Just over the bridge of fire, holding it (soldier.js, waste.js). In the game he sends you north and east; they are south and east of him.
  { id: "soldier", x: 2400, y: 1295, face: -1.45, figure: "soldier", needs: "waste", only: ["raiders"], lines: ["HALT. NO, GO ON. IT HAS BEEN A LONG TIME SINCE THERE WAS ANYTHING TO GUARD.", "OUR KING IS IN THE FORT YET, EAST OF HERE. HE BURNT WITH IT AND HE DID NOT STOP. HE CARRIES A SHIELD."], after: ["THE ROAD IS QUIET. I HAD FORGOTTEN WHAT THAT SOUNDS LIKE. IT SOUNDS LIKE THE FIRE.", "ARE THE BOOTS GOOD? THEY WERE GOOD BOOTS. I ONLY EVER STOOD IN THEM."], ask: ["I DIED HOLDING THIS ROAD AND I AM HOLDING IT STILL. THERE ARE RAIDERS TO THE SOUTH AND EAST. I CANNOT LEAVE MY POST. YOU CAN."] },
  // Before their own cottage by the road (homes.js), south of the village, which can wait (villager.js, fort.js). In the game they are met with in the middle of it.
  { id: "village-wanderer", x: 726, y: 1722, face: -2.4, figure: "villager", needs: "fort", only: ["lantern"], lines: ["I ONLY COME OUT AS FAR AS THE ROAD. MY SISTER GOES FURTHER. YOU CAN SEE HOW THAT TURNS OUT.", "THE RED WYRM WILL TALK YOUR EAR OFF, BUT IT HAS NEVER HARMED THIS VILLAGE. THE MOOR-THINGS ARE WORSE."], after: ["I HUNG IT WHERE SHE WILL WALK INTO IT. SHE SAYS SHE WAS NEVER WORRIED.", "WAS THERE SOMEBODY THERE? SHE SAID THERE WAS SOMEBODY THERE. THEN SHE WENT AND PUT THE KETTLE ON."], ask: ["MY SISTER WENT EAST TO THE BURNT FORT AND CAME HOME WITHOUT HER LANTERN. IT WAS OUR MOTHER'S. WOULD YOU LOOK?"], waiting: "THE FORT IS FAR TO THE EAST, PAST THE BRIDGE OF FIRE AND THE MAN WHO GUARDS IT. FOLLOW THE STONES WITH THE LIGHT IN THEM." },
  // On the brow of the fells, over the pass (lookout.js, fells.js).
  { id: "lookout", x: -26, y: 3340, face: 0.75, figure: "lookout", needs: "fells", only: ["horn"], after: ["I BLOW IT AT NOON, SO THEY KNOW AT THE INN THAT I AM STILL HERE. NOBODY HAS EVER BLOWN ONE BACK.", "THE TOP OF THE TOWER IS EMPTY. I LOOKED FOR AN HOUR TO BE SURE OF IT. I MAY GO HOME IN THE SPRING."] },
  // Outside the witch's own door, up out of the mire (witch.js, hovel.js). In the game you go in; and there is more asked for there than thread, which waits for the places it is in.
  { id: "witch", x: -2244, y: 1597, face: 2.5, figure: "witch", needs: "hovel", indoors: { height: 30, reach: 58, label: "SPEAK TO THE WITCH", interaction: { kind: "talk", name: "THE WITCH" } }, only: ["thread"], lines: ["YOU AGAIN. THERE IS SOUP, IF YOU DO NOT ASK WHAT IS IN IT. MIND THE CAT.", "NOBODY COMES UP HERE BY ACCIDENT. WHAT ARE YOU AFTER? NO. DO NOT TELL ME. IT WILL SPOIL IT."], after: ["IT IS COMING ON. YOU WILL KNOW WHAT IT IS WHEN IT IS FINISHED. SO WILL EVERYBODY.", "HE WILL SIT THERE JUST THE SAME, YOU KNOW, THREAD OR NO THREAD. IT WAS NEVER THE THREAD HE WANTED."],
    then: { needs: "den", only: ["thread", "trolls"], after: ["IT IS COMING ON. YOU WILL KNOW WHAT IT IS WHEN IT IS FINISHED. SO WILL EVERYBODY.", "I HAVE GOT ANOTHER CAT. DO NOT LOOK AT IT LIKE THAT. IT IS NEW."],
      then: { needs: "chasm", only: ["thread", "trolls", "star"], after: ["WALK. THEY ARE SHOES. IF I HAD WANTED YOU TO RUN EVERYWHERE I WOULD HAVE MADE YOU A HORSE.", "THE CAT CHASES THEM, WHEN YOU GO BY. TAKE IT AS A COMPLIMENT."] } } },
  // Where they are in the game, by the one fire for a long way in any direction (nomad.js, oasis.js).
  { id: "sky-lord", realm: "heavens", x: 30400, y: 850, face: Math.PI, girth: 40, tall: 114, figure: "lugh", needs: "sky", only: ["coal"], early: (g) => (g.errands.heard("coal") || g.errands.asks("sky-lord") ? null : ["YOU WALKED UP. NOBODY WALKS UP.", g.errands.done("egg") ? "I HAVE SOMETHING TO ASK, AND IT IS A LONG WAY DOWN. COME BACK WHEN THERE IS A LITTLE MORE OF YOU." : "I HAVE SOMETHING TO ASK, BUT THE OLD ONE BY THE ROAD ASKED FIRST. TAKE IT ITS EGG. THEN COME UP AGAIN."]), after: ["THE DAYS ARE LONGER ALREADY. THEY WILL SEE IT AT THE INN FIRST, WHEN NOBODY LIGHTS A LAMP TILL AFTER SUPPER.", "SIT, IF YOU CAN FIND ANYTHING TO SIT ON. THERE IS NO HURRY NOW. THAT IS WHAT YOU BROUGHT UP."] },
  { id: "hero-one", realm: "heavens", x: 30338, y: 330, face: 2.6, figure: "spearman", needs: "sky" }, { id: "hero-two", realm: "heavens", x: 30462, y: 420, face: -2.4, figure: "hunter", needs: "sky" }, { id: "hero-three", realm: "heavens", x: 30652, y: 372, face: -1.57, figure: "first", needs: "sky" },
  { id: "ferryman", realm: "under", x: 28318, y: 356, face: 2.6, figure: "ferryman", needs: "deepest" },
  { id: "keep-shade", realm: "keep", x: 20730, y: 104, moved: [20730, 104], face: 2.1, figure: "shade", needs: "shades" }, { id: "mason", realm: "gulch", x: 34267, y: 500, face: 1.9, figure: "mason", needs: "shades" },
  // Outside the town's west gate, one to let people in and one who is not let in; and inside it, behind the stall with the jars, and by the hall (town.js, shop.js).
  { id: "watch", x: 862, y: 98, face: -1.75, figure: "watch", needs: "town", lines: ["HALT. OH. IT IS ONLY YOU. GO IN, GO IN.", "THIS GATE IS SHUT TO GOBLINS, TINKERS AND THE DRAGON. THE DRAGON ASKED VERY NICELY.", "SEE THAT, OUT WEST OVER THE TREES? THE BLACK TOWER. IF YOU MUST GO, GO BY DAY. IT DOES NOT HELP, BUT YOU WILL SEE IT COMING."], early: (g) => (g.errands.done("rookery") ? null : ["HALT. THE TOWN IS SHUT. RAVENS.", "THAT IS THE REEVE THERE, WITH THE KEY, OR WITHOUT IT. I ONLY STAND HERE.", "THE TINKER IS NOT SHUT. THE TINKER IS NEVER SHUT."]) },
  { id: "tinker", x: 846, y: 172, face: -1.9, figure: "tinker", needs: "shop" },
  { id: "smith", x: 1236, y: 73, face: 0, figure: "smith", needs: "town" },
  { id: "child", x: 1262, y: 122, face: -1.7, girth: 14, tall: 22, figure: "child", needs: "town" },
  // Not anybody in the game, whose first house in the town is a chandler's.
  { id: "chandler", x: 1000, y: 146, face: -2.6, figure: "chandler", needs: "town", indoors: { height: 25.5, reach: 44, label: "SPEAK TO THE CHANDLER", interaction: { kind: "talk", name: "THE CHANDLER", lines: ["CANDLES, IF YOU WANT THEM. THEY GO OUT, THE SAME AS EVERYBODY'S.", "THERE IS A LIGHT ON TOP OF THE BLACK TOWER THAT NEVER DOES. IT IS NOT ONE OF MINE.", "THE CHILD IN THE SQUARE WAVES AT IT. LAST NIGHT IT BLINKED."] } } },
  { id: "keep-seer", realm: "keep", x: 20766, y: 416, face: 1.08, figure: "seer", needs: "shades", lines: ["I CAME IN TO READ THE WATER, AND I HAVE NOT LOOKED UP SINCE. THAT WAS SOME TIME AGO.", "IT SHOWS ME A BLACK TOWER, AND A STAIR MADE OF LIGHT ON TOP OF IT. IT SHOWS ME A FIRE UNDER THE GROUND.", "ASK THE WYRM. IT IS OLD ENOUGH TO REMEMBER BOTH."] },
  { id: "nomad", x: 276, y: -1320, face: 0.5, figure: "nomad", needs: "nomad", only: ["devils"], after: ["THE BONES ARE OURS AGAIN. THE FLAGS ARE BACK UP. COME AND SEE THEM, WHEN THE SKY IS QUIET.", "SIT. THE KETTLE IS ON. IT IS THE ONLY THING YOU WILL HEAR WHISTLING OUT HERE NOW."],
    then: { needs: "temple", only: ["devils", "mask"], after: ["THE FACE IS UP ON ITS POLE, LOOKING AT THE SKY. THE SKY HAS NOT MADE UP ITS MIND YET.", "SIT. THE KETTLE IS ON. WHEN IT WHISTLES, LOOK UP FIRST AND DRINK AFTER."],
      then: { needs: "mouth", only: ["devils", "mask", "mouth"], after: ["THE BIG ONE IS GONE, AND THE SAND IS ONLY SAND AGAIN. IT WILL TAKE THE SKY A LITTLE LONGER TO HEAR OF IT.", "THE SHADE SUITS YOU. SIT IN IT A WHILE. NOBODY HERE WILL HURRY YOU."] } } },
];

// ----------------------------------------------------------------- the figures
/**
 * What somebody looks like. Each is given the engine once and gives back
 *   things  whatever is to be drawn the ordinary way, for the scene to keep, and
 *   draw(p) called for every frame, with p = { at, yaw, height, t, talking, away, to, ground };
 *           gives back skins for the engine (or nothing), as goblin.js makes them.
 * `yaw` is the way the person faces, as his is. Put a real figure in with
 * WL.people.figures.warden = (E) => ({ things, draw }).
 */
const standIn = ({ cloth, trim, hood, bow }) => (E) => {
  const m = new G.Mesh(), ball = (c, r, o) => m.grid(12, 20, (u, v) => { const e = (u - 0.5) * Math.PI, a = v * TAU; return [c[0] + Math.cos(e) * Math.cos(a) * r[0], c[1] + Math.sin(e) * r[1], c[2] + Math.cos(e) * Math.sin(a) * r[2]]; }, { wrap: true, pole: (u) => [0, u < 0.5 ? -1 : 1, 0], ...o });
  const R = [[0, 0.215], [0.06, 0.2], [0.3, 0.155], [0.52, 0.125], [0.7, 0.135], [0.79, 0.115], [0.84, 0.05]], wide = (y) => { const i = Math.max(1, R.findIndex(([h]) => h >= y)), [a, b] = [R[i - 1], R[i]]; return mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]))); }, skin = { col: [0.55, 0.36, 0.25, 1], mat: [MAT.plain, 0.6, 0, 0] };
  m.grid(36, 56, (u, v) => { const y = u * 0.84, a = v * TAU, q = wide(y) * (1 + 0.07 * (1 - u) * Math.sin(a * 9) + 0.03 * (1 - u) * Math.sin(a * 5 + 1)); return [Math.cos(a) * q, y + (u ? 0 : 0.012 * Math.sin(a * 3)), Math.sin(a) * q * 0.8]; }, { wrap: true, uv: (u, v) => [v * 6, u * 5], col: (u) => [...(u < 0.04 ? trim : cloth), mix(0.55, 1, clamp(u * 3))], mat: [MAT.cloth, 0.88, 0, 0] });
  m.grid(2, 40, (u, v) => { const a = v * TAU, y = 0.5 + u * 0.03, q = wide(y) + 0.008; return [Math.cos(a) * q, y, Math.sin(a) * q * 0.82]; }, { wrap: true, col: [0.16, 0.075, 0.03, 1], mat: [MAT.leather, 0.5, 0, 0] });
  ball([0, 0.905, 0], [0.066, 0.085, 0.074], skin); ball([0, 0.892, -0.074], [0.012, 0.02, 0.018], skin);
  for (const s of [-1, 1]) { ball([s * 0.026, 0.915, -0.068], [0.008, 0.008, 0.006], { col: [0.02, 0.02, 0.03, 1], mat: [MAT.plain, 0.2, 0, 0] });
    m.tube([[s * 0.1, 0.775, 0], [s * 0.165, 0.67, 0.005], [s * 0.15, 0.56, -0.05], [s * 0.05, 0.545, -0.145]], (u) => mix(0.045, 0.034, u) + 0.012 * clamp((u - 0.7) * 3), { sides: 12, seg: 14, uv: (u, v) => [v * 2, u * 3], col: [...cloth, 1], mat: [MAT.cloth, 0.88, 0, 0] }); ball([s * 0.035, 0.543, -0.155], [0.022, 0.018, 0.022], skin); }
  // A hood, open in front; or else short hair.
  const open = hood ? 0.85 : 1.25, k = hood ? 1 : 0.84; m.grid(16, 28, (u, v) => { const e = mix(hood ? -0.75 : -0.35, Math.PI / 2 - 0.001, u), a = Math.PI / 2 + (v - 0.5) * 2 * (Math.PI - open * (1 - Math.pow(u, 3))), q = Math.cos(e); return [Math.cos(a) * q * 0.092 * k, 0.912 + Math.sin(e) * (hood ? 0.112 : 0.094) + (hood ? 0.02 * u : 0), 0.012 + Math.sin(a) * q * 0.1 * k]; }, { uv: (u, v) => [v * 3, u * 2], pole: () => [0, 1, 0], col: [...(hood ? cloth : [0.09, 0.05, 0.03]), 1], mat: [hood ? MAT.cloth : MAT.hair, 0.88, 0, 0] });
  if (bow) m.tube(Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 2.1; return [0.05 + Math.sin(a) * 0.3, 0.6 + Math.sin(a) * 0.42, 0.1 + Math.cos(a) * 0.09]; }), (u) => 0.012 * (1 - Math.abs(u - 0.5)), { sides: 8, seg: 30, col: [0.22, 0.11, 0.05, 1], mat: [MAT.wood, 0.6, 0, 0] });
  const it = { gpu: E.upload(m), sway: 0.15, maxCascade: 1 };
  return { things: [it], draw(p) { it.hidden = p.away > 1100; it.model = WL.M4.trs([p.at[0], p.at[1] - 0.2 + Math.sin(p.t * 1.7) * 0.05, p.at[2]], -p.yaw + Math.sin(p.t * 0.6) * 0.04, p.height * (p.talking ? 1 + 0.004 * Math.sin(p.t * 7) : 1)); } };
};
const figures = { warden: standIn({ cloth: [0.035, 0.15, 0.06], trim: [0.5, 0.33, 0.09], hood: true, bow: true }), innkeeper: standIn({ cloth: [0.27, 0.12, 0.05], trim: [0.5, 0.42, 0.28] }) };
/** What hangs over whoever has something to ask him, or to pay him. */
const MARK = () => { const m = new G.Mesh(), o = { col: [1, 0.6, 0.14, 1], mat: [MAT.glow, 1, 0.11, 0] }; m.tube([[0, 0.42, 0], [0, 0.8, 0], [0, 1.25, 0], [0, 1.32, 0]], (u) => mix(0.085, 0.2, Math.min(1, u * 1.15)) * (u > 0.97 ? 0.4 : 1), { sides: 14, seg: 24, ...o }); m.grid(10, 16, (u, v) => { const e = (u - 0.5) * Math.PI, a = v * TAU; return [Math.cos(e) * Math.cos(a) * 0.15, 0.15 + Math.sin(e) * 0.15, Math.cos(e) * Math.sin(a) * 0.15]; }, { wrap: true, pole: (u) => [0, u < 0.5 ? -1 : 1, 0], ...o }); return m; };

// -------------------------------------------------------------------- the words
/** The game's capitals as they would be written. */
const NAMES = /\b(greenwood|ley-walkers?|bell(?=\. Best ale))\b/g;
const letters = (t) => t.toLowerCase().trim().split(/ {2,}/).map((q) => q[0].toUpperCase() + q.slice(1)).join(". ").replace(/([.?!]["']? )([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ - /g, " \u2013 ").replace(/\bi\b/g, "I").replace(/\b(press) ([a-z])\b/gi, (_, w, k) => w + " " + k.toUpperCase()).replace(NAMES, (w) => w[0].toUpperCase() + w.slice(1));
/** What fight.js keeps to itself, for want of anybody to have said it. */
const OURS = /GOLD MARK|A MISSION HERE (AT LEVEL|ONCE YOU)|IS A LEVEL \d+ MISSION/;

// ------------------------------------------------------------ them, and the game
const own = WL.goer;
WL.goer = (D, solids, more) => {
  const here = (more?.people ?? true) ? PEOPLE.filter((p) => !p.needs || WL[p.needs]).map((p) => { while (p.then && WL[p.then.needs]) p = { ...p, then: null, ...p.then }; return p; }) : [], room = here.map((p) => [p.x, p.y, p.girth ?? STAND_OFF, 1e9]), him = own(D, [...solids, ...room], more), g = him.g, all = window.RPG("denizens").makeDenizens(), { ERRANDS } = window.RPG("errands");
  him.people = here.map((p) => {
    const own = p.realm && window.RPG("realms").realm(p.realm).actors.find((q) => q.id === p.id); if (own) { if (p.moved) [own.x, own.y] = p.moved; if (p.lines) own.interaction = { ...own.interaction, lines: p.lines }; return { ...p, d: own, x: own.x, y: own.y, e: ERRANDS.find((q) => q.giver === p.id), yaw: p.face }; }
    const d = all.find((q) => q.id === p.id) ?? (p.indoors && { ...all[0], id: p.id, rate: 0, phase: 0, ...p.indoors }); if (!d) throw new Error("nobody called " + p.id); Object.assign(d, { x: p.x, y: p.y, originX: p.x, originY: p.y, roamX: 0, roamY: 0 }); if (p.lines) d.interaction = { ...d.interaction, lines: p.lines };
    const e = ERRANDS.find((q) => q.giver === p.id); if (e) for (const k of ["ask", "waiting", "thanks"]) if (p[k]) e[k] = p[k]; g.denizens.push(d); return { ...p, d, e, yaw: p.face ?? Math.atan2(-p.x, -200) };
  });
  /** Somebody goes to where they are to be from now on. The game finds them by `d`, he walks round `room`, and the rest is for the picture. */
  him.shift = (p) => { const { x, y, face } = p.moves, r = room[him.people.indexOf(p)]; Object.assign(p.d, { x, y, originX: x, originY: y }); Object.assign(p, { x, y, yaw: face, home: face, moves: null }); r[0] = x; r[1] = y; };
  for (const p of him.people) if (p.moves && g.errands.done(p.moves.once)) him.shift(p);
  // What somebody would ask after that, of places that are not here yet, is not asked.
  const errands = g.errands, next = errands.after.bind(errands); errands.after = (who) => { const p = here.find((q) => q.id === who); return p?.only ? p.only.filter((id) => !errands.done(id)).map((id) => ERRANDS.find((e) => e.id === id))[0] : next(who); };
  // There is more in the game that the key would do something to, and none of it can be seen from here.
  him.by = () => { if (g.talk || g.leap || g.down > 0) return null; const a = g.nearby(); return a ? him.people.find((p) => p.id === a.id) ?? null : null; };
  him.press = false; const update = g.update.bind(g);
  g.update = (dt, input) => { if (him.press) { him.press = false; const w = g.talk ? null : him.by(); if (g.talk || w) input.interact = true; if (w?.after && w.e && !w.done && (w.only ?? [w.e.id]).every((id) => g.errands.done(id))) { w.done = true; w.d.interaction = { ...w.d.interaction, lines: w.after }; } else if (w?.between && !w.done && !w.mid && w.only.some((id) => g.errands.done(id))) { w.mid = true; w.d.interaction = { ...w.d.interaction, lines: w.between }; } else if (w?.early && !w.done) { w.first ??= w.d.interaction.lines; w.d.interaction = { ...w.d.interaction, lines: w.early(g) ?? w.first }; } } const was = g.talk, p = was ? null : him.by(); update(dt, input); if (g.talk && !was) { g.word = null; him.with = p; }
    // He turns to whoever it is, and goes nowhere.
    if (g.talk && him.with) { const c = g.cam, off = Math.atan2((him.with.d?.x ?? him.with.x) - c.x, (him.with.d?.y ?? him.with.y) - c.y) - c.yaw; c.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-7 * dt)); } };   // whatever was being said before they spoke is stale by the time they have done
  // Nothing is said while somebody is talking, or it would be over before they were.
  const word = him.word; him.note = null;
  him.word = () => {
    if (him.note) { if (g.t < him.note[1]) return him.note[0]; him.note = null; } if (g.talk) return null;
    const p = him.by(), kept = g.word && g.t < g.word.until && g.word.text.startsWith("NOT WHILE"); if (p && (g.errands.asks(p.id) || g.errands.owes(p.id) || ("gone" in p && !kept))) return "E   " + letters(p.d.label);
    const said = word(), now = g.down <= 0 && g.word && g.t < g.word.until ? g.word.text : null; if (now) return said ?? (OURS.test(now) ? letters(now) : null);
    return p ? "E   " + letters(p.d.label) : said;
  };
  return him;
};

// ----------------------------------------------------------------- and the scene
const scene = WL.scenes.glide;
WL.scenes.glide = (E, more) => {
  const s = scene(E, more), him = s.him, g = him.g, { goalsFrom } = window.RPG("goals"), { levelOfErrand } = window.RPG("levels"), ground = (x, y) => WL.heightAt(E.inFine?.(s, x, y) === false ? s.far : s.fine, x, -y);
  const mark = { gpu: E.upload(MARK(), true), sway: 0, noShadow: true, glow: 1 }; s.things.push(mark);
  for (const p of him.people) { p.body = (figures[p.figure] ?? figures.innkeeper)(E); s.things.push(...(p.body.things ?? [])); p.at = [p.x, p.up ?? ground(p.x, p.y), -p.y]; }
  // What there is to be done for any of them, by the game's own reckoning, and what the game has him doing.
  let asked = [], due = -1, level = g.mage.level; const giver = new Set(him.people.map((p) => p.id)); s.peopled = true;
  /** The game puts whoever is nearest first. Here, of those with something new to ask, it is whoever asks for the easiest thing, so that they come in their order. */
  const FIRST = ["rookery", "road"];   // of those who ask at the same level, the last of these is first: the innkeeper, then the reeve, and then the rest as they stand
  const inTurn = (all) => { const by = all.filter((q) => q.kind === "new").sort((a, b) => levelOfErrand(a.errand) - levelOfErrand(b.errand) || FIRST.indexOf(b.errand.id) - FIRST.indexOf(a.errand.id)); return all.map((q) => (q.kind === "new" ? by.shift() : q)); };
  /**
   * And no more of them at once than anybody wants to be told of: what he has taken on, and with that one thing in all until
   * he has helped somebody, two until he has helped three, and never more than three. Whoever is left out is there to be
   * spoken to all the same, by anybody who comes across them. The one he is making for stays, however the rest are reckoned.
   */
  const most = () => { const paid = g.errands.paid(); return paid < 1 ? 1 : paid < 3 ? 2 : 3; };
  const few = (all) => { const paid = g.errands.paid(), fresh = all.filter((q) => q.kind === "new"), room = Math.max(0, most() - (all.length - fresh.length)), on = fresh.find((q) => q.id === g.goal), in3 = new Set((on && paid ? [on, ...fresh.filter((q) => q !== on)] : fresh).slice(0, room)); return all.filter((q) => q.kind !== "new" || in3.has(q)); };
  /** With nobody asking for anything, as many of the nearest places that he has not been to and is up to; or if there are none, the nearest. */
  const { levelAt, upTo } = window.RPG("levels"), places = (all) => { const far = (q) => Math.hypot(q.at.x - him.x, q.at.y - him.y), left = all.filter((q) => !q.been && !him.barred?.(q.at.x, q.at.y)).sort((a, b) => far(a) - far(b)), fit = left.filter((q) => upTo(levelAt(q.at.x, q.at.y), g.mage.level)); return (fit.length ? fit : left.length ? left.slice(0, 1) : all.slice(0, 1)).slice(0, most()); };
  const look = (t, now) => { if (!now && t >= due - 0.25 && t < due) return; due = t + 0.25; asked = goalsFrom(g.progress(), ...(him.x > 3.3e4 ? [-1260, 2676] : WL.gulch?.here(him.x) && !(him.x >= 2.8e4 && him.x < 2.95e4) ? [-1225, 1921] : him.x > 1e4 ? [0, 2254] : [him.x, him.y])).filter((q) => q.errand && giver.has(q.errand.giver) && !him.barred?.(q.x, q.y)); asked = few(inTurn(asked)); s.among = asked.length ? null : places; if (asked.length && !asked.some((q) => q.id === g.goal)) g.goal = asked[0].id; };
  /** Whether he could see somebody who was stood there: they are before him, not too far off, and there is no wall between. */
  const seen = ({ x, y }) => { const { eye, at } = s.cam, dx = x - eye[0], dy = y + eye[2], d = Math.hypot(dx, dy), fx = at[0] - eye[0], fy = eye[2] - at[2]; if (d < 90 || eye[0] > 1e4) return d < 90; if (d > 900 || (dx * fx + dy * fy) / (d * Math.hypot(fx, fy)) < 0.45) return false; for (let u = 8 / d; u < 1 - 12 / d; u += 6 / d) if (him.walled(eye[0] + dx * u, -eye[2] + dy * u)) return false; return true; };
  const go = s.go; let before = -1, aside = 0, face = null, close = 0, line = null, since = 0, veiled = false; const BIG = 0.69 * 25;   // the innkeeper's head, which the rest are brought as near as
  s.go = (dt, t) => {
    // G goes round what there is to do, and says so if that is all there is.
    if (s.held.other && asked.length) { s.held.other = false; if (asked.length > 1) g.goal = asked[(asked.findIndex((q) => q.id === g.goal) + 1) % asked.length].id; else him.note = ["That is all there is to do just now", g.t + 2.2]; }
    go(dt, t); const talk = g.talk, x = s.where.x, y = s.where.y; look(t, !!talk !== !!before || level !== g.mage.level); before = talk; level = g.mage.level;
    // The eye goes a little further round, or he would hide whoever he is talking to.
    aside += ((talk ? 1 : 0) - aside) * (1 - Math.exp(-4 * dt)); if (aside > 0.002) { const c = Math.cos(s.where.yaw), n = Math.sin(s.where.yaw), k = aside * aside * (3 - 2 * aside), { eye, at } = s.cam, e = [eye[0] + c * 15 * k + n * 9 * k, eye[1] - 1.5 * k, eye[2] + n * 15 * k - c * 9 * k]; e[1] = Math.max(e[1], ground(e[0], -e[2]) + 9); s.cam = { ...s.cam, eye: e, at: [at[0] + c * 9 * k, at[1] - 2 * k, at[2] + n * 9 * k] }; }
    // And if it is somebody with a real face (visage.js), right up to that, to one side of him, so that both can be seen to look at one another.
    const now = talk ? talk.pages[talk.page]?.join(" ") ?? "" : null, him2 = talk && him.with?.body?.eyes ? him.with : null; if (now !== line) { line = now; since = t; } if (him2) face = him2;
    if (face && Math.hypot(face.x - x, face.y - y) > 200) face = null;   // he is somewhere else altogether
    close = dt > 0 ? close + ((him2 ? 1 : 0) - close) * (1 - Math.exp(-3.2 * dt)) : him2 ? 1 : 0; if (face && close > 0.004) {
      const k = close * close * (3 - 2 * close), h = face.body.eyes(), d = [x - h[0], -y - h[2]], l = Math.hypot(...d) || 1, a = 0.2, big = face.body.big * face.d.height, out = [(d[0] * Math.cos(a) - d[1] * Math.sin(a)) / l, (d[1] * Math.cos(a) + d[0] * Math.sin(a)) / l], R = 17 * big / BIG, e = [h[0] + out[0] * R, h[1] + 0.3, h[2] + out[1] * R], to = [h[0], h[1] - 1.35 * big / BIG + face.body.over, h[2]], c = s.cam, mix3 = (p, q) => p.map((v, i) => v + (q[i] - v) * k); e[1] = Math.max(e[1], ground(e[0], -e[2]) + 4);
      const far = Math.hypot(...c.at.map((v, i) => v - c.eye[i])) || 1, ahead = c.eye.map((v, i) => v + (c.at[i] - v) / far * Math.hypot(...h.map((q, j) => q - c.eye[j]))); s.cam = { ...c, eye: mix3(c.eye, e), at: mix3(ahead, to), fov: c.fov + (31 - c.fov) * k, focus: c.focus + (R - c.focus) * k }; // A little light on him, as there would be if it mattered who he was.
      s.lights.splice(2, 0, { at: [h[0] + out[0] * 9 - out[1] * 7, h[1] + 5, h[2] + out[1] * 9 + out[0] * 7], r: 30, col: [1, 0.74, 0.5], k: 9 * k, fog: 0 });
      if (s.see) s.see = k > 0.85 ? null : [...s.see.slice(0, 3), s.see[3] * (1 - k)];
    } else if (!him2) face = null;
    // Stood right up against somebody he would be all there was to see, so then he is left out of it.
    const veil = !!face && close > 0.4 && Math.hypot(face.x - x, face.y - y) < 25; if (veil || veiled) for (const q of s.things) if (q.his) { if (veil && !q.hidden) q.hidden = q.veiled = true; else if (!veil && q.veiled) q.hidden = q.veiled = false; } veiled = veil;
    const near = him.by(), over = []; for (const p of him.people) if (p.moves && !talk && g.errands.done(p.moves.once) && !seen(p) && !seen(p.moves)) { him.shift(p); p.at = [p.x, ground(p.x, p.y), -p.y]; }
    for (const p of him.people) {
      const away = Math.hypot(p.x - x, p.y - y), to = Math.atan2(x - p.x, y - p.y), want = away < 110 && !p.girth ? to : p.home ?? (p.home = p.yaw), talking = !!talk && away < 60 + (p.girth ?? 0); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * (1 - Math.exp(-4 * dt));
      const skins = p.body.draw({ at: p.at, yaw: p.yaw, height: p.d.height, t, talking, said: talking && p === him.with ? { text: line, for: t - since } : null, away, to: away < 160 ? to : p.yaw, ground: (X, Z) => ground(X, -Z), him: [x, -y], g }); if (skins) s.skins.push(...skins); if (skins?.lights) s.lights.splice(2, 0, ...skins.lights);
      p.wants = !!(g.errands.asks(p.id) || g.errands.owes(p.id)) && !him.barred?.(p.x, p.y); if (p.wants && !talking && away < 1100) over.push([p.at[0], p.at[1] + (p.tall ?? p.d.height) + 3.2 + Math.sin(t * 2) * 0.5, p.at[2], 3.6 * (1 + clamp((away - 120) / 400) * 0.9), -s.where.yaw + Math.sin(t * 0.9) * 0.5, 1, 0.4, 1]);
    }
    E.place(mark.gpu, over);
    const h = s.hud, p0 = asked.find((o) => o.id === g.goal), q = p0 && x > 1e4 && WL.keep?.leads ? WL.keep.leads(g, p0) : p0 && WL.hovel ? WL.hovel.leads(x, y, p0) : p0; h.asked = q ?? null;
    if (q) { h.goal = { text: letters(q.text), far: String(Math.round((Math.hypot(q.x - x, q.y - y) + (q.more ?? 0)) / 10) * 10), bearing: Math.atan2(q.x - x, q.y - y) }; h.dial.dots = h.dial.dots.map((d) => d.col === GOLD ? { ...d, col: "#cfe8ff", fill: "none", r: 4 } : d); h.dial.dots.push({ x: q.x, y: q.y, col: GOLD, fill: GOLD, r: 5 }); }
    for (const p of him.people) if (!q || q.x !== p.x || q.y !== p.y) h.dial.dots.push({ x: p.x, y: p.y, col: p.wants ? GOLD : "#9fe8a8", fill: p.wants ? "none" : "#9fe8a8", r: 3.5 });
    h.talk = talk ? { name: letters(talk.name), text: letters(talk.pages[talk.page].join(" ")), last: talk.page >= talk.pages.length - 1 } : null; if (talk) h.told = null;
    s.near = near; show?.(h.talk);
  };
  const show = page ? panel(him) : null;
  return s;
};

// --------------------------------------------------------- the panel and the key
/** What is being said, low down between the scrolls and the dial, and nothing else on the screen moved for it. */
function panel(him) {
  const css = document.createElement("style"); css.textContent = `#talk{position:fixed;left:37%;right:13%;bottom:4.5vh;padding:1.5em 1.9em 1.35em;color:#f4ecff;font:clamp(15px,2.05vh,25px)/1.5 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:.02em;background:#0b0818b8;border-left:2px solid #ffd27a99;border-radius:3px;opacity:0;transition:opacity .22s;pointer-events:none}#talk.on{opacity:1}body:has(#talk.on) #say.low{opacity:0}#say::after{content:"E speaks to whoever is near."}#talk b{display:block;font-weight:400;font-size:.8em;letter-spacing:.12em;color:#ffd27a;margin-bottom:.35em}#talk p{margin:0}#talk i{position:absolute;right:1.3em;bottom:.55em;font-style:normal;font-size:.72em;opacity:.65}`; document.head.append(css);
  const el = document.createElement("div"); el.id = "talk"; el.setAttribute("role", "status"); const [who, what, key] = ["b", "p", "i"].map((n) => el.appendChild(document.createElement(n))); document.body.append(el);
  addEventListener("keydown", (e) => { if (e.code !== "KeyE" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.getElementById("say")?.classList.contains("held")) return; him.press = true; e.preventDefault(); });
  let shown = null; return (talk) => { const now = talk ? talk.name + talk.text : null; if (now === shown) return; shown = now; el.className = talk ? "on" : ""; if (!talk) return; who.textContent = talk.name; what.textContent = talk.text; key.textContent = talk.last ? "E" : "E  more"; };
}
WL.people = { table: PEOPLE, figures, letters, standIn };
})();
