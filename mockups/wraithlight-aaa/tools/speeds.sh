#!/bin/sh
# How long one frame takes in each place, in thousandths of a second; 16 is sixty a second.
# Run it whenever anything all the places share has been changed (shaders, engine.js, play.js), and not only for the
# new place: in December the desert's materials made the inn three times as slow, and it was days before anybody looked.
#   sh tools/speeds.sh [page]        and ONLY="some words" before it for the places with those words in their names
cd "$(dirname "$0")/.." || exit 1; page=${1:-quest.html}; out=$(mktemp -d)
while read -r at name; do
  case "$name" in *"$ONLY"*) ;; *) continue ;; esac
  printf '%-34s ' "$name"; LIMIT=40 node tools/shoot.mjs "file://$PWD/$page?save=0&t=4&bench=frame&ss=0.85&at=$at" "$out/a.png" 1728 1000 | grep -o '"frameMs":[^,}]*\|FAILED.*\|TIMEOUT.*' | head -1 | sed 's/"frameMs"://'
done <<'P'
21,200,0 beside the innkeeper
0,900,0 the south road
0,1500,0 the middle of the moor
0,2050,0 before the keep
425,1130,0 the goblin camp
-415,1440,0 the graves
630,540,0 the rookery
193,-900,3.14 over the bridge
276,-1330,0 the nomad's fire, looking north
276,-1240,3.14 the pool
1030,-1950,3.14 the buried temple
50,-2470,3.14 the devil's mouth
775,150,1.6 the reeve before the gate
20800,60,0 inside the keep, the hall
20455,168,-1.57 the guard room
20262,168,-1.57 the cells
-1572,1270,-1.62 the bridge into the mire
-1950,1130,-0.95 the reedcutter's fire
-2130,1010,-2.3 the way to the hollow
-2592,592,-2.4 the hollow
-2560,470,-0.7 the hollow, from the south
-410,440,-1.6 before the wyrm
-300,470,-1.3 the wyrm from the road
20368,285,0 the passage of bones
20326,592,2.57 the well
20368,640,0 the gaoler's hall
1990,1262,1.45 before the bridge of fire
2110,1284,1.45 on the bridge of fire
2330,1288,1.5 the last soldier
2560,1050,2.4 the burnt land
2745,850,2.3 the raiders' camp
2800,760,1.7 in the raiders' camp
-2262,1470,0 the witch's door
-2170,1500,-32 beside the witch's house
-1260,2560,0 the hill that is split
34384,300,0 in the gorge
34250,648,-90 under the bridge in it
38300,300,45 the bull's hall
38560,200,90 the black quarter of the maze
722,1672,0 the villager's cottage
430,868,0.8 the warden's lookout
3180,1720,38 the burnt fort from the road
3310,1945,0 the burnt king's hall
3400,2070,-160 by the lantern
34384,1180,0.35 before the rope and the fall
36600,140,0 the doorstep of the trolls
36560,500,-0.55 in the trolls' hall
36640,900,0.1 before all they have carried home
36840,925,1.45 the way out at the back
40452,120,0 the first of the rocks
40540,640,-0.7 the wide one
40600,900,-0.2 where the star came down
-128,2925,0.2 the rocks in the pass
-20,3300,-0.05 the lookout, under the lights
225,3990,0.3 the three on the north road
640,4530,0.9 the watchtower
-1225,1800,0 before the black tower
22075,300,0.9 inside it
24080,260,0.35 the second floor of it
26120,130,2.2 the top
26200,110,0 the top, and what sits there
30400,70,0 the sky, from the first island
30352,372,0.4 the heroes, and the long stair
30400,750,0 Lugh
30620,372,1.57 into the sun
28188,200,0.6 the river of fire, from the stair
28360,330,0 the bridge
28420,690,-0.6 the pale queen
-520,800,-0.15 the blue fire at the stones
34410,452,1.4 the mason's room
-120,1690,-0.55 the orc and his two
700,158,1.5 the road to the town
1078,118,1.35 the square
1172,84,0 the tavern and the fountain
1282,2105,0 the enchanted forest, under the ladder
1290,2330,0.6 the middle of the glade
46159,300,0 a bridge in the trees
46110,162,-1.75 the weaver's cottage
46420,520,-2.3 the big deck, looking back
P
rm -r "$out"
