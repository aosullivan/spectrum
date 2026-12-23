// Everything that can happen in the keep besides walking and fighting, written
// down as data: who is where, what they say, and what has to be true first.
//
// A spot is a thing in a room that answers him. It has rules, tried in order;
// the first whose `need` is held and `lack` is not is the one that happens. A
// rule can say something, make a sound, do something to him, and set a flag.
// The game holds one short routine that runs these; world.mjs runs the same
// rules to prove that the game can always be finished.

/** What a flag is, in the order the game numbers them. The first is always true.
 * A saved game holds them by number, so add new ones at the end: changing the
 * order of these, or of the rooms, makes every save so far unreadable. */
export const FLAGS = ["ALWAYS", "FAVOUR",
  "SILVER", "CANDLE", "BOOK", "RING", "HAM", "HARP",                       // carried
  "GAVE_SILVER", "GAVE_CANDLE", "GAVE_BOOK", "GAVE_RING", "GAVE_HAM", "GAVE_HARP",
  "BLADE", "MANTLE", "LIGHT", "VEIL",                                      // powers, as the panel shows them
  "EMBER", "RIME", "MIRROR", "HOLLOW",                                     // sorcerers beaten, in the order of their spells
  "GATE", "WAKE1", "WAKE2", "WOKEN", "BELL1", "BELL2", "RUNG", "LEVER", "THORNS", "REST", "DEAD", "KING", "WELL1", "WELL2", "LUCK", "QUARTER1", "QUARTER2", "QUARTER3", "QUARTER4",
  "MET_SMITH", "READ_WITCH", "HEARD_BELLS", "NEVER",                       // only there to tell the guide what he has been told
  "AXE", "PICK", "STRONG", "TREE", "ROCKS", "OGRE",                        // two tools, and what stands in his way: up once it does not
  "PAID", "WITH_WREN", "WITH_BRAN", "RICH", "GOLD", "PURSE1", "PURSE2", "PURSE3",      // GOLD is a count, RICH that it will pay for something, and a PURSE eight piles taken, a bit each
  "NEWER"];                                                                // up in any game begun since there was any of that
/** How many there were when games were first saved. */
export const SAVED_FLAGS = 45;
/** Things lying about. The crown's four quarters come first: two outside, two in. */
export const PRIZES = [
  { room: "barrow", at: [15, 15], flag: "QUARTER1", when: "WOKEN" }, { room: "felled", at: [15, 15], flag: "QUARTER2", when: "REST" },
  { room: "treasury", at: [15, 15], flag: "QUARTER3", when: "RUNG" }, { room: "kings", at: [15, 11], flag: "QUARTER4" },
  { room: "longwall", at: [4, 15], flag: "SILVER" }, { room: "library", at: [13, 15], flag: "CANDLE", when: "RIME" }, { room: "solar", at: [13, 15], flag: "BOOK", when: "MIRROR" },
  { room: "oubliette", at: [9, 15], flag: "RING" }, { room: "larder", at: [15, 15], flag: "HAM" }, { room: "thorngate", at: [14, 15], flag: "HARP" },
  { room: "postern", at: [27, 8], flag: "AXE" }, { room: "bonepit", at: [2, 15], flag: "PICK" },
];
/** What is carried, and the flag that says it has gone: given away, or broken in the using. */
export const SPENT = { SILVER: "GAVE_SILVER", CANDLE: "GAVE_CANDLE", BOOK: "GAVE_BOOK", RING: "GAVE_RING", HAM: "GAVE_HAM", HARP: "GAVE_HARP", AXE: "TREE", PICK: "ROCKS" };
/** Rooms with a pile of gold on the floor, once each; world.mjs finds it a place. A room can hold gold or a prize, not both. */
export const GOLD_IN = "smithy curtain masons tiltyard kennels gallows brambles hollowoak bailey crossways wallow oldroad deepwood witchstone chapel armoury buttery trophy guardroom cistern dungeon crypt lowtombs forgotten".split(" ");
export const PILE = 5, PRICE = 10;
/*
 * The great ones. Nothing hurts them: each keeps to its beat for ever, and the
 * only way past is to go when it is not there. A touch costs a heart and puts him
 * back at the door. `at` is the box of its feet, 32 wide; a giant walks down to
 * `to` and back, a rider along to it. The ogre only stands, until he is beaten.
 */
export const GUARDS = {
  eastwall: { kind: "GIANT", at: [72, 48], to: 128 }, passage: { kind: "RIDER", at: [48, 120], to: 176 },
  postern: { kind: "WORM", at: [168, 56], to: 0 }, bonepit: { kind: "WORM", at: [52, 120], to: 0 }, hall: { kind: "OGRE", at: [208, 48], to: 0, until: "OGRE" },
};
/** Those who will come with him, and where they wait until they are asked. */
export const FRIENDS = { masons: { who: "WREN", at: [160, 120] }, guardroom: { who: "BRAN", at: [192, 120] } };
export const SPELLS = ["EMBER", "RIME", "MIRROR", "HOLLOW"];
/** Rooms where the creature is not left to chance. */
export const LAIRS = { wtower: ["MAGE", 0], library: ["MAGE", 1], solar: ["MAGE", 2], blackwater: ["MAGE", 3], darkhollow: ["BONES", 0], felled: ["BONES", 0] };
/** A lane shut until its flag is set: the tile, which lane, and what is in it. */
export const BARRIERS = { thorngate: { tile: 14, lane: "l", what: "thorns", flag: "THORNS" }, oubliette: { tile: 14, lane: "u", what: "grille", flag: "LEVER" }, kings: { what: "fire", flag: "MANTLE", box: [7, 5, 2, 2] },
  longwall: { tile: 4, lane: "l", what: "strongroom", flag: "STRONG" }, wolfrun: { what: "oak", flag: "TREE", box: [5, 9, 2, 1] }, forgotten: { tile: 15, lane: "u", what: "rocks", flag: "ROCKS" }, hall: { what: "ogre", flag: "OGRE", box: [13, 3, 2, 1] } };

export const HOW = ["TALK", "READ", "PRAY", "HIT", "BURN", "USE"];
export const ACTS = ["", "HEAL", "HEART", "LIFE", "CROWS", "SHIELD", "UNSET", "DRUNK", "HIRE", "FRIEND", "WORK", "MEAL"];
export const SOUNDS = ["", "SWING", "HIT", "HURT", "TAKE", "TAKE2", "TAKE3", "GATE", "BOON", "BOON2", "BOON3", "BOON4", "BANE", "TALK", "READ", "THORN", "CLANG", "PASS", "BELL1", "BELL2", "BELL3", "STONE1", "STONE2", "STONE3", "WRONG", "LEVER", "PRAY", "PRAY2", "PRAY3", "PRAY4", "PRAY5", "THUNDER", "SILENT", "EMBER", "RIME", "MIRROR", "HOLLOW", "DEFLECT", "BANISH", "BANISH2", "LAID", "LAID2", "LAID3", "LIGHT", "WIND", "THUD", "WOUND", "FALL", "FALL2", "GIFT", "GIFT2", "GIFT3", "DRINK", "BURN", "CROWS", "COIN", "CHOP", "RUMBLE", "STOMP"];

const R = (say, o = {}) => ({ say, ...o });
const SHUT = "NOTHING. THE GODS DO NOT GIVE FOR NOTHING. DO SOMETHING WORTH A SONG AND COME AGAIN.";
/** at: the tile an inner wall's thing starts on, or a box in pixels. */
export const SPOTS = [
  // --- people
  { room: "curtain", at: 9, how: "TALK", rules: [
    R("BOTH QUARTERS! NOW THE BARBICAN WILL OPEN TO YOU. THE DEAD KING IS INSIDE.", { need: "GATE" }),
    R("HURT? PRAY TO THE DAGDA IN THE DEEP WOOD, SOUTH WEST OF HERE. A STAR OF FAVOUR BUYS YOUR HEALTH.") ] },
  { room: "smithy", at: 3, how: "TALK", rules: [
    R("THERE. A SILVER EDGE. NOW THE DEAD WILL FEEL IT, AND LIE DOWN.", { need: "SILVER", lack: "GAVE_SILVER", set: ["GAVE_SILVER", "BLADE"], sound: "GIFT", favour: 1 }),
    R("KEEP IT CLEAN. THE GRAVEYARD IS SOUTH, PAST THE WOLF RUN.", { need: "BLADE" }),
    R("IRON GOES THROUGH THE DEAD. BRING ME SILVER FROM UNDER THE LONG WALL. THE SORCERER THERE HAS GOLD FOR A LOCKPICK.", { set: ["MET_SMITH"] }) ] },
  { room: "hollowoak", at: 3, how: "TALK", rules: [
    R("MY BOOK! THEN TAKE WHAT IT TAUGHT ME. SWING, AND LIGHT WILL LEAVE THE BLADE.", { need: "BOOK", lack: "GAVE_BOOK", set: ["GAVE_BOOK", "LIGHT"], sound: "GIFT", favour: 1 }),
    R("LIGHT GOES WHERE A SWORD CANNOT.", { need: "LIGHT" }),
    R("I WAS WISE ONCE. A SORCERER TOOK MY BOOK UP TO THE SOLAR. BRING IT, AND I WILL PUT LIGHT IN YOUR SWORD.") ] },
  { room: "feasting", at: 9, how: "TALK", rules: [
    R("LISTEN! NOBODY DIES WHILE THIS PLAYS. HAVE ANOTHER LIFE, WITH MY THANKS.", { need: "HARP", lack: "GAVE_HARP", set: ["GAVE_HARP"], act: "LIFE", sound: "GIFT", favour: 1 }),
    R("STAY FOR ONE MORE VERSE.", { need: "GAVE_HARP" }),
    R("A MINSTREL WITH NO HARP. I DROPPED IT BEHIND THE THORN GATE. A SWORD WOULD CUT THOSE THORNS.") ] },
  { room: "kitchens", at: 7, how: "TALK", rules: [
    R("NOW THAT IS A HAM! EAT WITH ME. YOU WILL HAVE A STOUTER HEART FOR IT.", { need: "HAM", lack: "GAVE_HAM", set: ["GAVE_HAM"], act: "HEART", sound: "GIFT", favour: 1 }),
    R("TEN GOLD FOR A HOT DINNER. THERE. YOU ARE WHOLE AGAIN.", { need: "GAVE_HAM", also: "RICH", act: "MEAL", sound: "DRINK" }),
    R("BACK FOR SECONDS? TEN GOLD BUYS A HOT DINNER.", { need: "GAVE_HAM" }),
    R("NOTHING TO COOK! THERE IS A HAM IN THE COLD LARDER, BUT I WILL NOT GO DOWN.") ] },
  { room: "cloister", at: 5, how: "TALK", rules: [
    R("MY RING. THEN WEAR MY VEIL: THE HOODED ONE WILL FIND YOU HALF AS OFTEN.", { need: "RING", lack: "GAVE_RING", set: ["GAVE_RING", "VEIL"], sound: "GIFT", favour: 1 }),
    R("NOW I CAN REST.", { need: "VEIL" }),
    R("I DIED WAITING. MY RING IS IN THE OUBLIETTE, BEHIND THE BARS. A LEVER IN THE GUARD ROOM LIFTS THEM.") ] },
  { room: "dungeon", at: 9, how: "TALK", rules: [
    R("I HEARD THEM RING! GO TO THE TREASURY.", { need: "RUNG" }),
    R("THREE BELLS FREE THE TREASURE. FIRST THE CHAPEL, THEN THE TROPHY HALL, THEN THE GALLERY.", { set: ["HEARD_BELLS"] }) ] },
  // --- those who will come with him
  { room: "masons", at: [160, 120, 16, 16], how: "TALK", rules: [
    R("NO LOCK LEFT WORTH MY TIME. MIND THE HOODED ONE.", { need: "STRONG" }),
    R("LEAD ON, THEN. YOU HAVE PAID.", { need: "PAID", set: ["WITH_WREN"], act: "FRIEND", sound: "GIFT" }),
    R("TEN GOLD. DONE! SHOW ME THE LOCK. THE HOODED ONE KEEPS AWAY FROM TWO.", { need: "RICH", set: ["PAID", "WITH_WREN"], act: "HIRE", sound: "COIN" }),
    R("I AM WREN. I OPEN LOCKS. TEN GOLD, AND I FOLLOW YOU TO THE DOOR. IT LIES ABOUT, AND THE GUARDS CARRY IT.") ] },
  { room: "guardroom", at: [192, 120, 16, 16], how: "TALK", rules: [
    R("THE STAIR IS CLEAR. I SHALL GUARD THIS FIRE.", { need: "OGRE" }),
    R("AN OGRE ON THE KING'S STAIR? I AM BRAN, AND I AM WITH YOU. TAKE ME TO HIM.", { set: ["WITH_BRAN"], act: "FRIEND", sound: "GIFT" }) ] },
  // --- what stands in the way, and what shifts it
  { room: "longwall", at: [64, 112, 16, 32], how: "USE", prompt: "PRESS 0 TO OPEN", rules: [
    R("CLICK. IT SWINGS WIDE. WREN BOWS, AND IS GONE.", { need: "WITH_WREN", set: ["STRONG"], act: "WORK", sound: "LEVER" }),
    R("THE STRONGROOM. SILVER SHINES INSIDE. WREN THE LOCKPICK IS IN THE MASONS YARD.") ] },
  { room: "wolfrun", at: [80, 144, 32, 16], how: "USE", prompt: "PRESS 0 TO CHOP", rules: [
    R("THE OAK IS IN TWO, AND SO IS THE AXE. THE GRAVEYARD LIES SOUTH.", { need: "AXE", set: ["TREE"], sound: "CHOP" }),
    R("A FALLEN OAK SHUTS THE WAY SOUTH. THERE IS AN AXE AT THE POSTERN, AND A WORM THAT MINDS IT.") ] },
  { room: "forgotten", at: [240, 48, 16, 32], how: "USE", prompt: "PRESS 0 TO DIG", rules: [
    R("THE LAST STONE ROLLS AWAY. THE PICK IS DONE FOR. THE KINGS LIE BEYOND.", { need: "PICK", set: ["ROCKS"], sound: "THUD" }),
    R("THE ROOF CAME DOWN HERE. A PICK WOULD SHIFT IT. THEY DUG WITH ONE IN THE BONE PIT.") ] },
  { room: "hall", at: [208, 48, 32, 16], how: "USE", prompt: "PRESS 0 TO FIGHT", rules: [
    R("DOWN HE GOES! BRAN WIPES HIS SWORD. THE KING IS YOURS, FRIEND.", { need: "WITH_BRAN", set: ["OGRE"], act: "WORK", sound: "FALL" }),
    R("HE LAUGHS AT YOUR SWORD. NONE GO UP TO THE HIGH SEAT. SIR BRAN IN THE GUARD ROOM IS A BETTER MATCH.") ] },
  // --- gods
  { room: "deepwood", at: 5, how: "PRAY", rules: [
    R("THE DAGDA LAUGHS AND STIRS HIS CAULDRON. YOU ARE WHOLE AGAIN.", { need: "FAVOUR", act: "HEAL", sound: "PRAY", favour: -1 }), R(SHUT, { sound: "SILENT" }) ] },
  { room: "gallows", at: 7, how: "PRAY", rules: [
    R("THE MORRIGAN SENDS HER CROWS. THE HOODED ONE WILL NOT DARE COME NEAR.", { need: "FAVOUR", act: "CROWS", sound: "CROWS", favour: -1 }), R(SHUT, { sound: "SILENT" }) ] },
  { room: "armoury", at: 3, how: "PRAY", rules: [
    R("LUGH OF THE LONG ARM! LIGHTNING CLEARS THE ROOM AND NOTHING CAN HARM YOU.", { need: "FAVOUR", act: "SHIELD", sound: "THUNDER", favour: -1 }), R(SHUT, { sound: "SILENT" }) ] },
  { room: "chapelruin", at: 7, how: "PRAY", rules: [
    R("BRIGID TAKES THE CANDLE, AND IT LIGHTS. WEAR MY MANTLE. FIRE WILL KNOW YOU.", { need: "CANDLE", lack: "GAVE_CANDLE", set: ["GAVE_CANDLE", "MANTLE"], act: "HEAL", sound: "PRAY", favour: 1 }),
    R("BRIGID KEEPS YOU. YOUR WOUNDS CLOSE.", { need: "MANTLE", also: "FAVOUR", act: "HEAL", sound: "PRAY", favour: -1 }),
    R("NO FIRE CAN HURT YOU IN MY MANTLE.", { need: "MANTLE", sound: "PRAY" }),
    R("I AM BRIGID. A QUARTER LIES IN THE FIRE BELOW. BRING ME THE CANDLE FROM THE LIBRARY AND YOU SHALL WALK THROUGH.", { sound: "PRAY" }) ] },
  // --- the stones, to be woken in the order the Witch Stone gives
  { room: "stones", at: 11, how: "HIT", rules: [R(null, { need: "WOKEN", sound: "STONE1" }), R(null, { lack: "WAKE1", set: ["WAKE1"], sound: "STONE1" }), R(null, { act: "UNSET", set: ["WAKE1"], sound: "WRONG" })] },
  { room: "stones", at: 3, how: "HIT", rules: [R(null, { need: "WOKEN", sound: "STONE2" }), R(null, { need: "WAKE1", lack: "WAKE2", set: ["WAKE2"], sound: "STONE2" }), R(null, { act: "UNSET", set: ["WAKE1"], sound: "WRONG" })] },
  { room: "stones", at: 7, how: "HIT", rules: [R(null, { need: "WOKEN", sound: "STONE3" }), R("THE STONES HUM. SOMEWHERE NEAR, THE BARROW GIVES UP WHAT IT HOLDS.", { need: "WAKE2", set: ["WOKEN"], sound: "THUNDER", favour: 1 }), R(null, { act: "UNSET", set: ["WAKE1"], sound: "WRONG" })] },
  { room: "witchstone", at: 7, how: "READ", rules: [R("THREE STONES SLEEP. STRIKE THE EAST, WHERE THE SUN GETS UP. THEN THE WEST, WHERE IT LIES DOWN. THEN THE NOON.", { set: ["READ_WITCH"] })] },
  { room: "barrow", at: 7, how: "READ", rules: [R("THE BARROW IS OPEN.", { need: "WOKEN" }), R("CUT IN THE STONE: WAKE THE THREE AND I OPEN. THE WITCH STONE KNOWS THE ORDER.")] },
  // --- the bells
  { room: "chapel", at: 7, how: "HIT", rules: [R(null, { need: "RUNG", sound: "BELL1" }), R(null, { lack: "BELL1", set: ["BELL1"], sound: "BELL1" }), R(null, { need: "BELL1", lack: "BELL2", sound: "BELL1" }), R("THE ECHO DIES. BEGIN AGAIN.", { act: "UNSET", set: ["BELL1"], sound: "WRONG" })] },
  { room: "trophy", at: 7, how: "HIT", rules: [R(null, { need: "RUNG", sound: "BELL2" }), R(null, { need: "BELL1", set: ["BELL2"], sound: "BELL2" }), R("IT RINGS, AND NOTHING ANSWERS.", { sound: "WRONG" })] },
  { room: "gallery", at: 7, how: "HIT", rules: [R(null, { need: "RUNG", sound: "BELL3" }), R("ALL THREE HANG IN THE AIR TOGETHER. FAR BELOW, A LOCK FALLS OPEN.", { need: "BELL2", set: ["RUNG"], sound: "BELL3", favour: 1 }), R("IT RINGS, AND NOTHING ANSWERS.", { act: "UNSET", set: ["BELL1"], sound: "WRONG" })] },
  { room: "treasury", at: 7, how: "READ", rules: [R("THE HOARD LIES OPEN.", { need: "RUNG" }), R("A CHARM HOLDS THE HOARD SHUT. ON IT: THREE BELLS. ASK IN THE DUNGEON.")] },
  // --- a lever, thorns, fire
  { room: "guardroom", at: 8, how: "HIT", rules: [R(null, { need: "LEVER", sound: "CLANG" }), R("CHAINS RUN IN THE WALL. BELOW, THE OUBLIETTE STANDS OPEN.", { set: ["LEVER"], sound: "LEVER" })] },
  { room: "thorngate", at: [224, 112, 16, 32], how: "HIT", rules: [R(null, { lack: "THORNS", set: ["THORNS"], sound: "THORN" })] },
  { room: "kings", at: [112, 80, 32, 32], how: "BURN", rules: [R(null, { need: "MANTLE" }), R(null, { sound: "BURN" })] },
  // --- things worth a look
  { room: "wellyard", at: 6, how: "READ", rules: [R("COLD AND SWEET. YOU ARE WELL AGAIN.", { lack: "WELL1", set: ["WELL1"], act: "HEAL", sound: "DRINK" }), R("DRY. IT HAD ONE DRINK LEFT IN IT.")] },
  { room: "cloister", at: 9, how: "READ", rules: [R("THE WATER TASTES OF PRAYERS. YOU ARE WELL AGAIN.", { lack: "WELL2", set: ["WELL2"], act: "HEAL", sound: "DRINK" }), R("DRY, AND VERY DEEP.")] },
  { room: "cellar", at: 3, how: "READ", rules: [R("STRONG STUFF. WHICH WAY WAS UP?", { act: "DRUNK", sound: "DRINK" })] },
  { room: "crossways", at: 7, how: "READ", rules: [R("NORTH, THE CASTLE WALL. EAST, THE GREEN LANE AND THE THORN GATE. WEST, THE HOLLOW OAK.")] },
  { room: "tiltyard", at: 7, how: "HIT", rules: [R("IT SPINS AND CLOUTS NOBODY. WELL HIT! LUCK IS WITH YOU, AND SO ARE THE GODS.", { lack: "LUCK", set: ["LUCK"], sound: "CLANG", favour: 1 }), R(null, { sound: "CLANG" })] },
  { room: "gallows", at: 3, how: "READ", rules: [R("HE STOLE A CROWN. HE GOT A CAGE.")] },
  { room: "bailey", at: [176, 128, 32, 32], how: "READ", rules: [R("HERE THE KING SWORE NEVER TO DIE. HE HAS KEPT HIS WORD.")] },
  { room: "oldroad", at: [112, 128, 32, 32], how: "READ", rules: [R("WEST, THE THORN GATE. EAST, BRIGID'S SHRINE. THE DEAD LIE BEYOND THE WOLF RUN.")] },
  { room: "darkhollow", at: 7, how: "READ", rules: [R("THE GROUND IS STILL.", { need: "REST" }), R("FIVE WHO WOULD NOT LIE DOWN. SILVER, AND ONLY SILVER, WILL PERSUADE THEM.")] },
  { room: "crypt", at: 7, how: "READ", rules: [R("SIR AED. HE DUCKED TOO LATE.")] },
  { room: "kings", at: 3, how: "READ", rules: [R("HE CHARGES LIKE THE BOAR. LET THE WALL STOP HIM. STRIKE WHILE HE REELS.")] },
  { room: "blackwater", at: 6, how: "READ", rules: [R("SOMETHING BREATHES UNDER THE WATER. IT IS IN NO HURRY.")] },
];
/*
 * What to do next, always on the bottom line, with an arrow either side of it
 * for the way to go. The first that is not done is the one shown. One with a
 * `need` waits for that, so nobody is told where to take a thing he has not got.
 * `in` is where the arrows lead; there they turn to stars.
 */
export const GOALS = [
  { say: "SEE THE SMITH", in: "smithy", how: "TALK", done: ["MET_SMITH", "SILVER"] },
  { say: "BEAT THE SORCERER", in: "wtower", done: ["EMBER", "STRONG"] },
  { say: "HIRE THE LOCKPICK", in: "masons", how: "TALK", done: ["WITH_WREN", "STRONG"] },
  { say: "OPEN THE LONG WALL", in: "longwall", how: "USE", done: ["STRONG"] },
  { say: "TAKE THE SILVER", in: "longwall", take: "SILVER", done: ["SILVER"] },
  { say: "BACK TO THE SMITH", in: "smithy", how: "TALK", done: ["BLADE"] },
  { say: "FETCH THE AXE", in: "postern", take: "AXE", done: ["AXE", "TREE"] },
  { say: "AXE TO WOLF RUN", in: "wolfrun", how: "USE", done: ["TREE"] },
  { say: "LAY FIVE TO REST", in: "darkhollow felled", done: ["REST"] },
  { say: "TAKE THE QUARTER", in: "felled", take: "QUARTER2", done: ["QUARTER2"] },
  { say: "READ WITCH STONE", in: "witchstone", how: "READ", done: ["READ_WITCH", "WOKEN"] },
  { say: "HIT EAST WEST NOON", in: "stones", how: "HIT", done: ["WOKEN"] },
  { say: "BACK TO THE BARROW", in: "barrow", take: "QUARTER1", done: ["QUARTER1"] },
  { say: "TO THE BARBICAN", in: "barbican", done: ["GATE"] },
  { say: "HARP TO MINSTREL", in: "feasting", how: "TALK", need: "HARP", done: ["GAVE_HARP"] },
  { say: "HAM TO THE COOK", in: "kitchens", how: "TALK", need: "HAM", done: ["GAVE_HAM"] },
  { say: "RING TO THE GHOST", in: "cloister", how: "TALK", need: "RING", done: ["GAVE_RING"] },
  { say: "ASK THE PRISONER", in: "dungeon", how: "TALK", done: ["HEARD_BELLS", "RUNG"] },
  { say: "RING CHAPEL BELL", in: "chapel", how: "HIT", done: ["BELL1", "RUNG"] },
  { say: "RING TROPHY BELL", in: "trophy", how: "HIT", done: ["BELL2", "RUNG"] },
  { say: "RING GALLERY BELL", in: "gallery", how: "HIT", done: ["RUNG"] },
  { say: "TO THE TREASURY", in: "treasury", take: "QUARTER3", done: ["QUARTER3"] },
  { say: "BEAT THE SORCERER", in: "library", done: ["RIME"] },
  { say: "TAKE THE CANDLE", in: "library", take: "CANDLE", done: ["CANDLE"] },
  { say: "CANDLE TO BRIGID", in: "chapelruin", how: "PRAY", done: ["MANTLE"] },
  { say: "BOOK TO WISE MAN", in: "hollowoak", how: "TALK", need: "BOOK", done: ["GAVE_BOOK"] },
  { say: "FETCH THE PICK", in: "bonepit", take: "PICK", done: ["PICK", "ROCKS"] },
  { say: "DIG THROUGH ROCKS", in: "forgotten", how: "USE", done: ["ROCKS"] },
  { say: "WALK INTO THE FIRE", in: "kings", take: "QUARTER4", done: ["QUARTER4"] },
  { say: "ASK SIR BRAN", in: "guardroom", how: "TALK", done: ["WITH_BRAN", "OGRE"] },
  { say: "BRAN TO THE HALL", in: "hall", how: "USE", done: ["OGRE"] },
  { say: "FACE THE DEAD KING", in: "highseat", done: ["KING"] },
  { say: "TAKE THE THRONE", in: "highseat", done: ["NEVER"] },
];
/** Which of them is on the line, given the flags that are up. */
export const goalOf = (up) => GOALS.findIndex((g) => (!g.need || up.has(g.need)) && !g.done.some((f) => up.has(f)));

/** Said by the game itself. */
export const LINES = {
  BEGIN: "THE CROWN IS IN FOUR QUARTERS. FIND THEM ALL. THE LINE BELOW TELLS YOU WHAT TO DO NEXT, AND THE ARROWS WHICH WAY TO GO.",
  KING_WAKES: "SO. YOU HAVE BROUGHT ME MY CROWN. KNEEL, OR I SHALL WEAR YOU TOO.", KING_FALLS: "THE BARROW KING IS DUST. HIS CHAIR IS EMPTY. SET THE CROWN UPON IT.",
  DEAD_REST: "FIVE LAID TO REST. THE GROUND IS STILL, AND THE OPEN GRAVES GIVE UP A CROWN.", CROWN_WHOLE: "FOUR QUARTERS MADE WHOLE. TAKE IT TO THE HIGH SEAT. HE WILL BE WAITING.",
  MAGE: "A SORCERER! FACE HIM, AND SWING AS HIS SPELL REACHES YOU. IT WILL FLY BACK AT HIM.",
  // one for each power a flame can give, in the order of BOONS
  SWIFT: "THE FLAME GIVES YOU SWIFT FEET. FOR A FEW SECONDS YOU RUN FASTER.",
  WARD: "THE FLAME GUARDS YOU. FOR A FEW SECONDS NOTHING CAN HARM YOU.",
  BLIND: "THE FLAME BLINDS ALL BUT YOU. FOR A FEW SECONDS THEY STAND STILL AND CANNOT HURT YOU.",
  TURNED: "A CRUEL FLAME! IT TURNS YOU ABOUT. FOR A FEW SECONDS YOU GO THE OPPOSITE WAY.",
  ROOTED: "A CRUEL FLAME! IT ROOTS YOU TO THE SPOT. IT WILL SOON PASS, AND YOU CAN STILL SWING.",
  IRON: "YOUR SWORD GOES THROUGH IT LIKE SMOKE. ONLY SILVER BITES THE DEAD.",
};

/** Where a spot is, in pixels. */
export const boxOf = (s) => (Array.isArray(s.at) ? s.at : [s.at * 16, 80, 32, 32]);
/** How near his feet must be: a word carries four pixels past a touch, a sword ten. */
export const REACH = { TALK: 4, READ: 4, PRAY: 4, HIT: 10, BURN: 2, USE: 12 };
export const near = (s, x, feet) => { const [bx, by, w, h] = boxOf(s), r = REACH[s.how]; return x < bx + w + r && x + 16 + r > bx && feet < by + h + r && feet + 16 + r > by; };
/** The rule that would happen, given the flags that are up. */
export const ruleOf = (s, up) => s.rules.find((r) => (!r.need || up.has(r.need)) && (!r.also || up.has(r.also)) && (!r.lack || !up.has(r.lack)));
