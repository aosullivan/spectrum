/**
 * A program picks its z88dk startup code with `#pragma output startup = N`, but
 * with `-clib=sdcc_iy` zcc only honours the command line. Pass it on, so one C
 * file still says everything about how it is built. 31 is "no console", which
 * gives a game that draws for itself 3K of its program space back.
 */
export function startupArgs(source: string): string[] {
  const m = /^[ \t]*#pragma[ \t]+output[ \t]+startup[ \t]*=[ \t]*(\d{1,2})\b/m.exec(source);
  return m ? [`-startup=${m[1]}`] : [];
}
