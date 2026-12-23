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
| Input | Keyboard moves (WASD/arrows). `Space` tapped looses a bolt; held, it charges, and letting go strikes; `A` and `D` slide sideways without turning, the left and right arrows always turn, `Shift` goes faster; `Q` keeps facing a foe, with A/D circling it, until an arrow is pressed; `1` to `4` cast scrolls, one of them known at the start; `M` opens the map and the arrows turn its sheets; `G` changes which goal the compass follows. (A dodge-dash on `Shift` was built and taken out the same day: the user did not like it.) The mouse was meant to refine facing, aim and casts; nothing reads it yet. Desktop-first. |
| Sound | **The game's own sound is the sampled bank in the row below.** The Spectrum version's: AY-3-8912-style 3-channel chiptune + SFX, synthesized in WebAudio (128K fiction). Effects and a background for each kind of place were built 2026-12-22 in `lib/rpg/sound.ts` (square waves and noise on the chip's own dividers, sixteen volume steps, fifty changes a second); the game only names what happened and the page plays it. `X` mutes. The mage glides, so moving is one continuous sound that follows her speed, never steps. The Spectrum version has no music. |
| Sixteen-bit look | **The main game** (2026-12-22: the user asked for look, feel and sound "more SNES like", played it, and chose it). `B` flips to the Spectrum's picture and sound and back. Still 256x192 and still painted in inks: `sixteen.ts` blends the stipple into tones when the frame is shown, adds lamplight, a sky graded line by line and glass windows. `hall.ts` gives the keep and tower lit stone. `sampled.ts` is a second set of sounds (soft looped waves, no chip buzz), and only effects go to the echo, never backgrounds. `voices.ts` gives each kind of foe a call, a cry of attack, of pain and of death, for both sets of sounds; they are heard from the side and distance they come from, and only when something happens, so a lair at rest is silent. `V`, the coarse-shading comparison, works only in the Spectrum version. It has 255 colour places and `mixInk` takes a new one for every blend it has not made before, for good; when none are left, blends quietly come out flat. A long session used to run out, so the sky now takes one place, recoloured on every line, and about 9 stay spare after every room, foe and spell and 360 random views, day and night (`mixesUsed`): count again before adding a ramp. Anything that caches a sprite must cache it per look, or `B` puts one machine's inks on the other. |
| Colour | **Green land, violet heather, grey stone** (2026-12-22: the user called the background "very grey, very sort of reddish brown"). In the sixteen-bit game each region has a `FAIR_*` table: green moor, straw west, teal mire, russet burnt land, each under a sky running from blue to gold. The fells keep their snow. `meadow.ts` then changes what the light falls on and never how light it is: heather, lush grass in the hollows, bare earth on the ways, drifts of flowers close to hand, and air toward the far hills. Bark and thatch have a timber ramp of their own, and some trees are gold or in blossom. The Spectrum version keeps its brown. For the sixteen-bit game this ends the older rule, in the rows above, that green marks growth and never ground. |
| Standing stones | **Real arches, in grey** (2026-12-22, asked for). `ARCHES` in `world.ts` lists eleven, each two posts and a lintel with its own bearing. `stones.ts` traces them per pixel; only the posts are solid, so he walks between them. |
| The mage | **A blue wizard in a drooping pointed hat** (chosen 2026-12-22 from three rendered outfits; a red hood and a white mage were turned down). White hair, gold hems, a satchel, a staff with a stone in its head. Drawn in `hero.ts`; his fourteen colours are his own, in `sixteen.ts`, so he looks the same in every land. |
| Saves | Auto-save at safe moments + named slots, in localStorage. |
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
  (x -490 to -190, y 190 to 370), or a stray bolt wakes it: the rookery was there
  first, and was moved.
- **One lair at a time, and quiet after it.** While one is fighting, and for 24
  seconds after its last falls (12 if they gave up), others stay asleep and back
  away; only walking right on to them or shooting them changes that. It was asked for:
  "too many baddies, there's no respite". Simulated wandering went from a middling
  rest of 4 seconds between fights to about 23.
- **The mage.** Sliding starts and turns about at once; it is the whole of the
  defence. Bolts drain a power bar that refills. Holding `Space` charges for up to
  3.4 seconds and letting go strikes as chain lightning: it leaps from the first thing
  hit to the nearest not yet hit, further the fuller the charge, and at full reaches
  nearly everyone in the fight. It keeps to those already fighting and the lair it struck.
  A full charge takes half the bar. With the bar empty it still gathers, at half
  pace (`DRY` in `mage.ts`): when it stopped dead there, long fights ground to a halt. He moves slower
  while charging, and a blow jars half of it out. (Asked for in place of pouring
  lightning while held, which had replaced an earlier charged bolt.)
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
  and is weaker than its scroll. Barrels go up when lightning or fire finds them,
  set off their neighbours, and leave the same. Nothing a wild flame kills leaves
  another, or one would pay for the next for ever.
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

## Scrolls (built 2026-12-22)

Four spells that are used up, in `lib/rpg/spells.ts`. Walk over a scroll to take
it, three of a colour at most; the key with its number casts it.

**Only BLAST is known at the start.** SHIELD comes after two different lairs are
cleared, FREEZE after five and HEAL after nine (`LEARNT_AT`): four keys at once were
hard to remember. Until then its scrolls do not lie about, nothing drops it, and its
place on the panel is a blank plate. Each scroll and slot shows a picture of what it
does (`lib/rpg/icons.ts`): a flame, a shield, a snowflake, a green cross.

| Key | Scroll | Does |
|---|---|---|
| 1 | Red, BLAST | A ring of fire goes out 155 units and kills anything ordinary it meets, shields or not (it remembers who it has met: testing only its edge let anyone running inward step over it) |
| 2 | Blue, SHIELD | Nothing hurts the mage for six seconds |
| 3 | Violet, FREEZE | Everything within 330 units is held for five seconds, shields down |
| 4 | Green, HEAL | Life and power full |

Twenty-one lie at fixed places (`LYING`), the first on the road at the start; the last
of each lair to fall leaves one (`LEFT_BY`), red from the camp, the henge and the towers. A cast that
would be wasted is refused and not spent. Falling loses the ones carried and puts
the rest back. The wyrm's fire goes through SHIELD, and FREEZE does not hold it: it
was asked to kill quickly.

## The lands (built 2026-12-22)

Asked for: "a bigger playable map, with more stuff to do". Three lands lie round the
moor, each its own light, ground and trees. Where they are and what is in them is
all in `lib/rpg/lands.ts`; add a place there first.

| Land | Lies | Ground | Lairs | Stone, and what it gives |
|---|---|---|---|---|
| The Mire | west of x -980 | black water and willows | hollow, sunken graves, gibbets | Brood Mother: power comes back faster |
| The Fells | north of y 1760, past the keep | snow and firs | barrows, snow camp, watchtower | Fell Giant: blows hurt less |
| The Burnt Land | east of x 1240 | dead wood and molten rock, which burns: about five seconds from whole to dead, and nothing mends in it | raiders, cinder wood, slag pits | Burnt King: the staff charges faster |

- **Three ley-stones** are the long aim. Kill what keeps one, touch it, and it wakes:
  a gem lights on the panel. With all three awake he mends anywhere as he would on
  the leyline.
- **Always one thing to do** (`lib/rpg/goals.ts`): the compass along the top shows his
  bearing, a gold mark for the goal with its name and distance, and red marks for foes.
  A goal stays until it is done or `G` changes it. The dial at the bottom right
  (`lib/rpg/dial.ts`) is a small picture of the ground: woods, water, paths and
  buildings, foes in red, the goal in gold on the rim when it is further off.
- **Seven errands** (`lib/rpg/errands.ts`), asked by people in the world: clear a
  lair, or find a lost lantern, bell or horn. Each is paid with a full satchel, life
  and power. One done before it is asked for is paid at once.
- **Waystones** (blue fires) at the stone circle and the first stop in each land:
  touch one and that is where he wakes after a fall.
- **Trodden ways** (`TRACKS`), with lit stones beside them, lead from the leyline to
  each land and are kept clear of lairs and solid things.
- **The map** (`lib/rpg/areamap.ts`) is four sheets, one to a land. A place shows as
  `?` until he has been there. The list at the side is what there is to do, numbered
  to match the marks on the sheet.

Not saved: like everything else in the game, it starts afresh with the page.

## Music and panel (built 2026-12-22)

Three tunes in `lib/rpg/music.ts`, made in the browser in small steps and looped:
The Long Moor, Ride for the Keep, Ley Lights. `T` goes round them and off, until
one is chosen. The Spectrum version has no music.

The control panel is the portrait (`lib/rpg/board.ts`), chosen from four rendered
side by side; a rack of slots, two orbs and a row of hearts were declined. It shows
the mage's face, life and power, the three gems, what he carries, the scrolls he knows
lit in their own colours with key and count, and the dial. The face's frame goes red when he is hit, and his eyes when
he is nearly dead. The Spectrum version has a panel of its own (`panel.ts`).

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
