// The light on the keep's roof, authored as a string bitmap.

import { K, W } from "@/lib/rpg/palette";
import { sprite } from "@/lib/rpg/screen";

/** An iron fire-basket on the roof, cold and unlit. (17x26) */
export const BEACON = sprite(
  [
    "..W..W..W..W..W..",
    "..W..W..W..W..W..",
    "..WWWWWWWWWWWWW..",
    "..WKKKKKKKKKKKW..",
    "..WKKKKKKKKKKKW..",
    "..WWWWWWWWWWWWW..",
    "..WKKWKKWKKWKKW..",
    "..WWWWWWWWWWWWW..",
    "..WKKWKKWKKWKKW..",
    "..WKKWKKWKKWKKW..",
    "..WWWWWWWWWWWWW..",
    "....W..WKW..W....",
    ".....W.WKW.W.....",
    "......WWKWW......",
    ".......WKW.......",
    ".......WKWW......",
    ".......WKWW......",
    ".......WKW.......",
    ".......WWW.......",
    ".......WKW.......",
    ".......WKW.......",
    "......WWKWW......",
    ".....W.WKW.W.....",
    "....WWWWWWWWW....",
    "....WKKKKKKKW....",
    "....KKKKKKKKK....",
  ],
  { W: W, K: K },
);
