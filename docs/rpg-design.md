# Spectrum RPG — design

Confirmed with the user on 2026-08-13 after a full design-tree interview. This is the
source of truth for what the game is. Change it only with the user's agreement.

## One sentence

An **open-world action-RPG for the browser** that looks and sounds like a lost Super
Nintendo masterpiece — Dragontorc's haunted Britain seen through a rotating perspective
camera — but runs on a modern TypeScript engine at 60fps. A ZX Spectrum version of the
same game is one key (`B`) away.

## The two laws

1. **Looks real, runs free.** Every frame must be plausible sixteen-bit console
   output: 256×192 logical pixels, five bits to each of red, green and blue, blended
   tones rather than visible dots, surfaces lit by something in the scene, glass
   windows, and sound from short soft instruments through an echo. Black line-work on
   flat fill is not a finished surface. But the engine is modern TS — unlimited
   memory, smooth 60fps, real floating-point math. (Changed 2026-12-22 by the user:
   until then the law was the Spectrum's, kept below as "The Spectrum version".)
2. **Open world, honestly.** Free roaming in every direction is a first-class promise.
   Distant landmarks are real places at real bearings: *see a castle on the horizon →
   walk to it → enter it.* No corridors dressed as worlds. The horizon honours this
   (the skyline ring, adopted 2026-08-15): sites beyond their draw range keep a
   silhouette at their true bearing, sized by true distance, standing where the drawn
   land meets the sky and dither-fading into their real geometry as you approach —
   with nameless ruin stubs between them, dressing only, on the ranges' own fiction.

## The Spectrum version

`B` turns the game into its Spectrum self, picture and sound, and back. It is an extra:
new art and sound are made for the sixteen-bit game first, and must not break this one,
but nothing is held back to suit it. Its own rule, the first law until 2026-12-22:

Every frame must be plausible Spectrum-family output:
256×192 logical pixels, the 15-colour palette for everything that is *paint* —
sprites and HUD — plus ULAplus-fiction rows for everything that is *light*:
per-region value ramps for ground, sky, stone, foliage and ley-light, and one
dim rung under each hue, 63 entries of ULAplus's 64. Background art is limited
to 2 colours per 8×1 attribute strip (the Timex hi-colour fiction), presented
through subtle CRT glass by default (toggleable). Amended from 8×8 cells /
15 colours flat with the Dusk look, then to the Relief look (4-step ramps at
palette 16–23 + rolling heightfield + CRT), then to the Shades look (the ramps
widened and three more families added), then to the moonlit night key (navy
sky-anchor values, three-magnitude starfield, all-soil ground mat), then to
two keys — the same anchors authored a second time for daylight, so night
and day are one world under two lights — all 2026-08-15. But the engine is
modern TS — unlimited memory, smooth 60fps,
real floating-point math. The Z80 emulator elsewhere in this repo is not
involved.

## Decisions

Rows that speak of inks, attribute strips, the ULA or the AY chip describe the Spectrum
version, and the drawing the sixteen-bit game is built on. Where they disagree with the
"Sixteen-bit look" row, that row wins.


| Branch | Decision |
|---|---|
| Runtime | Modern TS engine; sixteen-bit display lens, with the Spectrum's as an extra. Emulator untouched. |
| Look | **"Leyline — Relief, shaded, moonlit"** (Relief adopted 2026-08-15 from rendered prototypes, superseding Dusk from earlier the same day; the shades round adopted later the same day): a shaded ULAplus world — gradient night sky, tonal ground modelled rather than dithered, masonry with lit and shadowed faces, distance spent in value — rolling over a value-noise heightfield whose ridges occlude and stand against the sky, seen through CRT glass. Green line-work and dense undergrowth over it; cyan leylines as roads; floating spirit-mage hero seen from behind. Dragontorc grammar, original content. Amended again 2026-08-15 (the night-key round, held against the graveyard concept frame): the sky anchors carry a just-visible navy night gradient under a deep azimuth-anchored starfield, and the ground mat shades through soil tones only — bright green ink marks growth, never ground. Flags in `lib/rpg/look.ts` (`key` and `skyline` dials, defaults day + peopled; `V` drops back to the four-step ramps in game, `N` swaps the key); Shades, Relief, Dusk and the original void-black look survive as presets. |
| Key | **Daylight** (2026-08-15, from the user's lit-landscape reference), the default: the sun up over the same shaded relief. A region's weather under a key is nothing but its eight ULAplus anchors, so daylight is four soil tones — shadowed earth, turned earth, dry ochre, lit turf — and four sky tones opening from a banded blue to a pale horizon, and the ladders derive from them as they always did. The mat walks the *same all-soil span moonlit walks*, for the same reason: green marks growth, never ground, which is what keeps a lush biome from reading as a lawn at either hour. Distance blends toward mid-ramp haze rather than toward the dark; far ranges stand solid in the sky's own zenith rung under broken snow, because a distant hill is nearer the colour of the sky than of the ground; stars and moon give way to a sun on the same bearing; and the skyline ring, the near ridge and the copse invert to dark-on-bright, since what reads against pale air is the opposite of what reads against navy. `N` toggles; the moonlit night survives whole as the `night` preset (now with cast shadows, see below; the shadowless night is `skypeopled`). |
| Shadows | **Cast shadows** (adopted 2026-12-21, the one change taken from a round of four rendered against the day key): every tree, stone, wall and creature lays its own silhouette flat on the ground away from the light's bearing — the sun's by day, the moon's by night, which are the same bearing. A shadow is a property of the world, not of the screen: silhouettes are stamped into a world-space mask the ground pass consults, so perspective, relief and ridge occlusion come for free. It costs no colour — shadowed ground is the same ground a fixed share of the way down its own ramp (deeper under the sun than under the moon), and marks that are not on the ramp take their hue's dim rung. `shadows` dial in `lib/rpg/look.ts`; with it off the ground renders exactly as it did. Built in the same round and *not* adopted, kept as dials for a later look: sunlit masonry (`masonry`), fair-weather cloud (`clouds`), and graded slope light (`softSlope`). |
| Clear day | **The wood recedes** (adopted 2026-12-21, the fullest of three versions rendered against the day key). Daylight only; night is untouched, bone-white wood included. Far trees and stones leave white behind — silver, then grey, then the ground's own dark — because the first two dimming rungs below bright white are still white, and a distant wood closed into a pale strip that hid the keep and whatever walked in front of it (`recede`). Up close the bone trees and stones are silver-grey without their indigo rim, so the mage is the one white figure on the moor (`silver`); this amends the bone-white wood by day. The ground is flat areas of the four authored soils with a narrow stippled seam and grass in clumps, instead of one long blend with grit all over it (`crispGround`); cast shadows keep their depth. Things in leaf keep their green, ley-light keeps its cyan. Dials in `lib/rpg/look.ts`, maps in `lib/rpg/scenery.ts`; the look before it is the `day` preset. Superseded as the default the same day by the low sun, which keeps its ground; survives whole as `clearday`. |
| Low sun | **The last hour of daylight** (adopted 2026-12-21 from four full reskins rendered side by side: black paper, low sun, manuscript, morning mist), and the default look. The sky is seven flat bands from violet to gold with checked seams, the sun a large disc sitting in the hills on the same bearing the shadows fall away from. Trees and stones are near-black shapes with their top and their sunward edge alight; walk round one and the lit edge walks round it. The edge goes out with distance, so a far wood is one dark mass and foes, keep and village stand clear of it. Masonry is dark brown with gold only on its edges. It keeps the clear day's flat ground and the cast shadows, and it replaces, by day, the blue sky, the silver wood and the standard colours on the moor: four region tables of its own (`LOW_SUN_*` in `lib/rpg/palette.ts`). The panel, text windows and map turn their frames rust and gold; marks, runes, ley-light and lifeforce keep their meanings, a friend still cyan and a find still yellow. Rooms with their own light keep it. `N` goes to its own night (adopted 2026-12-22): the same shapes and the same ground under an indigo sky with stars, edges silver instead of gold, panel frames blue, from four tables of its own (`LOW_MOON_*`). It replaces, by default, the white wood and green ground of the moonlit night, which stays as the `night` preset. `V` still drops to the coarse day or night. Dial `lowSun`, drawing in `lib/rpg/lowsun.ts`; the look before it is the `clearday` preset. |
| Modelled art | **Figures built from rounded parts, drawn to measure** (2026-12-22, after the user called the bitmaps terrible under the low sun). A bitmap has one size and one light, so on the moor it was always stretched and always lit from the wrong side. Creatures, people, furniture, trees and stones are now short lists of limbs, drapes and plates in readable data files (`cast.ts`, `things.ts`, `woods.ts`, engine in `sculpt.ts`), rasterised at the exact height the screen wants, lit from the sun's or moon's side, and animated by moving the parts. Still the fifteen inks, two to four per material with a short dither between them, a black line where parts cross, and one pixel of rim light on the lit edge. The land's rim light is found by the blitter in screen pixels (`Screen.blitLit`), so it stays a fine line at any range. Ways out are doorways (`gates.ts`) showing where they lead: the moor at its present hour, a stair up into ley-light, a stair down to the hall. All of it belongs to the low sun and its night; `redrawn.ts` is the one switch, and earlier looks keep their bitmaps. This amends "string-array bitmaps" as the only authoring format. The mage kept his until later that day; he is now a figure too (`hero.ts`). |
| Houses inside | **Plank, plaster and joists, lit by the fire** (2026-12-22, the user's go-ahead after the sprites). Under the low sun and its night, timber rooms leave the keep's carved-ink renderer for `parlour.ts`: every pixel knows its material and climbs that material's own ramp by how much firelight, window light and doorway light reaches it. No new palette entries: the soil row is timber and the stone row limewash in four room tables (`ROOM_WARM`, `ROOM_COLD` and their nights), so a lived-in house is amber and the sister's empty one is the hour outside. Windows, shelves, chimney and rug are data on the room (`fittings`). Bright line-work overhead is still banned: joists are lit surfaces, not lines. The keep is untouched. A doorway behind the mage is never drawn, because the eye trails her through it. |
| Buildings outside | **Walls made of something** (2026-12-22, after the user called the village awful and its doors disconnected from their walls). Under the low sun and its night, `facade.ts` traces every pixel of a building back to the point it lands on: plaster between oak posts and curved braces over a stone foot, boarded gables, pitched thatch, coursed blocks on the keep. This replaces "masonry is dark brown with gold only on its edges" for anything near enough to touch. A door is a hole in its wall, framed by the wall's own timbers, with the leaf in the plane of the hole and the real room beyond it; the keep's gate has a proper arch. Every village door faces away from the light, so a house with someone in has lit windows and a lamp, and both fall on the street. Windows outside are the windows inside. Ways out indoors lie in their walls too, and no longer turn to face you. Earlier looks keep `structures.ts`. |
| Authenticity | Designed clash — 2 colours per 8×1 strip on backgrounds (Timex hi-colour fiction), enforced as a screen-space pass over the framebuffer; the ULAplus ramps vote in it like any ink; sprites are clash-free. Non-sprite palette rows, all derived from the sixteen colours and four soil / four sky tones a region table authors (the low sun's tables author four stone tones as well, since its walls are not its white taken down): index 8 earth tone, then ground (16–26), sky (27–33), stone (34–40), leaf (41–47), ley-light (48–54) and a dim rung per hue (55–62); a key swaps those anchors and re-derives the ladders from them, a ULAplus reload. At night black stays black for water, swept earth and sprite work; under the day key those surfaces take real colours, because black is not a surface the sun can produce. New shades interleave *between* the shipped ones, so the earlier four-step ladders are the even rungs and the look A/Bs against itself. Sites and the leyline road sit on level aprons of the heightfield. Subtle CRT presentation, on by default, toggleable (C). |
| Camera | Smooth Mode-7-style rotation; hero at your back; the attribute grid stays fixed to the "glass" while the world turns beneath it. |
| World | **Four lands since 2026-12-22**: see "The lands" below. Open biomes (woods, plains, moor) + enterable sites (castles, towers, barrow dungeons). Interiors use the same perspective camera with walls closing in. |
| Mechanics | Action-RPG: real-time aimed bolts + wards + utility spells; lifeforce; inventory and quest items; light stats that can deepen later. **The fights were built 2026-12-22**: see "Fighting" below. |
| Spellbook | Dragontorc-style pause-menu spellbook (windowed, runic) + 3–4 quick-select slots. |
| Input | Keyboard moves (WASD/arrows). `Space` tapped looses a bolt; held, it charges, and letting go strikes; `A` and `D` slide sideways without turning, the left and right arrows always turn, `Shift` goes faster; `F` jumps (2026-12-23, see "Jumping" below); `Q` keeps facing a foe, with A/D circling it, until an arrow is pressed; `1` to `4` cast scrolls, one of them known at the start; `M` opens the map and the arrows turn its sheets; `G` changes which goal the compass follows. (A dodge-dash on `Shift` was built and taken out the same day: the user did not like it.) The mouse was meant to refine facing, aim and casts; nothing reads it yet. Desktop-first. |
| Sound | **The game's own sound is the sampled bank in the row below.** The Spectrum version's: AY-3-8912-style 3-channel chiptune + SFX, synthesized in WebAudio (128K fiction). Effects and a background for each kind of place were built 2026-12-22 in `lib/rpg/sound.ts` (square waves and noise on the chip's own dividers, sixteen volume steps, fifty changes a second); the game only names what happened and the page plays it. `X` mutes. The mage glides, so moving is one continuous sound that follows her speed, never steps. The Spectrum version has no music. |
| Sixteen-bit look | **The main game** (2026-12-22: the user asked for look, feel and sound "more SNES like", played it, and chose it). `B` flips to the Spectrum's picture and sound and back. Still 256x192 and still painted in inks: `sixteen.ts` blends the stipple into tones when the frame is shown, adds lamplight, a sky graded line by line and glass windows. `chamber.ts` and `skins.ts` give the keep, the tower and the places under them lit stone. `sampled.ts` is a second set of sounds (soft looped waves, no chip buzz), and only effects go to the echo, never backgrounds. `voices.ts` gives each kind of foe a call, a cry of attack, of pain and of death, for both sets of sounds; they are heard from the side and distance they come from, and only when something happens, so a lair at rest is silent. Anything with a mouth for it speaks (`speech.ts`, 2026-12-22: "if they are humanoid they should be saying stuff"): words written as sounds and spoken by a small model of a mouth, in a voice for each kind, and the ravens screech. `V`, the coarse-shading comparison, works only in the Spectrum version. Colours are numbered in two bytes (`INKS`, 512), because the game asks for more blends than one byte holds: `mixInk` takes a place for every blend it has not made before, for good, and when none are left it gives the nearest colour there is. How many it uses is under "Above and below". The number 255 always means clear. The sky takes one place, recoloured on every line. Anything that caches a sprite must cache it per look, or `B` puts one machine's inks on the other. |
| Painted wraith | The wraith is the one figure that is a painted sprite and not a modelled one (2026-12-26, the user's own sheets, in `assets/wraith/`). `npm run build:rpg-wraith` packs them into `wraith-art.generated.ts`, no colour changed and nothing resampled; `painted.ts` picks the cell for the way it faces, `wraithact.ts` the thing it is doing, and `Screen.blitNearest` draws it by the nearest pixel at every size. Its rules are untouched. It has 29 inks of its own (`WRAITH0`), the same in every land and by night. It gives off a warm light, on what is beside or behind it and never on what is nearer, by as much of it as can be seen, and the light goes out as it dies. The pale queen and the tall phantom are the same figure, larger. The Spectrum version (`B`) keeps the modelled one. |
| Colour | **Green land, violet heather, grey stone** (2026-12-22: the user called the background "very grey, very sort of reddish brown"). In the sixteen-bit game each region has a `FAIR_*` table: green moor, straw west, teal mire, russet burnt land, each under a sky running from blue to gold. The fells keep their snow. `meadow.ts` then changes what the light falls on and never how light it is: heather, lush grass in the hollows, bare earth on the ways, drifts of flowers close to hand, and air toward the far hills. Bark and thatch have a timber ramp of their own, and some trees are gold or in blossom. The Spectrum version keeps its brown. For the sixteen-bit game this ends the older rule, in the rows above, that green marks growth and never ground. |
| Standing stones | **Real arches, in grey** (2026-12-22, asked for). `ARCHES` in `world.ts` lists eleven, each two posts and a lintel with its own bearing. `stones.ts` traces them per pixel; only the posts are solid, so he walks between them. |
| The mage | **A blue wizard in a drooping pointed hat** (chosen 2026-12-22 from three rendered outfits; a red hood and a white mage were turned down). White hair, gold hems, a satchel, a staff with a stone in its head. Drawn in `hero.ts`; his fourteen colours are his own, in `sixteen.ts`, so he looks the same in every land. |
| Saves | **One save, made by hand from the map** (2026-12-22): see "Saving" below. |
| Lore | "Same soil, new myth": dark-ages Britain, leylines, barrows, stone circles — original hero, antagonist, artifact. No Maroc, no Morag, no Merlyn. |
| Authoring | World + sprites as readable data files in-repo (text bitmaps, biome maps). A Studio world editor only if data-file friction demands it. |
| Home | This repo, route `/rpg`; engine code in `lib/rpg/`. Single-player. |

## Visual reference

The look was chosen from generated 256×192 concept art. The winning concept
("V2 — Leyline") established: night sky with thin moon; horizon around y≈60; green
contour/tuft terrain floating in black; gnarled leafless trees; a keep silhouette with
a lit gate on the horizon; a cyan leyline running down the path; the hooded hero
hovering (no legs, robe tapering to a wisp); a dark HUD with a yellow spell name in
blocky pixel text, a green LIFEFORCE bar, and rune icons.

## Fighting (built 2026-12-22)

Rules in `lib/rpg/combat.ts` (foes) and `lib/rpg/mage.ts` (the mage), drawing in
`lib/rpg/fx.ts`, attack poses in `cast.ts`. Every tuning number is in the `KINDS`
table or at the top of those two files.

- **Every attack is warning, strike, recovery.** Partway through the warning the
  aim is fixed, and from then on moving out of the way always works. Foes aim
  ahead of you, so steady circling alone is no answer. At most two attack at once,
  and their blows land far enough apart to slide clear of one before the next.
- **Kinds.** Goblins rush along a line and come in packs. Orcs slam a patch of
  ground. Ghouls (skeletons) block quick bolts until they lower the shield to
  swing. Spiders leap to where you were. Wraiths keep away, throw a slow bolt,
  and slip aside when hurt. Ravens circle overhead and stoop; gargoyles fly up and
  drop. Both can only touch you at the bottom of it.
- **Lairs** (`LAIRS`). Each kind has its own ground, which says so before they do:
  goblins off the road and round a camp fire, ravens over dead pines, spiders deep
  in the bone wood, skeletons among graves, wraiths in the henge, orcs before the
  keep gate and gargoyles on its towers. No lair belongs near the wyrm's walk
  (x -670 to -370, y 330 to 510), or a stray bolt wakes it: the rookery was there
  first, and was moved.
- **One lair at a time, and quiet after it.** While one is fighting, and for 24
  seconds after its last falls (12 if they gave up), others stay asleep and back
  away; only walking right on to them or shooting them changes that. It was asked for:
  "too many baddies, there's no respite". Simulated wandering went from a middling
  rest of 4 seconds between fights to about 23.
- **The mage.** Sliding starts and turns about at once; it is the whole of the
  defence. Bolts drain a power bar that refills. From level 2, holding `Space` charges for
  up to 2.6 seconds and letting go strikes one thing with up to 24 bolts' worth
  (`STRIKE_HARM`). From level 4 it is chain lightning, and leaps on to the nearest not yet
  hit, further the fuller the charge: to 2 more, 3 at level 5, 4 at 6 and all of them at 8
  (`LEAPS` in `levels.ts`). It keeps to those already fighting and the lair it struck. It is
  better than tapping for as long at every point of the way, from 1.2 times to 2.15 at the
  full. (2026-12-23: it was 14 in 3.4 seconds, the same as tapping, and "feels less powerful
  than many small bolts but it should be stronger".) An old save goes by its level in this
  like any other, whatever it could do before.
  A full charge takes half the bar. With the bar empty it still gathers, at half
  pace (`DRY` in `mage.ts`): when it stopped dead there, long fights ground to a halt. He moves slower
  while charging, and a blow jars half of it out. (Asked for in place of pouring
  lightning while held, which had replaced an earlier charged bolt.)
- **More danger** (2026-12-23, asked for: "the enemies are too easy to kill", "not
  aggressive enough and should be better at blocking you from passing, though you can run
  away or go around them").
  - Nobody walks through one that is on its feet, great or small (`bar` in `combat.ts`). He
    slides round it, or shoves it along slowly, so that nothing can shut him in; what is
    reeling, frozen or striking does not stop him, nor what has wings, and he can jump over.
    Standing still he is not pushed at all. It is reckoned before walls and gates are, or he
    could be put through one.
  - The rest is for ordinary lairs and lone ones, and not the great ones'. If he is going somewhere, and not dodging, they get in front of him and stand side by side
    (`across`). They run to close with him, but at his fastest he is always faster.
  - `KEEN`: they notice from further, come further from home, wait about half as long between
    blows and hit 1.4 times as hard. Under a roof (`ROOFED`) they are only a little worse than
    they were, as there is less room to dodge. `STURDY`: they take 1.3 times as much, up to 1.8 at
    level 5, when his lightning leaps. The great ones only take half as much again, which is
    what the charge gained. **What a thing teaches and leaves still goes by the tables**, so
    none of this moves the pace he goes up at; keep it so.
  - Two at once is still the most that strike, one lair at a time, with the quiet after it.

  At an even level, simulated, all ordinary lairs together (won, and life left over):

  | Player | Before | Now |
  |---|---|---|
  | dodges well, taps | 99%, 95% | 96%, 82% |
  | dodges well, full charges | 100%, 88% | 99%, 81% |
  | dodges half the time, and late | 99%, 87% | 94%, 74% |
  | never dodges | 98%, 72% | 60%, 32% |
  | walks straight through | 95%, 78% | 96%, 66% |
  | runs straight through | 97%, 92% | 99%, 91% |
  | goes round | 100%, 99% | 100%, 99% |

  Running still gets by nearly free, as asked for: only walking is stopped. Against what is
  three levels over him, the one who dodges half the time went from 98% to 75%. The great ones
  out of doors are as hard as they were for that player (66% both times), harder for tapping
  (89% to 72%) and easier for charging (79% to 95%).
- **With the bar empty, `Space` swings the staff.** Four fifths of a bolt's
  harm, a little over two a second, with a step into it to reach what is just too far. It is slow going: a goblin
  takes 2.5 seconds, an orc 8.
- **Aiming.** Shots used to run along the mage's own line, but in a fight the eye stands
  over his shoulder, so what looked lined up was not: barrels were missed nearly every
  time. A shot now goes to whatever is under the middle of the screen *or* above the
  mage (`bearingOf`, `forgives`), and what it would hit is lit up. With foes about, a
  simulated player turning by the arrow keys went from 0-50% to 74-99% on the first shot.
- **The keep's gate.** The two orcs before it hold it shut: there is a seal on the
  door and it does not open until both are dead. Once they are, it stays open, a
  fall included; kill only one and both are back.
- **The great ones** (`FOR_GOOD`). The Brood Mother, the Fell Giant and the Burnt
  King keep the three ley-stones, and like the gate's orcs stay dead once beaten.
  `Foe.size` scales reach, warning, the moment the aim is fixed and the recovery
  together. Scaling reach alone made them impossible to get clear of. They also need
  room: in a fort a quarter smaller, half of the king's hits were the wall's doing.
- **What falls** (`lib/rpg/drops.ts`). A heart mends 0.16 of a life; it comes more
  often to someone who needs it. A wild spell goes off where it lies when run over,
  is weaker than its scroll, and is gone in 13 seconds. He need not be able to read
  one: there is no key to it. Nothing a wild flame kills leaves another, or one would
  pay for the next for ever. The last of a fight leaves none either (2026-12-25: "there's no
  point in enemies dropping AOE bonus at the end of the fight"): it was 109 in 360 of them, and
  is only ever left now while somebody else is still after him. Barrels go up when lightning or fire finds them, set off
  their neighbours, and leave a wild spell one time in seven.
- **Each kind has something of its own** (`CARRIES`, 2026-12-24, asked for: "each enemy type
  has a particular reward they are more likely to drop", "only bigger enemies drop scrolls or
  gold", "blast characters who drop AOE spells which trigger when you run over them").
  Small ones, up to 4 tough, leave it loose about a third of the time; a big one has gold, and
  may have its own on a scroll:

  | Kind | Its own | Small, whole | Big ones |
  |---|---|---|---|
  | goblin, sand devil | flame | 34% loose | |
  | skeleton, gargoyle | shield | 34% loose | a gargoyle: 36% gold, 8% a scroll |
  | wraith | freeze | 34% loose | |
  | spider, raven | hearts | 14%, not 8% | |
  | orc, troll, bull | gold | | 80%, or always for the great ones |

  One that goes about alone always has gold, and a scroll one time in three. The great ones
  always have both, if their own is a spell. Gold goes by how tough and what level it was
  (`goldOn`). Out of a lair cleared before there is a quarter of the gold and no scroll. Since 27
  December 2026 there is a quarter of the gold on whatever he has killed before, cleared or not, because
  what gets up again when he falls was paying in full every time ("Yes, quarter the gold"). Gold still
  lying there when he falls comes with him, or he would never have had the whole of it. A
  scroll he cannot read yet is never left.
- **Hearts are as they were** for each kind but spiders and ravens (which had wild spells
  instead): the fights were tuned with them. With everything lying about and gone after, ten
  lairs came out the same as before to within 2 in 100, for five sorts of simulated player.
  Wild spells were one kill in seventeen before this; at one in five in the first version of
  all, with scrolls everywhere, the user found it too easy.
- **How tough a thing is** (`toughness` in `combat.ts`, 1 to 50) is worked out from how many
  bolts it takes and how hard it hits, so a change to either is a change to what is to be had for
  it. Ravens are 1, spiders 2, goblins and sand devils 3, skeletons and wraiths 4, gargoyles 7,
  orcs 10, the trolls 9, 12 and 18, the bull 21, the king 24, the other great ones 25 to 34, and
  the giant 49. It is never shown. What it leaves goes by it, and what killing it teaches. It is
  not its level, which goes by where it lives: see Levels, further down.
- **Life past full** (2026-12-23: "picking up hearts should give you extra life even if you are
  full, up to a level-related limit"). Hearts, and nothing else, take him past a full bar, by up
  to 10% at level 1, 25% at 5, 48% at 11 and 90% from 22 on. It lies on the bar in a
  paler red, with the figure over it. It is lost to blows and not to time; blessings, blue fires
  and a HEAL scroll leave it alone (`Mage.heal` never lowers life), and a fall takes it. At his
  limit a heart is left lying and he is told why. The wyrm's fire burns all of it off at the first
  touch: with 90% more he could outrun it, and nobody is meant to. The six bosses were measured at a plain full
  bar, so somebody who has saved hearts up for one has it easier than that table says.
- **The view goes over the shoulder in a fight.** Straight behind, the mage
  covers the very thing being faced, and its warnings with it.
- **Healing.** Quick on the leyline, indoors and in shelter; slow elsewhere; none
  while hunted. The stones, hermitage, village, pool and starting ground are safe,
  until you shoot from them: that opens them to everyone for fourteen seconds.
- **The wyrm** (`lib/rpg/wyrm.ts`). Friendly until a bolt lands on it. Then it
  rears for three quarters of a second and breathes fire that follows you, does
  not wait between bites and cannot be outrun: dead in about two seconds. Nothing
  hurts it. Its reach is longer than you can run from bolt range, so only a roof
  saves you. It bears no grudge once you have woken.
- **Falling.** You wake at the stone circle, whole, and so is everything else.
  Otherwise the dead return after four minutes, if you are well away.

Tuned against simulated players with a quarter-second reaction or slower. Those who
slide out of the way win nearly every fight; the Burnt King, the hardest, four in
five or better; and circling one way without looking beats none of the great ones. Whether
it is fun is for players.

## Scrolls (built 2026-12-22, made rare 2026-12-24)

Four spells that are used up, in `lib/rpg/spells.ts`. Walk over a scroll to take
it; the key with its number casts it. Asked for: "scrolls are too abundant and too easily
unlocked. fire, the most powerful, should be the last one on the list and last to unlock. start
with armour, then health, then freeze", "higher levels can have more scroll slots", "using
scrolls should be pretty rare at early levels".

| Key | Scroll | From level | Does |
|---|---|---|---|
| 1 | Blue, SHIELD | 1 | Nothing hurts the mage for six seconds |
| 2 | Red, HEAL | 3 | Life and power full |
| 3 | Violet, FREEZE | 4 | Everything within 170 units is held for four seconds, shields down |
| 4 | Red, FLAME | 6 | A ring of fire goes out 120 units, through shields. It does 9 to whatever is right beside the mage and about a third of that at its edge, so he has to let them come (it remembers who it has met: testing only its edge let anyone running inward step over it) |

**He comes to them by level** (`READS_AT`), and is
given one of each new kind. Until then its scrolls do not lie about, nothing leaves one, and its
place on the panel is a blank plate. **He has room for one of each**, two from level 3 and
three from 6 (`ROOM`), and one more with the tinker's deep satchel. It was four kinds by the ninth lair, and three of each from the start.

**There are few of them.** Nine lie at fixed places (`LYING`), the first on the road at the
start, and are back after 45 minutes; what leaves one is above, under What falls; and those
who are magic pay in them. Following the gold mark, `haul.mjs` counted, all told
(by the levels as they were until 25 December 2026, two paces ago; since then it is 20 scrolls, and 15 wild
spells, as the last of a fight leaves none):

| His level | 1-4 | 5-8 | 9-12 | 13-16 | 17-20 | 21 on | All |
|---|---|---|---|---|---|---|---|
| Scrolls before | 13 | 19 | 20 | 12 | 22 | 19 | 106 |
| Scrolls now | 1 | 1 | 5 | 4 | 5 | 6 | 22 |
| Wild spells before | 1 | 0 | 1 | 2 | 1 | 2 | 8 |
| Wild spells now | 4 | 2 | 3 | 4 | 1 | 9 | 23 |

58 of the 106 were what people paid in. A cast that would be wasted is refused and not
spent. A fall takes none of them, now that there is no making them up again, and does not put
back what lay about. The wyrm's fire goes through SHIELD, and FREEZE does not hold it: it was
asked to kill quickly.

A save made before this has its scrolls in the old order, and is read by name
(`Satchel.resume`): he keeps what he can read and has room for at his level.

## Gold (built 2026-12-24)

Asked for: "enemies should drop gold", "gold should be the default" for quests. It is counted on
a tab at the left of the panel, saved, and not lost by a fall. Following the gold mark brings
about 1,900 in at the last count, on 24 December 2026: half from what he kills, mostly late on, and half from errands, which pay
20 and 23 for each of their levels (`wages`). The user's ideas for spending it were
magic items, experience, and being let in to things, the town among them, and asked which should
come first they said magic items. Selling experience would move the pace he goes up at, which
they have approved.

## The tinker (built 2026-12-24)

She has a cart outside the west gate of the town, because the watchman will not let tinkers in;
she says she is a hedge witch, which is how she comes to have magic to sell (the user's rule is that
only magical people do). Being outside the wall she will still be there when the town is
made harder to get into. The first time he has enough for anything he is told of her, once, and the
watchman speaks of her. She is on safe ground (`shelter.ts`).

Six things (`lib/rpg/wares.ts`), each bought once and kept. The first `E` is her piece, and from then on
it opens the list: arrows, `E` to buy, `M` to leave. It says what each does before he pays.

| Thing | Gold | Does |
|---|---|---|
| Otter ring | 60 | deep water does not slow him |
| Lodestone | 100 | gold within 95 comes to him, and hearts when nothing is after him |
| Spell jar | 160 | loose spells last 26 seconds, not 13 |
| Dowsing rod | 220 | scrolls within 900 blink at the edge of the dial |
| Hourglass | 320 | shield and freeze, off a scroll or loose, last half as long again |
| Deep satchel | 500 | room for one more of every scroll |

1,360 for the lot, out of the 1,900 or so that the gold mark brings: the first by level 2, and the last
about level 8. **None of them makes his lightning stronger or a blow lighter**, because the user has
approved the fights as they are, and nothing is sold that is used up, because an extra life for gold would
undo them too. With all six against none, five sorts of simulated player who use only what is loose
won as many of the ordinary fights, with as much life left, and as many of the great ones (each within
1 in 100). Those who go to a great one with every scroll they have room for won as many too: 82, 96 and
90 in 100, where it was 82, 97 and 89. The exception is somebody who has kept only shields: with the
hourglass and the satchel a middling player won 84 where it was 72, and the better two 77 and 98 where it
was 75 and 95. Hearts come to the lodestone only when nothing is after him: drawn in a fight, they were
the whole of what the six did for him in ordinary ones.

What he has bought is kept with what he has taken (`ware-ring` and so on), so a save needs nothing new.

## The lands (built 2026-12-22)

Asked for: "a bigger playable map, with more stuff to do". Three lands lie round the
moor, each its own light, ground and trees. Where they are and what is in them is
all in `lib/rpg/lands.ts`; add a place there first.

| Land | Lies | Ground | Lairs | Stone, and what it gives |
|---|---|---|---|---|
| The Mire | west of x -1715 | black water and willows | hollow, sunken graves, gibbets | Brood Mother: power comes back faster |
| The Fells | north of y 3080, past the keep | snow and firs | barrows, snow camp, watchtower | Fell Giant: blows hurt less |
| The Burnt Land | east of x 2170 | dead wood and molten rock, which burns: about five seconds from whole to dead, and nothing mends in it | raiders, cinder wood, slag pits | Burnt King: the staff charges faster |

- **Room between things** (2026-12-23: "a bit too crammed in ... spaces need to be a bit
  more spread out so you have more feeling of size and not so overwhelmed"). Out of
  doors everything was moved about 1.75 times further apart, and no place was made
  bigger or smaller. The next place is now about ten seconds' glide away, not five and a
  half; no two are within 500 units; from the ways there is one place within 500 on
  average where there were 2.7; and the clear road between lairs went from 5 seconds to 14.
  The woods grow in stands with open glades between (`woodAt` in `world.ts`). Before
  adding a place, find it 600 units of its own. A hint tells him to hold `Shift`.
- **Somebody about** (2026-12-23: "a bit deserted. need a few more packs of enemies (not
  too many) and also the odd random solo tougher enemy"). Eight small lairs stand beside
  the long bare stretches of the ways (`PITCHES` in `lands.ts`: `band`, `southroad`,
  `thicket`, `gallows`, `watchers`, `reeds`, `frost`, `statues`), 115 to 185 off to one
  side, so most can be seen from the way and gone round. They have no name on the map.
- **One stray at a time** (`strays.ts`): a troll, ogre, giant spider, bone knight,
  phantom, living statue or sand devil, by land, bigger than its kind. It is put down at
  random 640 to 1100 off, near a way, never by a lair, shelter or named place, and wanders.
  It says what it is when it sees him (at 180), stays out of lulls and other fights, leaves
  gold and sometimes a scroll, teaches him a quarter of what anything as tough would, and is not saved. It was the whole of it, which
  was a level each early on, for ever, and the user had it cut (2026-12-24). It is as strong as the country it is in,
  whatever he is, and says its level when it sees him if that is a good deal more than his: the user would have
  them "keep you away" from where he is not ready to be. But about the start (country under level 3) there is none
  until he is level 2, and from then on nine in ten of those met there are no more than he is. Before, three in four of those met in the first three minutes were above him ("now
  difficulty is too hard - met a level 4 spider immediately"). The next comes one to two minutes of
  peaceful walking later. Someone who keeps moving nearly always wins; standing still is
  a near thing or worse. Its warning is not broken off by being shot, nor is it pushed far, or
  alone it would never land a blow.
- **How busy that makes it**, by a simulated walker on the ways for an hour: 1.4 fights a
  minute on the crammed map, 0.7 once spread out ("deserted"), 1.2 now, with 36 seconds of
  quiet between them in the middle case and a stray in sight every three or four minutes.
- **Harder to cross** (2026-12-23: "it should be a bit harder to traverse the entire map";
  the user took all six of the ideas offered, the second only in part).
  - **Something lies between the moor and each of the others** (`BORDERS` in `borders.ts`):
    a river to the mire, a river of fire to the burnt land, mountains to the fells and a
    gorge to the desert. Each can be crossed in two places and no others. The first is on the
    trodden way (The Long Bridge, The Fire Bridge, The Pass, The Rock Bridge); the second is
    for whoever goes looking (The Ford, The Black Causeway, The Goat Pass, The Old Arch).
    Lit stones stand in pairs at both ends. Two lairs were moved to them, none added:
    `southroad` to the rock bridge, `watchers` to the long bridge. Rock stops a bolt; water
    and a gorge do not.
  - **The world has an edge**: sea west, east and at the corners, cliffs north, and a
    sandstorm south of y = -2880 that blows him back out.
  - **Running tires him** (`toil.ts`), wherever he does it: six seconds of `Shift` on rough
    ground (the user's figure) and six to get it back, with a small bar beside him while there is
    less than all of it. On a trodden way, on the ley, indoors and by a fire it is eight seconds, and four to get
    back. Run right out, he gets nothing back for two seconds and cannot run until he has half.
    Until 25 December 2026 it cost nothing on a way, indoors or in a fight, and he could run again
    after a second: "you have too much of it and it never runs out anyway". Held down all
    the way, it makes a journey about a sixth longer than it was.
    It does not change the fights: with and without it, ordinary lairs, the great ones and
    getting away all came out within a few in 100, even with `Shift` held all through.
  - **One mild thing to a land, off its ways only**, and never in a fight: deep water in the
    mire (and the ford) takes his pace to 0.6; 26 seconds of snow and the cold begins to take
    his life, never past a quarter; the desert tires him 1.8 times as fast and he does not
    mend in it; the burnt land has its lava, as before.
  - **Three things put an end to it**, each for an errand already there: the innkeeper's
    warm cloak (`road`), the soldier's fireproof boots (`raiders`, for the burnt land's own
    ground, not for lava indoors) and the nomad's cloak of shade (`mouth`). None is needed to
    get anywhere, and nobody has to have one to earn it. They are worked out from the errands
    (`count` in `game.ts`), so an old save has whatever it had earned.
  - **Blue fires are ways to travel.** Coming within 95 of one is enough to know it. At the
    one he wakes at, `E` opens a list of the rest: arrows choose, `E` goes, `M` stays. Not
    with something after him. He wakes at whichever he went to.
  - The compass, the corner map and the gold line all lead to the next crossing, not
    straight at the goal (`routeTo`), and the distance is by that way.
  - An old save that stood where there is now water or rock wakes on the nearest good ground.
- **Three ley-stones** are the long aim. Kill what keeps one, touch it, and it wakes:
  a gem lights on the panel. With all three awake he mends anywhere as he would on
  the leyline.
- **Always one thing to do** (`lib/rpg/goals.ts`): the compass along the top shows his
  bearing, a gold mark for the goal with its name and distance, and red marks for foes.
  A goal stays until it is done or `G` changes it, and then it is whatever is nearest, be it to do, to be
  paid for or to be asked about, as the user wanted. `G` goes round what is on the list and no more. The dial at the bottom right
  (`lib/rpg/dial.ts`) is a small picture of the ground: woods, water, paths and
  buildings, foes in red, the goal in gold on the rim when it is further off. Below ground and up the
  tower it shows the plan of the place instead, lava and all, and the mark and the
  compass point to the next way to take (`toward` in `realms.ts`), not through the wall.
- **Eighteen errands** (`lib/rpg/errands.ts`), asked by people in the world: clear a
  lair, or find something lost and bring it back. It was always a scroll of each
  kind, and "too many" of them, so since 2026-12-24 each says what it `pays`: eight in gold, four
  in life, as far past full as his level lets him, and three (two of the witch's and one of the
  wyrm's) with the best scroll he has room for. The last three give something for good instead. The user's
  rule is gold by default, then healing, and magic only from magical people. Only those who pay
  in life mend him. One done before it is asked for is paid at once.
  **Nobody asks for what is too much for him** (2026-12-24: "you get WAY too [many] missions at the start"):
  there were three to be had at level 1, where twelve people each had one for him, as much as level 21. That was
  still "too easy to come by" (2026-12-25), so now nobody asks until he is a match for it (`mayBeAsked`; from
  level 3 a step more, and from 5 two, or somebody who leaves half the lairs alone runs out of things to do), and he can have only
  one in hand at level 1, two at 2 and 3 and three from 4 (`inHandAt`), not counting what is only to be paid for, or what an older save has him
  asked that is still beyond him.
  Whoever is holding one back has his ordinary talk, and it says at what level to come back, or to finish one first.
- **The reeve's rookery** is the first errand for most, and "far too easy" (2026-12-25): six ravens, dead in 8
  seconds. There are seven now and an old one that they follow, half as big again, with 14 to take and nearly
  twice the blow. Somebody who dodges half the time is 21 seconds at it and has 63% of his life left, not 87%,
  and still always wins; standing still, which always won, now wins one time in three.
  Whoever has something to ask has a gold mark over his head and is gold on the dial; if he owes money it is a coin.
- **The list of missions** (`J`, 2026-12-24: "need a mission list screen"): his own, nearest first and never left out;
  the nearest four people with a new one; the great ones he is up to; and the nearest three lairs for practice
  (`listed` in `goals.ts`). It began at thirty-two things and now begins with one errand and what lairs he is up to. The arrows go down it, `E` puts the
  gold mark on one, `J` or `M` shuts it. It says how far each is, how strong if that is more than he is, who it is
  for, what it pays and which way to go.
- **Waystones** (blue fires) at the stone circle, the first stop in each land, the
  town square, the black tower and the underworld: touch one and that is where he wakes after a fall.
- **Trodden ways** (`TRACKS`), with lit stones beside them, lead from the leyline to
  each land and are kept clear of lairs and solid things.
- **The map** (`lib/rpg/areamap.ts`) is five sheets, one to a land; the arrows turn
  them. A place shows as `?` until he has been there. The list at the side is what there
  is to do on the sheet that is showing, numbered to match its marks. What there is no
  room to list has a plain gold dot, and the last line says how many more there are.
  He is always the pink arrowhead marked `YOU`, never at the edge (2026-12-23: "i cant
  actually tell where i am on this map of which way to go"): the sheet he is on slides
  so that he is at least 330 inside it. Each sheet takes in what lies round its land, and
  marks the crossings with two white strokes. A gold dotted line leads from him to the goal, or to an arrow at the
  edge if it is off the sheet; the rose has the same gold mark, and the side says it in
  words (`GO NORTH WEST`). On a sheet he is not on, a pink arrow at the edge says where he is.

## Saving (built 2026-12-22)

`E` on the map writes the game down, `R` pressed twice there starts again
(`lib/rpg/saved.ts`, kept in the browser under `moor-rpg`). It is refused in the air
and with something after him. It holds what he has done, what he has and where he
stood; a fall wakes him there, unless he has touched a waystone since. What is not
readable as this game's own save is ignored, never half used. Coordinates are saved as
they are, so **the order of the realms must never change**: add new ones at the end.
A save is `v: 2` since the moor was spread out; a `v: 1` made out of doors opens at his
waystone instead of where he stood, and keeps everything else.

## Above and below (built 2026-12-22)

Asked for: "add underworld and add a way to the sky hero heavens", a deity to bring
something to, "a dungeon and a built up area you can walk around", "a high tower, scary
looking", a bigger dragon that gives quests, and "more verticality".

**Rooms are now made of heights** (`chamber.ts`). Every square, eight units across, has
a floor at one height and a ceiling at another, and each screen column walks a ray over
them. A stair is floors that rise; an arch is a low ceiling in a thick wall. This
replaced the flat hall, whose way out was a picture of an arch standing on the floor
("the 3d on this room doesn't work ... they're like 2d stickers"). **No way in or out
may be a picture**: each is an opening he can see through before he takes it. Only the
timber houses still use `interior.ts`.

| Place | Way in | What is there |
|---|---|---|
| The keep | the gate, once its two guards are dead | hall, dais, a stair up through the wall to the roof, an iron door |
| The dungeon | the iron door; its key lies in the hall | guard room, cells, the Gaoler |
| The underworld | the stair behind the Gaoler | one cavern, a river of fire with one bridge, the dead queen and the first coal |
| The black tower | its door, in the dead wood north of the hermit | two floors of stair round a shaft of fire with no rail; on top, its warden and the wyrm's egg |
| The heavens | the stair that lights on the tower's top when its warden falls | islands, the heroes, the sky lord |
| The town | on foot, east of the start: west gate or north gate | a street, a market square, the hall, five people, two errands, a tavern |

- **Where they are.** `realms.ts` puts each a long way east on the moor's own plane, so
  foes, drops and saves work in them untold. Anything that moves asks `footing.ts` where
  it may stand. What is in a place is its `site.ts`; what it is made of is `skins.ts`;
  what is out of its windows is `beyond.ts`.
- **The wyrm** is much bigger than it was (`WYRM` in `wyrm.ts`), and asks two favours: kill the Gaoler, and
  bring back the egg from the black tower. The egg is paid with a scale, and blows hurt
  less for good.
- **The sky lord** wants the first coal back, which the dead queen has. For it he will
  catch the mage when he falls: once, and again after he next wakes or touches a
  waystone.
- **Finding the way up to him** (2026-12-23: "you should be given some indication of how to get
  the related quest"). Four people spoke of the tower and nothing came of it: with no errand
  there, the gold mark led back out of the door from every floor, the heavens included. Now:
  - whoever hears of it (hermit, watchman, child, landlady, seer: `TELL_OF_TOWER`), or comes
    near it, has "FIND WHAT IS UP THE BLACK TOWER" among his goals, and `G` turns to it at once
    when he has just been told. Going in at the door makes it the goal. It is dropped once the
    wyrm has asked for the egg, which is the same climb;
  - with the warden dead the goal is the sky lord, unless he came for the egg;
  - the first time he sets foot in the heavens the goal is the sky lord whatever it was before,
    and he is told that somebody is waiting up the long stair.
- **How hard the six bosses are** (settled 2026-12-23), as the share of fights won with no
  scrolls, counting those fought to an end. "Any" is four kinds of simulated player, 160
  tries each from the same starts; "slow" is the one that reacts slowly, which is nearest
  to a person. "Before" is without what came with the other half (the staff, the charge
  that jumps on, the kinder aim); "with it" is with that and the bosses as they had been.

  | Boss | Any, before | With it | Any, now | Slow, before | With it | Slow, now | Bolts it takes | Blows he can take |
  |---|---|---|---|---|---|---|---|---|
  | The Gaoler | 56% | 94% | 68% | 51% | 82% | 53% | 38 | 4 |
  | The tower's warden | 69% | 82% | 57% | 57% | 99% | 69% | 46 | 5 |
  | The Pale Queen | 65% | 87% | 72% | 78% | 96% | 75% | 51 | 5 |
  | The brood mother | 73% | 87% | 76% | 94% | 98% | 80% | 48 | 4 |
  | The giant | 71% | 88% | 69% | 92% | 96% | 77% | 56 | 3 |
  | The burnt king | 60% | 97% | 66% | 76% | 98% | 70% | 40 | 4 |

  The slow player's average went from 75% to 95% and is 71% now. It is that on average and
  not boss by boss: they were 51 to 94 and are 53 to 80, so the warden is a little easier
  than it first was and the giant and the brood mother harder.

  **What had made them easy**, one thing at a time:
  - *The step into a swing of the staff.* Foes aim at where he is going, and the step threw
    their blows wide; and step after step took him in under a great one's arm, where he
    could circle and not be touched. Somebody who only held `A` and tapped went from
    beating the giant 6 times in 100 to 58. The six now leave the step out of their aim
    (`Quarry.stepX`), and he steps only as near to them as the staff needs (`swingStaff`).
    Taking the step away altogether was tried and was wrong: they stand about 72 off and
    the staff reaches 57, so he swung at nothing.
  - *The staff's damage, and the charge going on from a guard to his master.* Both are
    wanted, so they were met with `life` and `might` in `LAIRS`.

  Warnings, and the moment the aim is fixed, are as they were. Holding `A` still beats the
  Gaoler 39 times in 100 and the queen 52. Ordinary lairs did not change at all: every
  result is the same as it was, and simulated players win nearly all of them.

  To play them again, have the simulated player kept on the tower's top. If it can slide
  down the stair the warden goes home, half the fights never end, and what is left flatters.
  Played again on the joined game with all the later places in it (160 tries each, the slow
  player): Gaoler 55%, warden 69%, queen 80%, brood mother 84%, giant 76%, king 76%.
- **The three under the moor and in the sand** kept the life and strength they had, by the
  slow player, 160 tries each: the bull 99%, the one under the sand 100%, the three trolls
  together 56%. The trolls are three at once and the hardest fight there is. They also leave
  a step into a swing out of their aim, being great ones, and it made no odds to them.
- **Tried and taken out:** a quarter more life for the big ones and half harm from the staff.
  It put the giant at 55% for the slow player, from 93%, and did nothing to the warden.
- **Indoors there is nowhere he can walk to and not walk back from**, and nothing he cannot
  walk to. `Chamber.bars` tests nine points across him, not his four corners: a gap one
  square wide fits between corners, and he used to step into it and drop. That let him
  into the underworld's river, whose bridge began a square too late, and he could not get
  out. A long stride is taken as short ones (`walkIn`) for the same reason: running, he
  could be squeezed into a corner behind a brazier. After changing a place, flood it from
  its way in, a unit at a time, and check both.
- **Seeing over an edge.** A foe on a height can be seen, hit and roused by its head as
  well as its middle (`Fray.clear`). By the middle alone the queen could be looked in the
  eye from her own steps and neither side could touch the other.
- **The town** is drawn by `townface.ts` from `town.ts`. A house facing another way is
  laid out as if it faced south and the eye is turned instead (`turnView`), so one set of
  drawing does for all four.
- **The black tower** is 500 high and seen from most of the moor (`darktower.ts`).
- **Blends.** With everything in one game, a tour of every place, foe and spell asks for
  173 blends, and one byte had room for 123: colours came to depend on the order places
  were visited in. Colour numbers are two bytes now, with room for 341 since the wraith had 29 of its own. At most 158
  colours are on the screen at once. Anything that holds a painted colour must be a
  `Uint16Array`.

## Under the moor, and the desert (built 2026-12-23)

Asked for: "a labyrinth, a huge spacious cavern with 3 trolls, a witch's hovel, a spooky
gulch and a magical chasm, and also a bridge across a culvert of some kind, and cliff
that has a rope", and then "if you head south you should reach the haunted desert, where
devils will try to drag you down and dark fires rage from the sky".

| Place | Way in | What is there |
|---|---|---|
| The gulch | a crack in a crag at the moor's north-west end (`crag.ts`) | a long ravine at night, a stone bridge over a culvert, a stair down beside it, and at the far end a cliff with a rope |
| The labyrinth | the tunnel at the foot of that stair | four quarters each built of something else, the bull in the middle, the silver thread, which opens a short way out |
| The trolls' hall | up the rope | three trolls, their fire and pot and beds, a hole in the roof with the moon in it |
| The chasm | out at the back of the hall | rocks over nothing; three crystals, each putting out a bridge of light to the next; the fallen star; another way out |
| The witch's hovel | its door, out west in the mire | the witch, who asks three things: the trolls, the thread, the star. For the last, shoes: he goes faster |
| The haunted desert | on foot, south of the start | the oasis and the nomad, the great bones, the buried temple, the devil's mouth. The nomad asks three things too; for the last, a cloak: fire hurts less |

- **Devils** come up out of the sand where he stands, after it has boiled, and hold him.
- **Dark fire** (`fury` in `desert.ts`, `storm` in `game.ts`) comes in storms, half a minute
  in every 48 seconds, and over the devil's mouth it never quite stops. Where each will land is
  marked on the ground first. Crossing in a storm costs about a third to six tenths of a
  life a minute. The rolls are seeded, so a test sees the same storm twice.
- **The trodden ways must be walkable.** Two of the desert's ran into the great bones
  and a tent, and were only found by walking them from end to end.
- **A save made inside stone is mended when it is opened** (`unstuck` in `footing.ts`): it
  looks for the nearest spot that can be reached from one of the place's own doors.

## The cliff and the Lamplighter (built 2026-12-23)

South-west of the wyrm, in the dead wood, a cliff stands 200 high with lamps burning on
it. The way up is behind the thickest of the ivy on its south side: a cave, a stair, a
ledge up the outside, and a plateau with a shrine from which the moor he came over is all
in view. Nobody sends him there. It is not on the map until he has come near it, and then
the compass has it too. A stone at the south-east foot says who goes up and how.

- **It is a realm that stands on the moor.** `cliff.ts` is the place and `cliffrock.ts` the
  rock, which the moor uses too: what is seen from below is the same rock at the same
  size (`drawAmong`), and from the top the moor is drawn round it (`Site.over`). The ivy
  over the mouth is `ivy.ts`; it parts when he is close.
- **The Lamplighter is only real in lamplight.** `lamplight.ts` holds the five lamps. Out
  of their light he is `faint`, and nothing goes near him: every way of hitting a foe asks
  that one thing. He puts out all but one when he sees the mage, then goes round after the
  rest, and stands still to do it. A bolt, a charge, the staff, a blast or `E` lights one.
  A bolt sent through him very often lights the lamp behind, which is how it is meant to
  be found out; if not, the panel says so.
- **He is a hat with nobody under it**: two green lights, a beard, a lamp where his ribs
  were, and smoke from there down, violet at the top and green at the foot. The user asked
  for him to be "more spectral" and chose this from three. He is really seen through:
  `mist.ts` keeps a ghost out of the frame and lays it over what is behind it at the very
  end, once inks are colours. Any figure can be one, by giving it a `ghost`; one sort at a
  time. The Spectrum look, which has no colours between, stipples him instead. Out of the
  light a third of him is left, the lamplight brings him out over a few frames, and beaten
  he goes up like the smoke of a wick. None of that touches how the fight plays.
- **What he does.** Swings the pole close to; from further off, lets a snuffer down on
  where the mage is going, three of them once he is half gone. It takes lightning as well
  as life, and puts out a lamp if it lands on one.
- **The lamp that never goes out** is on the altar until he is beaten. From then on
  lightning is gold and a charged strike costs a fifth less (`THRIFT`).
- **How hard he is**, measured as the six were, by simulated players who shoot at a dark
  lamp when he is faint: slow 81%, any 60%, 160 tries each. He is faint a little under a
  third of the time.
- **The treasure leaves the six as hard as they were**: the slow player wins 73% with it
  and without. It was first a saving on every bolt, and that took him to 82%, whether it was
  a fifth or a tenth: tapping spends lightning only a little faster than it comes back, so
  anything off a bolt and it never runs out. A third off a charge took him to 80%.
- **The edge of the top** falls away by more than he will step down. Where it was less he
  could step off on to a notch and not get back.

## The enchanted forest and the treehouses (built 2026-12-23)

Asked for: "do we have an enchanted forest in wraithlight? we need one. and the ability to
go up a ladder up into a series of linked treehouses". There was only the bone wood in the
west, the greenwood in the east and the small grove.

It is at (1290, 2430), north-east of the village, with a way to it from the east road. Oaks,
birches and willows in full leaf, green, rose and gold, stand round an open glade of
bellflowers, toadstools and crystals. No foe comes into it. Over the glade are nine decks and
three houses in six great trees, joined in a ring by rope bridges, with a last bridge up to a
nest over the lot; and a tenth deck, the rook's, that has no bridge and has to be jumped to. `E` at the foot of the ladder climbs it, and `E` at the top comes down.

| Up there | Who |
|---|---|
| The cottage | the weaver |
| The garden | the honey baker |
| The elder tree | the Eldest, who mends him |
| The blue house | the lamplighter |
| The nest | a child, and the furthest view there is |

- **One set of numbers** (`boughs.ts`): where every trunk, deck, house and bridge is. What is
  drawn, what is walked on, what is solid and what throws shade all read it from there.
- **Up and down are one picture.** The decks are drawn as part of the moor from either place
  (`treehouses.ts`, by way of `drawBoughs` in `render.ts`). Up there is a realm of its own
  (`canopy.ts`), which is the same ground moved over: `part` in its `Site.over` says that the moor
  draws it, where the cliff draws itself. So the ladder is climbed out of doors with no cut
  or fade, and he is handed over at the top between one frame and the next.
- **Real shapes.** Trunks, decks, thatch and bridges are worked out for each pixel
  (`solids.ts`), so he can walk round them and look in at a door. Nothing up there is a flat cut-out
  but the plants, the lamps and the people.
- **Trees must not rear up at him.** The user: "i dont like the way the other trees pop up
  towards you as you walk around he platforms". Two causes. From a height the foot of a near
  tree was held at the bottom of the picture (`collectBillboards`), which pushed it up as he
  came nearer and then dropped it 56 rows at once. And some trees stood taller than the decks
  beside them. Now the foot is let go by degrees as he climbs, and `underRail` in `enchanted.ts` keeps
  every tree within 210 of a deck below his eye, so that it goes down out of sight as he comes near.
  Check both by walking the decks a unit at a time: no treetop may go up as he comes nearer.

## Jumping (built 2026-12-23)

Asked for: "need a jump function. should be able to jump over the railing down to the ground.
should be able to jump up onto certain raised levels to gain access to new areas".

`F` jumps. It goes up 25, which is more than a stair and less than any wall, and carries him 51
from a stand or a walk and 91 at a run. The rules of it are `leap.ts`; what there is to come down
on, and what is in the way, is asked of `footing.ts`.

| Only by jumping | How | What is there |
|---|---|---|
| The rook's loft, in the enchanted forest | four giant toadstools behind the elder tree (four more go from the ground up to the first deck, instead of the ladder) | the rook, and a feather: he can run for longer |
| The mason's room, in the gulch | two cut blocks by the east wall, near the mason | his pay, 120 gold (it was a scroll of each kind) |
| The little isle, in the chasm | three stones east of the first crystal | a splinter of the star: his power comes back faster |

The rook, the mason and the child in the nest each say something of where to go.

- **Down is free.** Over any railing, off any bridge, off the cliff and off the keep's roof he
  comes to the ground unhurt: the robe is mostly sail. He is handed over from the high place to
  the moor in the air (`handOver`), always to ground he can walk away from.
- **Where there is no ground** (the chasm, the sky, the tower's fire, the lakes under the keep)
  he is put back where he jumped from, and loses some life for it.
- **It opens nothing that is shut.** On the moor whatever stops a walk stops a jump, so the
  rivers, the gorge and the mountains still have to be gone round. The gulch's walls and the
  cliff's are only to be looked at (`bluff`).
- **It is no dodge.** A foe takes him to be at the height of the floor under him unless he is a
  long way over it. The dodge-dash was not liked, and this is not to be one.
- **The eye must not snap.** Going up and down past the side of a hut or a trunk would have it
  all the way in and all the way out in one frame, so it is eased (`seenFrom` in `game.ts`). It
  must never be late in, or it is inside the wall for a few frames: in the air it looks a tenth of
  a second ahead and sets off early.
- **To check a change to any of it**, flood each place twice, on foot and with jumps. No way out may
  be reached that was not before, and there must be a way back from everywhere he can land. The first time, that found
  the far end of the culvert, a nook behind the Pale Queen's seat and the corners of the crypt.

## Levels (built 2026-12-23)

Two sessions each built levels on the same evening, one of ten for the land and one of fifty
for him, and they were joined into one count, 1 to 50. The rules are in `lib/rpg/levels.ts`,
and nothing in there draws. Asked for: "the way through the mountains should be blocked until
you power up enough", quests and monsters levelled the same way, further off means higher, and
the highest shut until certain quests are done; and then that there should be a
lot more levels: "i have too many quests for a specific level, so that i level up too quickly".

- **What a level is.** Between two of the same level it does nothing: when levels came in,
  504 simulated fights in every lair came out the same as without, blow for blow. A level only
  weighs the difference. Falls, lava, cold and burns have no level.
- **Steps.** The land goes up by ten steps, and the odds are reckoned in those: each step above
  him makes a thing's blows 26% heavier and his 20% weaker, each beneath 15% lighter and 14%
  stronger, and nothing takes more than four fifths of a life at a blow. `STEPS` says what level
  each step is. It is **measured and not chosen**: the level he is at when the gold mark first
  sends him there. Anything that changes what is earned wants it measured again, or a gate can
  come out higher than what there is on his own side of it will take him.
- **How strong things are** goes by how far there is to walk from the start (`levelAt`), so it
  follows the bridges and passes and not the crow. The moor is 1 to 3, the desert 2 and 3,
  the mire 3 to 6, the burnt land 4 to 8 and the fells 6 to 8. What is under a roof has a step of its own (`INDOORS`), and so have a
  few of the great ones (`OWN`). The dead queen, the highest thing there is, is 10.
  There are fewer levels to it now than steps, so two steps next to each other can be the same level.
- **How he climbs**:
  - a kill is worth how tough the thing was, and a quarter of that out of a lair he has cleared
    before (`STALE`), or going back and forth over the moor would be most of it. The same goes for
    one he has killed before in a lair he never finished (`taught` in `game.ts`, and in the save): when he falls they
    all get up again, and until 27 December 2026 they were worth it all every time;
  - an errand is worth a ninth of whatever level he is, early or late, so no heap of them can
    carry him far: nine and nothing else take him from 1 to 2;
  - a level takes 48 to begin with, and 6.4 more each time.
  It was 12 and 1.85, and a third for an errand, until 25 December 2026: "i seem to be levelling up too
  quickly". A level took three things done and now takes about five. Everything that goes by a level was
  moved down with it, so that what he meets, reads and opens comes at the same place in the game as
  before, and every fight between equals is the same fight.
  Two days later, "still levelling up too fast", and it was made half as fast again: 24, 3.2 and a fifth until then. The four
  opening quests had taken him from 1 to 4, and take him to about 2 and a half; the queen was met at 16 and is
  at 10. With whole levels that far apart it is easy to leave him short of the next thing anybody will ask of
  him, so the new `STEPS` were found by following the gold mark all the way through by the game's own rules,
  64 ways over (with more and less killed on the way, in this game and as the 3D page has it): there is
  always something for him to do, every errand gets done, and nothing the mark sends him to is more than a step above him.
  A change to the pace wants all of these moved:
  `STEPS`, `CHARGES_AT`, `LEAPS`, `wages`, `inHandAt` (`levels.ts`), `READS_AT`, `ROOM` (`spells.ts`),
  `KNOWS_HIS_WAY`, `KNOWN_ABOUT` (`levels.ts`), `STURDY`, `STRAYS_FROM`, `STRAYS_IN` (`combat.ts`), `goldOn` (`drops.ts`) and `FULLEST`
  (`mage.ts`); and a row in `PACES`, for what has been saved at the old one.
- **Where that takes him.** Following the gold mark and nothing else, he goes through the
  passes at 7 or 8, up the tower at 9 and down to the queen at 10, and ends at 10 with every errand
  done. **Nothing in the land is above 10**: from there to 50 is for
  somebody who goes on playing, and is room for whatever is built next.
- **What a level gives him**: the odds, how far past full hearts can take him, what is open
  to him, what his lightning can do (charging at 2, leaping from 4: see The mage, above), and which
  scrolls he can read and how many he has room for (see Scrolls). Coming to one does not heal him. With fifty of them it would be a heal every few fights.
- **What is shut** (`GATES`), and it always says why at the door and on the map:

| Way | Opens at | And |
|---|---|---|
| The two passes to the fells | level 6 | he breaks the rocks himself, `E` or a charge |
| The black tower, and the heavens over it | level 6 | the gaoler killed for the wyrm |
| The underworld | level 8 | the wyrm's egg taken to it |

  There is no way round any of them, on foot or by jumping: tried by flooding the whole
  land, and off the edge of everything high. A step is stopped by which side of the heap it
  would end on (`resolveFall` in `rockfall.ts`), so nothing is fast enough to be through it.
  Saving against a shut gate and opening the save again does not get through it either: what
  mends a save made in stone used to put him inside the rocks (`outOfFall` puts him back).
- **Where it shows**, and it is kept small, as the user wanted it "more subtle": `LV` and a number
  at the foot of his picture with a gold line for how far he is to the next, and the same over
  the one foe he is facing. That is green, white or gold by the odds, and on a red plate for what
  is far too much for him. A statue or a sand devil shows none until it is roused, nor the
  Lamplighter in the dark. The compass and the map's list say a level only when it is a good deal
  above him. The map says the levels of each land, and crosses out a pass that is shut.
- **Old saves** had no levels. What they had done is reckoned up into one (`reckon`), and any
  gate they had been past is open (`openBehind`): nobody is shut in or out by the change. One written
  at either of the faster paces has a lower number when it is opened (9 becomes 6, at either change), and everything it could read, do or
  open before (`atThisPace`; `pace` in the save says which it was written at).

## Music and panel (built 2026-12-22, music by place 2026-12-23)

Fourteen tunes. How one is written down is `lib/rpg/notation.ts`, the tunes are
`tunes.ts`, what plays them is `music.ts`, and which is wanted where is `score.ts`.
"The music needs more variation": with three tunes to choose between by hand it was one
tune in practice. So each kind of place has one or two of its own (the moor three) and
goes round them, a fight has another within a second of being noticed, and the great
foes have theirs. It comes back to where it left off four seconds after a fight is over.

`X` turns all sound off and on, and says so. The music is off to begin with (2026-12-23: "turn off the music for now"). `T` goes from none,
to the music that suits the place, to each tune by itself.
The tunes have been measured (clashes, loudness) and not listened to by whoever
wrote them. The Spectrum version has no music.

The control panel is the portrait (`lib/rpg/board.ts`), chosen from four rendered
side by side; a rack of slots, two orbs and a row of hearts were declined. It shows
the mage's face, life and power, the three gems, what he carries, the scrolls he knows
lit in their own colours with key and count, and the dial. The face's frame goes red when he is hit, and his eyes when
he is nearly dead. His life and HEAL are red always (2026-12-23, asked for): the bar used to go from
green to gold to red. The Spectrum version has a panel of its own (`panel.ts`).

## V1 slice (agreed scope)

One open region (moor + woods edge) · rotating camera, free roam · one castle visible
from afar, walkable-to and enterable (a few rooms) · one barrow dungeon · 3 spells
(bolt, light, ward) · 2 enemy types · lifeforce · auto-save · AY title theme + basic
SFX · subtle CRT. Playable end-to-end in ~10 minutes.

**Build order: renderer first** — walking the moor with the rotating camera is the
first milestone, before combat or interiors.

## Deliberately open (owed an options pass each, like the art got)

Title · hero/antagonist names · full spell list & names · enemy roster · final HUD
layout · music direction.

## Technical sketch (implementation may refine, not contradict)

- Indexed 256×192 framebuffer (Uint8 palette indices) drawn per-frame in TS:
  Mode-7 ground-plane scanlines below the horizon, billboard sprites scaled by 1/z
  and painter-sorted, hero composited last before the HUD.
- Post passes over the framebuffer: attribute quantize (per 8×1 strip keep the two
  dominant colours, strays snapped to the nearer survivor in RGB), then present
  scaled with nearest-neighbour + CRT overlay.
- Shading is one mechanism everywhere: a smooth field resolved into two
  *neighbouring* ramp rungs by an ordered dither, so a shaded cell holds exactly
  two colours and survives the clash pass. Distance darkens rather than dithers.
- Deterministic hash-based terrain detail (no per-frame RNG), authored biome/site
  data over it.
- Cast shadows are world-space: static casters (features, masonry boxes) stamp
  their silhouettes into a per-tile mask built once and cached; moving ones are
  tested per ground pixel. The ground pass applies it before the attribute pass,
  so a shadow clash-votes like any other background.
- Sprites authored as string-array bitmaps (one char per pixel, char→colour legend).
