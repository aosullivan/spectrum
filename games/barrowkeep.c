/*
 * BARROWKEEP - a flick-screen maze for the 128K Spectrum.
 *
 * Four quarters of a crown to find in 64 rooms and carry to the high seat, which
 * is not empty. The sword shoves the living and never kills; only the dead, and
 * their king, can be laid to rest. People, gods, puzzles and what they say are
 * data (scripts/barrowkeep-v4/story.mjs), run by one routine, use_spot(). The art is generated from the
 * mockups themselves (scripts/barrowkeep-v4/export.mjs), so what boots here is
 * the drawing that was approved, cell for cell.
 *
 * Drawing, music, the interrupt and the stack all live below 0xC000. That is what
 * lets the 128's spare banks be switched in above it at any moment, music playing.
 * The rest of the program is itself in one of them: see "everything else" below,
 * and docs/barrowkeep-design.md.
 */

/* No console: the game draws for itself, and this gives back 3K of program space. */
#pragma output startup = 31
#pragma output CLIB_STDIO_HEAP_SIZE = 0   /* no files here: 256 bytes back */

#include <stdint.h>
#include <z80.h>
#include <intrinsic.h>
#include <string.h>
#include <im2.h>

/* --- the sound chip ---------------------------------------------------- */
/* Register select and data are two different ports on the 128's AY. */
#define AY_SELECT 0xfffd
#define AY_WRITE  0xbffd

#define AY_A_FINE   0
#define AY_A_COARSE 1
#define AY_B_FINE   2
#define AY_B_COARSE 3
#define AY_C_FINE   4
#define AY_NOISE    6
#define AY_MIXER    7
#define AY_VOL_A    8
#define AY_VOL_B    9
#define AY_VOL_C    10

/* Tone on all three channels, noise on none. A set bit disables. */
#define MIXER_TONE_ONLY 0x38
#define MIXER_NOISE_C   0x18

static void ay(uint8_t reg, uint8_t val) {
    z80_outp(AY_SELECT, reg);
    z80_outp(AY_WRITE, val);
}

static void ay_word(uint8_t reg, uint16_t period) {
    ay(reg, (uint8_t)(period & 0xff));
    ay(reg + 1, (uint8_t)(period >> 8));
}

/* --- the tune ----------------------------------------------------------- */
/*
 * Periods for the 128's 1.7734MHz AY: period = 110838 / frequency. D dorian,
 * which is what makes it read as medieval rather than merely old. Channel C is
 * reserved for effects.
 *
 * The score is background: phrases with rests in them, each eight beats of four
 * units, chained by a song into two minutes that do not repeat. A phrase is
 * note,length pairs adding up to PHRASE_UNITS, and four bass notes under it.
 */
#define UNIT_FRAMES  9
#define PHRASE_UNITS 32
#define LEAD_PEAK    9
#define BASS_PEAK    7

enum { R, D3, E3, F3, G3, A3, B3, C4, D4, E4, F4, G4, A4, B4, C5, D5 };
static const uint16_t NOTE[16] = {
    0, 755, 673, 635, 566, 504, 449, 424, 377, 336, 317, 283, 252, 224, 212, 189,
};
enum { BR, BC, BD, BF, BG, BA };
static const uint16_t BASS[6] = { 0, 1695, 1510, 1270, 1131, 1008 };

/* PHRASES BEGIN - read by scripts/verify-barrowkeep.mjs */
static const uint8_t PH0[]  = { D4,6, E4,2, F4,4, E4,4, D4,6, C4,2, D4,4, R,4 };
static const uint8_t PH1[]  = { A4,6, G4,2, F4,4, G4,4, E4,8, R,8 };
static const uint8_t PH2[]  = { F4,4, E4,2, D4,2, C4,4, A3,4, D4,10, R,6 };
static const uint8_t PH3[]  = { A4,4, C5,4, B4,6, A4,2, G4,4, A4,8, R,4 };
static const uint8_t PH4[]  = { D5,6, C5,2, A4,4, G4,4, F4,2, G4,2, A4,8, R,4 };
static const uint8_t PH5[]  = { R,4, A3,4, C4,4, D4,4, R,4, D4,2, C4,2, A3,8 };
static const uint8_t PH6[]  = { G3,6, A3,2, B3,4, A3,4, G3,4, E3,4, R,8 };
static const uint8_t PH7[]  = { D4,2, A3,2, D4,2, F4,2, E4,2, C4,2, E4,2, G4,2, F4,2, D4,2, F4,2, A4,2, G4,4, R,4 };
static const uint8_t PH8[]  = { R,16, A4,2, G4,2, A4,6, R,6 };
static const uint8_t PH9[]  = { E4,4, F4,4, G4,4, E4,4, A3,6, C4,2, D4,4, R,4 };
static const uint8_t PH10[] = { F4,3, E4,1, D4,4, E4,3, D4,1, C4,4, D4,12, R,4 };
static const uint8_t PH11[] = { R,32 };
/* the stalker's: a semitone, creeping */
static const uint8_t PH12[] = { E3,2, F3,2, E3,4, R,4, E3,2, F3,2, D3,8, R,8 };
static const uint8_t PH13[] = { A3,2, R,2, A3,2, R,2, G3,2, R,2, F3,4, E3,8, R,8 };
/* indoors: longer notes, lower down */
static const uint8_t PH14[] = { A3,8, D4,4, E4,4, F4,8, E4,4, R,4 };
static const uint8_t PH15[] = { D4,4, C4,4, B3,8, A3,8, R,8 };
static const uint8_t PH16[] = { A4,2, E4,2, A4,4, G4,2, D4,2, G4,4, F4,6, E4,2, D4,4, R,4 };
/* the king's: all fists */
static const uint8_t PH17[] = { D3,2, D3,2, F3,2, E3,2, D3,2, D3,2, G3,2, F3,2, D3,2, D3,2, A3,2, G3,2, F3,2, E3,2, D3,4 };
/* PHRASES END */
#define PHRASE_COUNT 18
static const uint8_t * const PHRASES[PHRASE_COUNT] = {
    PH0, PH1, PH2, PH3, PH4, PH5, PH6, PH7, PH8, PH9, PH10, PH11, PH12, PH13, PH14, PH15, PH16, PH17,
};
static const uint8_t PHRASE_BASS[PHRASE_COUNT * 4] = {
    BD, BD, BG, BD,   BF, BD, BA, BR,   BD, BF, BD, BR,   BF, BG, BD, BR,
    BD, BF, BD, BA,   BD, BF, BG, BD,   BG, BG, BC, BR,   BD, BC, BD, BG,
    BD, BR, BD, BR,   BA, BC, BF, BD,   BD, BA, BD, BR,   BD, BR, BA, BR,
    BD, BD, BC, BD,   BD, BC, BD, BC,   BD, BA, BD, BA,   BG, BR, BA, BR,
    BA, BC, BF, BD,   BD, BC, BD, BG,
};

#define SONG_END 255
/* The title states the tune; the grounds leave most of it out. */
static const uint8_t SONG_TITLE[] = { 0, 1, 0, 2, 3, 1, 9, 10, 8, SONG_END };
static const uint8_t SONG_GROUNDS[] = {
    5, 8, 0, 2, 11, 6, 9, 11, 3, 10, 8, 7, 1, 5, 11, 4, 2, 6, 8, 9, 10, 11, SONG_END,
};

static const uint8_t SONG_CASTLE[] = {
    14, 15, 11, 9, 14, 16, 11, 6, 15, 10, 11, 3, 16, 2, 11, 5, 14, 9, 15, 11, SONG_END,
};
static const uint8_t SONG_STALKER[] = { 12, 12, 13, SONG_END };
static const uint8_t SONG_KING[] = { 17, 17, 13, 17, SONG_END };

/* Set by the main loop; 0 is carry on. The stalker cuts in on whichever is
 * playing, which picks up again where it was left. */
#define TUNE_TITLE   1
#define TUNE_GROUNDS 2
#define TUNE_STALKER 3
#define TUNE_RESUME  4
#define TUNE_CASTLE  5
#define TUNE_KING    6
volatile uint8_t song_request;
uint8_t phrase, lead_note, lead_vol, bass_vol;      /* exported for the harness */
static const uint8_t *song, *song_at, *song_left, *song_left_at, *lead_at;
static uint8_t unit_frames;
static uint8_t unit_frame, unit, lead_left, lead_age, lead_long, bass_age, bass_note;

/* Exported so the headless harness can assert the program is actually running. */
volatile uint16_t tick_count;

static void music_start(void) {
    ay(AY_MIXER, MIXER_TONE_ONLY);
    ay(AY_VOL_A, 0);
    ay(AY_VOL_B, 0);
    ay(AY_VOL_C, 0);
    song_request = TUNE_TITLE;
}

/*
 * The main loop never writes the AY itself: a register select it made could be
 * cut in half by the interrupt. It leaves a request here instead.
 */
volatile uint8_t sfx_request;
uint8_t sfx_kind, sfx_left;             /* exported for the harness */
static uint8_t sfx_age, sfx_fade, sfx_vol, sfx_wobble, sfx_next;
static uint16_t sfx_period, sfx_slide;

/* One player for every effect; the numbers are scripts/barrowkeep-v4/sounds.mjs. */
#define sounds ((uint8_t *)0x7a00)
static void sfx_start(uint8_t k) {
    const uint8_t *s = sounds + (uint16_t)k * 10;
    sfx_kind = k;
    sfx_left = s[0]; sfx_vol = s[1]; sfx_fade = s[2];
    sfx_period = s[3] | ((uint16_t)s[4] << 8);
    sfx_slide = s[5] | ((uint16_t)s[6] << 8);
    sfx_wobble = s[7]; sfx_next = s[9]; sfx_age = 0;
    /* noise joins the tone on C when the loudness has its top bit up */
    if (sfx_vol & 128) { sfx_vol &= 15; ay(AY_NOISE, s[8]); ay(AY_MIXER, MIXER_NOISE_C); }
    else ay(AY_MIXER, MIXER_TONE_ONLY);
}
static void sfx_tick(void) {
    uint16_t p;
    uint8_t k = sfx_request;
    if (k) { sfx_request = 0; sfx_start(k); }
    if (sfx_left == 0) return;
    sfx_left--;
    if (sfx_left == 0) {
        if (sfx_next) { sfx_start(sfx_next); return; }
        ay(AY_VOL_C, 0); ay(AY_MIXER, MIXER_TONE_ONLY);
        return;
    }
    p = sfx_period;
    if (sfx_age & 2) p += (uint16_t)sfx_wobble << 2;
    ay_word(AY_C_FINE, p);
    ay(AY_VOL_C, sfx_vol);
    sfx_period += sfx_slide;
    sfx_age++;
    if (sfx_fade != 255 && sfx_vol && (sfx_age & sfx_fade) == 0) sfx_vol--;
}

/* Read the next phrase of the song, going round at the end. */
static void next_phrase(void) {
    uint8_t p = *song_at;
    if (p == SONG_END) { song_at = song; p = *song_at; }
    song_at++;
    phrase = p;
    lead_at = PHRASES[p];
    lead_left = 0;
    unit = 0;
}

static void music_tick(void) {
    uint8_t n;
    uint16_t period;

    n = song_request;
    if (n) {
        song_request = 0;
        if (n == TUNE_STALKER) { song_left = song; song_left_at = song_at; }
        song = n == TUNE_TITLE ? SONG_TITLE : n == TUNE_STALKER ? SONG_STALKER : n == TUNE_CASTLE ? SONG_CASTLE : n == TUNE_KING ? SONG_KING : SONG_GROUNDS;
        song_at = song;
        if (n == TUNE_RESUME) { song = song_left; song_at = song_left_at; }
        unit_frames = n == TUNE_STALKER ? 6 : n == TUNE_KING ? 5 : UNIT_FRAMES;      /* a quicker pulse */
        unit_frame = 0;
        next_phrase();
    }

    if (unit_frame == 0) {
        if (unit == PHRASE_UNITS) next_phrase();
        if (lead_left == 0) {
            n = *lead_at++;
            lead_left = *lead_at++;
            lead_note = n;
            lead_age = 0;
            lead_long = lead_left > 3;
            if (n) { period = NOTE[n]; ay_word(AY_A_FINE, period); }
        }
        if ((unit & 7) == 0) {
            n = PHRASE_BASS[(uint8_t)(phrase << 2) + (unit >> 3)];
            bass_note = n;
            bass_age = 0;
            if (n) { period = BASS[n]; ay_word(AY_B_FINE, period); }
        }
        lead_left--;
        unit++;
    }
    if (++unit_frame == unit_frames) unit_frame = 0;

    /* A soft finger, not a hammer: two frames in, then a slow fall. A rest lets
     * the last note die away instead of cutting it. */
    if (lead_note == R) {
        if (lead_vol && (lead_age & 3) == 3) lead_vol--;
    } else if (lead_age < 3) {
        lead_vol = LEAD_PEAK - 2 + lead_age;
    } else if ((lead_age & 7) == 7 && lead_vol > 4) {
        lead_vol--;
    }
    /* Long notes waver a hair once they have settled. */
    if (lead_long && lead_note != R && lead_age > 20 && (lead_age & 3) == 0) {
        period = NOTE[lead_note];
        if (lead_age & 4) period++;
        ay_word(AY_A_FINE, period);
    }
    if (lead_age != 255) lead_age++;

    /* The bass swells and sinks, so it never becomes a hum. */
    if (bass_note == BR) {
        if (bass_vol && (bass_age & 7) == 7) bass_vol--;
    } else if (bass_age < 24) {
        if ((bass_age & 3) == 0 && bass_vol < BASS_PEAK) bass_vol++;
    } else if ((bass_age & 15) == 15 && bass_vol > 3) {
        bass_vol--;
    }
    if (bass_age != 255) bass_age++;

    ay(AY_VOL_A, lead_vol);
    ay(AY_VOL_B, bass_vol);
}

/* --- the screen --------------------------------------------------------- */
#define ATTRS ((uint8_t *)0x5800)
/* The 48K ROM's character set, biased so indexing by ASCII lands on the glyph. */
#define ROM_FONT ((const uint8_t *)(0x3d00 - 32 * 8))

#define INK_WHITE   7
#define INK_YELLOW  6
#define INK_CYAN    5
#define INK_MAGENTA 3
#define BRIGHT      0x40

/* --- the 50Hz interrupt -------------------------------------------------
 *
 * The ROM's own IM1 handler is unusable here: -clib=sdcc_iy hands IY to the
 * compiler, and the ROM's keyboard scan addresses its system variables through
 * IY, so letting it run scribbles over memory. z88dk therefore starts with
 * interrupts disabled — which is why a bare HALT hangs forever.
 *
 * So the game runs its own IM2. The table is 257 bytes of 0xBD at 0xBE00, so
 * whatever the bus puts on the data lines the vector reads 0xBDBD, where a JP
 * to the handler sits. The program stops short of that (the build checks), and
 * the stack has the 255 bytes above the table.
 */
#define IM2_TABLE  0xbe00
#define IM2_FILL   0xbd
#define IM2_VECTOR 0xbdbd
#define STACK_TOP  0xc000

volatile uint8_t on_title;

/* The title breathes so a still frame can be told from a hung machine. */
static void pulse_title(void) {
    static const uint8_t CYCLE[4] = {
        INK_YELLOW | BRIGHT, INK_WHITE | BRIGHT, INK_YELLOW | BRIGHT, INK_YELLOW,
    };
    uint8_t attr = CYCLE[(tick_count >> 4) & 3];
    uint8_t col;
    for (col = 11; col < 21; col++) ATTRS[9 * 32 + col] = attr;
}

uint8_t paused;                          /* 1 as he asks for quiet, 2 once there is */
IM2_DEFINE_ISR(frame_isr)
{
    tick_count++;
    if (paused) { if (paused == 1) { paused = 2; ay(AY_VOL_A, 0); ay(AY_VOL_B, 0); ay(AY_VOL_C, 0); } }
    else { music_tick(); sfx_tick(); }
    if (on_title) pulse_title();
}

static void install_im2(void) {
    uint8_t *table = (uint8_t *)IM2_TABLE;
    uint8_t *vector = (uint8_t *)IM2_VECTOR;
    uint16_t isr = (uint16_t)frame_isr;
    uint16_t i;

    for (i = 0; i < 257; i++) table[i] = IM2_FILL;
    vector[0] = 0xc3;                       /* JP frame_isr */
    vector[1] = (uint8_t)(isr & 0xff);
    vector[2] = (uint8_t)(isr >> 8);

    __asm__("\tld\ta,0xbe\n\tld\ti,a\n\tim\t2\n");
}

/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */
#define ROOM_COUNT 64
#define ROOM_EXIT here[0]
#define ROOM_BANK here[4]
#define ROOM_INDEX here[5]
#define ROOM_HEAD here[6]
#define ROOM_REGION here[7]
#define ROOM_NORTH here[8]
#define ROOM_FLAME_CX here[9]
#define ROOM_FLAME_CY here[10]
#define ROOM_PRIZE here[11]
#define ROOM_PRIZE_CX here[12]
#define ROOM_PRIZE_CY here[13]
#define ROOM_PRIZE_FLAG here[14]
#define ROOM_PRIZE_WHEN here[15]
#define ROOM_SHUT here[16]
#define ROOM_FOE here[17]
#define ROOM_SPOTS here[18]
#define ROOM_SPOT_COUNT here[19]
#define ROOM_GUARD here[20]
#define ROOM_GUARD_X here[21]
#define ROOM_GUARD_Y here[22]
#define ROOM_GUARD_TO here[23]
#define ROOM_FRIEND here[24]
#define ROOM_FRIEND_X here[25]
#define ROOM_FRIEND_Y here[26]
#define ROOM_WAYS here[27]
static const uint8_t TINT_HERO[160] = { 66, 71, 71, 71, 66, 71, 71, 71, 66, 69, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 69, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 69, 69, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 66, 71, 71, 66, 66, 71, 71, 66, 66, 69, 71, 66, 66, 71, 71, 66, 66, 71, 71, 71, 71, 66, 66, 71, 71, 66, 66, 71, 69, 66, 66, 71, 71, 66, 66, 71, 71, 66, 66, 71, 71, 66, 66, 71, 71, 66, 66, 71, 69, 66, 66, 71, 71, 66, 66, 71, 71, 66, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 69, 69, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 71, 66, 71, 71, 69, 66, 71, 71, 71, 66, 71, 71, 71, 66 };
static const uint8_t TINT_HERO_SWING[200] = { 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 69, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 69, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 69, 69, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 69, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 69, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 69, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 66, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 69, 69, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66, 71, 71, 71, 69, 66, 71, 71, 71, 71, 66, 71, 71, 71, 71, 66 };
static const uint8_t TINT_BOAR[120] = { 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 6, 6, 6, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66 };
static const uint8_t TINT_HOUND[120] = { 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66 };
static const uint8_t TINT_WOLF[120] = { 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 71, 71, 71, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69, 69 };
static const uint8_t TINT_CROW[120] = { 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 69, 69, 69, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67, 67 };
static const uint8_t TINT_BAT[120] = { 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 67, 67, 67, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66 };
static const uint8_t TINT_GUARD[160] = { 5, 69, 71, 71, 7, 71, 71, 71, 70, 66, 66, 66, 6, 70, 70, 70, 6, 70, 70, 70, 5, 69, 71, 71, 7, 71, 71, 71, 70, 66, 66, 66, 6, 70, 70, 70, 6, 70, 70, 70, 5, 5, 69, 71, 7, 7, 71, 71, 70, 70, 66, 66, 6, 6, 70, 70, 6, 6, 70, 70, 5, 5, 69, 71, 7, 7, 71, 71, 70, 70, 66, 66, 6, 6, 70, 70, 6, 6, 70, 70, 71, 69, 5, 5, 71, 71, 7, 7, 66, 66, 70, 70, 70, 70, 6, 6, 70, 70, 6, 6, 71, 69, 5, 5, 71, 71, 7, 7, 66, 66, 70, 70, 70, 70, 6, 6, 70, 70, 6, 6, 71, 69, 5, 5, 71, 71, 7, 7, 66, 66, 70, 70, 70, 70, 6, 6, 70, 70, 6, 6, 71, 71, 69, 5, 71, 71, 71, 7, 66, 66, 66, 70, 70, 70, 70, 6, 70, 70, 70, 6 };
static const uint8_t TINT_BONES[160] = { 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 7, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7, 71, 71, 71, 7 };
static const uint8_t TINT_MAGE[160] = { 0, 0, 0, 0, 7, 71, 71, 71, 71, 65, 71, 71, 1, 65, 65, 65, 1, 65, 65, 65, 0, 0, 0, 0, 7, 71, 71, 71, 71, 65, 71, 71, 1, 65, 65, 65, 1, 65, 65, 65, 0, 0, 0, 0, 7, 7, 71, 71, 71, 71, 65, 71, 1, 1, 65, 65, 1, 1, 65, 65, 0, 0, 0, 0, 7, 7, 71, 71, 71, 71, 65, 71, 1, 1, 65, 65, 1, 1, 65, 65, 0, 0, 0, 0, 71, 71, 7, 7, 71, 65, 71, 71, 65, 65, 1, 1, 65, 65, 1, 1, 0, 0, 0, 0, 71, 71, 7, 7, 71, 65, 71, 71, 65, 65, 1, 1, 65, 65, 1, 1, 0, 0, 0, 0, 71, 71, 7, 7, 71, 65, 71, 71, 65, 65, 1, 1, 65, 65, 1, 1, 0, 0, 0, 0, 71, 71, 71, 7, 71, 71, 65, 71, 65, 65, 65, 1, 65, 65, 65, 1 };
static const uint8_t TINT_STALKER[160] = { 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 3, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3, 67, 67, 67, 3 };
static const uint8_t TINT_WREN[160] = { 4, 68, 68, 68, 70, 70, 70, 70, 4, 68, 68, 68, 6, 70, 70, 70, 6, 70, 70, 70, 4, 68, 68, 68, 70, 70, 70, 70, 4, 68, 68, 68, 6, 70, 70, 70, 6, 70, 70, 70, 4, 4, 68, 68, 70, 70, 70, 70, 4, 4, 68, 68, 6, 6, 70, 70, 6, 6, 70, 70, 4, 4, 68, 68, 70, 70, 70, 70, 4, 4, 68, 68, 6, 6, 70, 70, 6, 6, 70, 70, 68, 68, 4, 4, 70, 70, 70, 70, 68, 68, 4, 4, 70, 70, 6, 6, 70, 70, 6, 6, 68, 68, 4, 4, 70, 70, 70, 70, 68, 68, 4, 4, 70, 70, 6, 6, 70, 70, 6, 6, 68, 68, 4, 4, 70, 70, 70, 70, 68, 68, 4, 4, 70, 70, 6, 6, 70, 70, 6, 6, 68, 68, 68, 4, 70, 70, 70, 70, 68, 68, 68, 4, 70, 70, 70, 6, 70, 70, 70, 6 };
static const uint8_t TINT_BRAN[160] = { 71, 71, 71, 71, 71, 71, 71, 71, 71, 69, 66, 66, 6, 6, 66, 66, 6, 6, 66, 66, 71, 71, 71, 71, 71, 71, 71, 71, 71, 69, 66, 66, 6, 6, 66, 66, 6, 6, 66, 66, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 69, 66, 6, 6, 6, 66, 6, 6, 6, 66, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 69, 66, 6, 6, 6, 66, 6, 6, 6, 66, 71, 71, 71, 71, 71, 71, 71, 71, 66, 69, 71, 71, 66, 6, 6, 6, 66, 6, 6, 6, 71, 71, 71, 71, 71, 71, 71, 71, 66, 69, 71, 71, 66, 6, 6, 6, 66, 6, 6, 6, 71, 71, 71, 71, 71, 71, 71, 71, 66, 69, 71, 71, 66, 6, 6, 6, 66, 6, 6, 6, 71, 71, 71, 71, 71, 71, 71, 71, 66, 66, 69, 71, 66, 66, 6, 6, 66, 66, 6, 6 };
static const uint8_t TINT_KING[200] = { 70, 70, 70, 71, 71, 67, 67, 67, 71, 71, 69, 67, 67, 71, 71, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 71, 71, 67, 67, 67, 71, 71, 69, 67, 67, 71, 71, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 71, 71, 67, 67, 67, 71, 71, 69, 67, 67, 71, 71, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 70, 70, 70, 70, 71, 67, 67, 67, 67, 71, 69, 69, 67, 67, 71, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 71, 70, 70, 70, 70, 71, 67, 67, 67, 67, 71, 67, 67, 69, 69, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 71, 70, 70, 70, 70, 71, 67, 67, 67, 67, 71, 67, 67, 69, 69, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 71, 70, 70, 70, 70, 71, 67, 67, 67, 67, 71, 67, 67, 69, 69, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66, 71, 71, 70, 70, 70, 71, 71, 67, 67, 67, 71, 71, 67, 67, 69, 66, 66, 66, 66, 66, 66, 66, 66, 66, 66 };
#define HERE_BYTES 56
#define SHARED_BANK 7
#define SPEECH_BANK 4
#define SPEECH_BANK_2 3
#define GREAT_HIGH 40
#define GREAT_BYTES 640
#define GOLD_PRIZE 13
#define PILE 5
#define PRICE 10
#define ITEM_COUNT 8
#define CODE_BANK 6     /* and the sections in begin_far_code() */
#define FAR_GREAT_GIANT ((const uint8_t *)49152)
#define FAR_GREAT_WORM ((const uint8_t *)50032)
#define FAR_GREAT_RIDER ((const uint8_t *)51552)
#define FAR_GREAT_OGRE ((const uint8_t *)53072)
#define FAR_SPRITES ((const uint8_t *)53952)
#define FAR_CELLS ((const uint8_t *)55992)
#define FAR_ROOMS ((const uint8_t *)56982)
#define FAR_SPOTS ((const uint8_t *)60566)
#define FAR_RULES ((const uint8_t *)60894)
#define FAR_NAMES ((const uint8_t *)61606)
#define FAR_PANEL ((const uint8_t *)63846)
#define FAR_SOUNDS ((const uint8_t *)63974)
#define FAR_GOALS ((const uint8_t *)64564)
#define FAR_SPEECH ((const uint8_t *)57079)
#define SPEECH_BREAK 70      /* the rest are in the other bank */
#define FAR_SPEECH_2 ((const uint8_t *)57303)
#define FIGURE_BANK 3
#define FAR_GUARD ((const uint8_t *)58383)
#define FAR_BONES ((const uint8_t *)59151)
#define FAR_MAGE ((const uint8_t *)59919)
#define FAR_KING ((const uint8_t *)60687)
#define FAR_WREN ((const uint8_t *)61711)
#define FAR_BRAN ((const uint8_t *)62479)
#define CELL_COUNT 110
#define CHAR_BITS ((uint8_t *)23296)
#define CHAR_ATTR ((uint8_t *)24176)
#define F_ALWAYS 0
#define F_FAVOUR 1
#define F_SILVER 2
#define F_CANDLE 3
#define F_BOOK 4
#define F_RING 5
#define F_HAM 6
#define F_HARP 7
#define F_GAVE_SILVER 8
#define F_GAVE_CANDLE 9
#define F_GAVE_BOOK 10
#define F_GAVE_RING 11
#define F_GAVE_HAM 12
#define F_GAVE_HARP 13
#define F_BLADE 14
#define F_MANTLE 15
#define F_LIGHT 16
#define F_VEIL 17
#define F_EMBER 18
#define F_RIME 19
#define F_MIRROR 20
#define F_HOLLOW 21
#define F_GATE 22
#define F_WAKE1 23
#define F_WAKE2 24
#define F_WOKEN 25
#define F_BELL1 26
#define F_BELL2 27
#define F_RUNG 28
#define F_LEVER 29
#define F_THORNS 30
#define F_REST 31
#define F_DEAD 32
#define F_KING 33
#define F_WELL1 34
#define F_WELL2 35
#define F_LUCK 36
#define F_QUARTER1 37
#define F_QUARTER2 38
#define F_QUARTER3 39
#define F_QUARTER4 40
#define F_MET_SMITH 41
#define F_READ_WITCH 42
#define F_HEARD_BELLS 43
#define F_NEVER 44
#define F_AXE 45
#define F_PICK 46
#define F_STRONG 47
#define F_TREE 48
#define F_ROCKS 49
#define F_OGRE 50
#define F_PAID 51
#define F_WITH_WREN 52
#define F_WITH_BRAN 53
#define F_RICH 54
#define F_GOLD 55
#define F_PURSE1 56
#define F_PURSE2 57
#define F_PURSE3 58
#define F_NEWER 59
#define FLAG_COUNT 60
#define SAVE_SIGN_LO 28
#define SAVE_SIGN_HI 196
#define ACT_HEAL 1
#define ACT_HEART 2
#define ACT_LIFE 3
#define ACT_CROWS 4
#define ACT_SHIELD 5
#define ACT_UNSET 6
#define ACT_DRUNK 7
#define ACT_HIRE 8
#define ACT_FRIEND 9
#define ACT_WORK 10
#define ACT_MEAL 11
#define HOW_TALK 0
#define HOW_READ 1
#define HOW_PRAY 2
#define HOW_HIT 3
#define HOW_BURN 4
#define HOW_USE 5
#define LINE_BEGIN 68
#define LINE_KING_WAKES 69
#define LINE_KING_FALLS 70
#define LINE_DEAD_REST 71
#define LINE_CROWN_WHOLE 72
#define LINE_MAGE 73
#define LINE_SWIFT 74
#define LINE_WARD 75
#define LINE_BLIND 76
#define LINE_TURNED 77
#define LINE_ROOTED 78
#define LINE_IRON 79
#define SOUND_BYTES 10
#define SOUND_TABLE_BYTES 590
#define GOAL_TABLE_BYTES 132
#define SFX_SWING 1
#define SFX_HIT 2
#define SFX_HURT 3
#define SFX_TAKE 4
#define SFX_TAKE2 5
#define SFX_TAKE3 6
#define SFX_GATE 7
#define SFX_BOON 8
#define SFX_BOON2 9
#define SFX_BOON3 10
#define SFX_BOON4 11
#define SFX_BANE 12
#define SFX_TALK 13
#define SFX_READ 14
#define SFX_THORN 15
#define SFX_CLANG 16
#define SFX_PASS 17
#define SFX_BELL1 18
#define SFX_BELL2 19
#define SFX_BELL3 20
#define SFX_STONE1 21
#define SFX_STONE2 22
#define SFX_STONE3 23
#define SFX_WRONG 24
#define SFX_LEVER 25
#define SFX_PRAY 26
#define SFX_PRAY2 27
#define SFX_PRAY3 28
#define SFX_PRAY4 29
#define SFX_PRAY5 30
#define SFX_THUNDER 31
#define SFX_SILENT 32
#define SFX_EMBER 33
#define SFX_RIME 34
#define SFX_MIRROR 35
#define SFX_HOLLOW 36
#define SFX_DEFLECT 37
#define SFX_BANISH 38
#define SFX_BANISH2 39
#define SFX_LAID 40
#define SFX_LAID2 41
#define SFX_LAID3 42
#define SFX_LIGHT 43
#define SFX_WIND 44
#define SFX_THUD 45
#define SFX_WOUND 46
#define SFX_FALL 47
#define SFX_FALL2 48
#define SFX_GIFT 49
#define SFX_GIFT2 50
#define SFX_GIFT3 51
#define SFX_DRINK 52
#define SFX_BURN 53
#define SFX_CROWS 54
#define SFX_COIN 55
#define SFX_CHOP 56
#define SFX_RUMBLE 57
#define SFX_STOMP 58
#define SPEECH_WIDE 30
#define SPEECH_HIGH 4
#define ROOM_CURTAIN_ID 0
#define ROOM_BARBICAN_ID 4
#define ROOM_KINGS_ID 56
#define ROOM_HIGHSEAT_ID 35
#define CH_SPIKE 103
static const uint8_t GATE_X0[4] = {
    14,13,13,12
};
static const uint8_t GATE_X1[4] = {
    17,18,18,19
};
#define COLUMNS 20
#define SAY_WHOLE 5
#define SAY_ON 6
#define SAY_PRESS 7
#define SAY_GOAL 10
#define SAY_PAUSED 47
#define CH_ARROW 98
static const uint8_t PRIZE_CHARS[20] = {
    1,2,63,64,65,66,67,68,69,70,71,72,73,74,75,76,
    77,78,79,80
};
static const uint8_t ITEM_FLAG[8] = {
    2,3,4,5,6,7,45,46
};
static const uint8_t ITEM_SPENT[8] = {
    8,9,10,11,12,13,48,49
};
#define CH_COIN 85
static const uint8_t BADGES[4] = {
    81,82,83,84
};
#define CH_FAVOUR 86
#define CH_SKULL 87
#define CH_RULE 88
#define CH_HEART 3
#define CH_HEART_OUT 4
#define CH_HELM 5
static const uint8_t CROWN_CHARS[8] = {
    6,7,8,9,10,11,12,13
};
static const uint8_t DIGIT_CHARS[10] = {
    28,29,30,31,32,33,34,35,36,37
};
static const uint8_t FLAME_LIT[6] = {
    14,15,16,17,18,19
};
static const uint8_t FLAME_ALT[6] = {
    20,21,22,23,18,19
};
static const uint8_t FLAME_COLD[6] = {
    0,0,24,25,26,27
};
#define BOAR_A 0
#define BOAR_B 64
#define HOUND_A 128
#define HOUND_B 192
#define BOLT 256
#define CROW_A 288
#define CROW_B 328
#define BAT_A 368
#define BAT_B 404
#define HERO_STAND 440
#define HERO_WIDE 632
#define HERO_PASS 824
#define HERO_WIDE_2 1016
#define HERO_PASS_2 1208
#define STALKER_A 1400
#define STALKER_B 1592
#define HERO_SWING 1784
#define GUARD_A 2040
#define GUARD_B 2232
#define BONES_A 2040
#define BONES_B 2232
#define MAGE_A 2040
#define MAGE_B 2232
#define KING_A 2040
#define KING_B 2296
#define WREN_A 2680
#define WREN_B 2872
#define BRAN_A 2680
#define BRAN_B 2872
#define SPRITE_BYTES 2040
#define FOE_AT 2040     /* where whichever creature and friend are fetched to */
#define PAL_AT 2680
#define NARROW_ROWS 110
#define TALL_ROWS 224
#define WIDE_ROWS 32
/* The spare banks. Only the assembler can put data there; nothing here is ever run. */
static void far_data(void) __naked {
__asm
    SECTION BANK_1
    DEFB 24,192,112,203,219,204,251,206,131,207,11,208,139,220,243,233,160,235,156,238,91,239,26,240,0,0,0,0,0,0,0,0
    DEFB 1,3,27,30,15,30,59,30,128,192,216,248,112,248,92,248,9,1,0,0,0,0,0,0,48,0,0,0,0,0,0,0
    DEFB 128,192,216,248,112,248,93,227,27,31,14,31,58,31,12,0,1,3,27,30,15,30,187,198,176,192,216,248,112,248,92,248
    DEFB 209,108,239,109,214,119,147,128,48,0,0,192,224,96,176,112,176,192,216,248,112,250,85,227,1,12,15,13,6,7,3,0
    DEFB 27,31,14,223,186,95,172,112,1,3,27,30,239,30,187,198,217,121,240,120,220,120,144,128,1,3,27,30,15,30,187,198
    DEFB 128,192,216,248,112,248,93,227,217,121,240,120,220,120,144,128,27,31,14,31,58,31,12,0,176,192,216,248,112,248,92,248
    DEFB 209,108,239,109,214,119,147,128,48,0,0,192,224,96,176,112,1,3,27,30,15,30,59,30,176,192,216,248,112,250,85,227
    DEFB 1,12,15,13,6,7,3,0,27,31,14,223,186,95,172,112,1,3,27,30,239,30,187,198,11,11,10,14,10,11,11,11
    DEFB 104,104,232,216,216,216,88,112,27,23,54,46,106,218,146,54,88,88,220,214,235,89,108,36,0,0,0,56,44,28,0,0
    DEFB 0,0,0,56,104,112,0,0,0,0,2,74,110,44,56,0,128,192,216,248,112,250,85,227,1,3,3,7,15,15,29,24
    DEFB 0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0
    DEFB 192,192,224,240,0,248,252,0,0,1,3,7,15,31,127,0,192,224,226,231,247,242,250,2,29,31,63,60,63,127,127,119
    DEFB 162,226,226,98,242,246,247,239,0,0,0,0,4,7,15,9,0,0,0,0,32,224,240,144,3,2,14,14,206,206,222,222
    DEFB 247,255,247,252,248,248,240,240,0,0,0,192,192,240,243,243,0,0,0,128,128,128,0,0,189,255,253,61,29,29,13,13
    DEFB 119,119,123,59,3,23,23,27,238,228,196,196,132,164,164,180,59,59,55,119,119,103,255,0,180,180,184,184,188,220,255,0
    DEFB 10,14,15,10,13,7,2,63,80,112,240,80,176,224,64,252,3,3,3,7,0,0,255,0,192,192,192,224,0,0,255,0
    DEFB 0,0,0,0,0,0,0,1,176,176,240,176,176,184,184,188,1,1,5,15,29,29,61,0,239,239,239,255,239,239,239,0
    DEFB 15,15,15,15,15,31,31,63,251,251,123,255,123,123,123,0,192,192,192,240,216,216,220,0,9,1,0,0,0,0,0,0
    DEFB 0,1,7,15,14,30,29,29,63,255,223,127,255,255,255,255,29,61,61,61,61,61,61,61,249,224,207,217,214,218,206,225
    DEFB 192,240,248,250,251,247,247,247,0,0,0,0,0,0,0,128,247,119,55,181,181,183,183,183,128,128,128,128,128,128,128,128
    DEFB 61,61,61,61,61,61,61,61,251,226,200,221,200,226,251,251,61,125,125,121,77,63,118,0,255,255,251,255,255,95,245,0
    DEFB 183,53,183,183,183,55,247,245,128,128,0,128,128,128,128,128,247,247,247,239,238,158,219,0,128,192,192,192,224,176,184,0
    DEFB 0,0,0,0,0,0,57,57,0,7,31,127,247,231,207,143,63,61,61,61,61,63,57,57,254,188,185,185,188,254,143,202
    DEFB 0,224,248,254,239,231,243,241,0,0,0,0,0,0,156,156,127,59,155,155,59,127,241,179,252,124,124,124,124,252,156,156
    DEFB 239,250,125,26,15,10,29,26,0,0,0,0,0,7,7,0,31,26,255,255,0,255,255,0,119,191,222,184,112,176,216,184
    DEFB 120,184,255,255,0,255,255,0,0,0,0,0,0,224,224,0,0,0,0,0,0,0,0,7,0,1,7,31,60,120,240,240
    DEFB 62,240,192,0,0,1,3,3,0,0,0,0,0,1,127,224,0,0,0,0,1,255,128,0,0,0,7,63,255,252,240,240
    DEFB 1,65,192,192,0,1,1,1,0,0,0,0,255,192,0,0,0,0,0,0,255,0,0,0,255,255,0,0,63,255,240,192
    DEFB 224,0,0,0,224,0,0,0,0,0,0,0,255,3,0,0,0,0,0,0,128,255,1,0,255,255,0,0,252,255,15,3
    DEFB 128,240,112,0,0,128,224,240,0,0,0,0,0,128,254,7,0,0,0,0,0,0,0,224,0,0,96,124,127,63,15,15
    DEFB 124,15,3,0,0,128,192,192,0,128,224,248,60,30,15,15,240,240,120,60,31,7,1,0,3,3,1,0,0,192,240,62
    DEFB 7,0,0,0,0,0,0,0,240,240,252,255,63,7,0,0,1,1,1,0,192,192,65,1,224,127,1,0,0,0,0,0
    DEFB 0,128,255,1,0,0,0,0,192,240,255,63,0,0,255,255,0,0,0,224,0,0,0,224,0,0,192,255,0,0,0,0
    DEFB 0,0,0,255,0,0,0,0,3,15,255,252,0,0,255,255,240,224,128,0,0,112,240,128,0,0,3,255,0,0,0,0
    DEFB 0,1,255,128,0,0,0,0,15,15,63,127,124,96,0,0,192,192,128,0,0,3,15,124,7,254,128,0,0,0,0,0
    DEFB 224,0,0,0,0,0,0,0,15,15,30,60,248,224,128,0,6,31,127,239,221,125,59,31,0,134,159,223,255,223,221,142
    DEFB 0,127,231,219,181,205,127,0,0,255,255,7,255,224,255,0,0,3,135,143,91,123,59,142,192,240,248,124,252,186,251,118
    DEFB 0,255,255,193,255,124,255,0,2,255,255,227,255,31,252,0,0,0,0,0,7,30,120,224,0,0,0,0,0,0,0,15
    DEFB 0,7,62,240,128,0,0,0,252,192,0,0,0,0,0,0,0,0,0,0,0,7,255,192,0,0,0,0,7,255,0,0
    DEFB 0,0,0,0,224,255,0,0,0,0,0,0,0,224,255,3,0,0,0,0,0,0,0,240,63,3,0,0,0,0,0,0
    DEFB 0,224,124,15,1,0,0,0,0,0,0,0,224,120,30,7,0,0,0,0,0,1,3,7,14,12,28,56,112,96,224,192
    DEFB 3,15,28,56,112,192,128,0,128,0,0,0,0,0,0,0,0,0,0,0,0,3,31,63,0,0,0,8,24,56,120,240
    DEFB 60,48,0,0,0,0,0,0,0,0,0,28,252,248,192,0,0,15,31,28,0,0,0,0,0,0,0,0,0,3,31,31
    DEFB 0,254,254,0,0,0,0,0,0,15,15,0,0,0,0,0,0,0,0,0,62,254,248,0,0,0,0,0,12,15,15,0
    DEFB 0,240,255,63,1,0,0,0,0,0,0,0,7,7,3,0,0,0,0,0,0,192,248,254,63,15,3,1,0,0,0,0
    DEFB 0,128,128,128,0,0,2,3,1,0,0,0,0,0,0,0,192,240,56,28,14,3,1,0,0,0,0,0,0,128,192,224
    DEFB 112,48,56,28,14,6,7,3,1,1,1,1,3,3,3,3,192,192,128,128,128,128,128,0,3,3,3,3,1,1,1,1
    DEFB 0,128,128,128,128,128,192,192,1,1,3,3,7,7,7,7,7,7,7,7,3,3,1,1,240,224,192,192,192,128,128,128
    DEFB 128,128,128,192,192,192,224,240,0,0,4,12,28,28,60,60,24,0,0,0,0,0,0,0,60,60,28,28,12,4,0,0
    DEFB 0,0,0,0,0,0,0,24,31,7,1,0,0,0,0,0,0,0,0,0,0,0,4,4,0,0,0,0,0,1,7,31
    DEFB 4,4,0,0,0,0,0,0,3,3,3,3,3,1,1,1,1,1,1,3,3,3,3,3,128,128,192,192,224,224,224,224
    DEFB 224,224,224,224,192,192,128,128,3,3,1,1,1,1,1,0,128,128,128,128,192,192,192,192,0,1,1,1,1,1,3,3
    DEFB 192,192,192,192,128,128,128,128,192,224,96,112,56,28,12,14,7,3,1,0,0,0,0,0,0,128,192,112,56,28,15,3
    DEFB 0,0,0,0,0,0,0,128,240,120,56,24,8,0,0,0,0,0,0,0,0,0,48,60,63,31,3,0,0,0,0,0
    DEFB 31,31,3,0,0,0,0,0,0,192,248,252,28,0,0,0,0,0,0,0,28,31,15,0,0,248,254,62,0,0,0,0
    DEFB 0,15,15,12,0,0,0,0,0,0,0,0,0,254,254,0,0,0,0,0,0,15,15,0,254,248,192,0,0,0,0,0
    DEFB 0,0,0,1,63,255,240,0,0,3,7,7,0,0,0,0,0,0,0,0,1,3,15,63,3,2,0,0,128,128,128,0
    DEFB 0,0,0,0,0,0,0,1,0,1,3,14,28,56,240,192,3,7,6,14,28,56,48,112,224,192,128,0,0,0,0,0
    DEFB 224,120,30,7,0,0,0,0,0,0,0,128,240,62,7,0,0,0,0,0,0,0,192,252,15,0,0,0,0,0,0,0
    DEFB 192,255,7,0,0,0,0,0,0,0,255,7,0,0,0,0,0,0,255,224,0,0,0,0,3,255,224,0,0,0,0,0
    DEFB 0,0,0,0,0,0,3,63,0,0,0,1,15,124,224,0,240,0,0,0,0,0,0,0,7,30,120,224,0,0,0,0
    DEFB 0,1,3,7,15,15,15,15,0,0,60,114,127,249,255,253,15,15,15,15,15,143,143,143,0,144,248,204,252,228,252,4
    DEFB 252,228,252,228,252,228,252,228,0,0,0,0,0,0,60,102,48,0,0,0,0,0,0,0,243,252,255,252,255,252,127,124
    DEFB 143,143,143,143,143,143,143,143,127,112,127,124,127,124,127,0,143,223,223,223,223,223,223,0,28,228,252,228,253,229,253,237
    DEFB 254,251,255,251,239,243,255,243,253,13,253,205,253,205,253,0,255,243,255,243,254,194,254,0,0,1,2,1,2,0,15,31
    DEFB 0,0,16,8,16,0,255,255,0,31,59,123,91,123,59,7,0,255,255,207,183,183,207,255,0,0,8,16,8,0,255,255
    DEFB 0,128,64,128,64,0,240,248,0,255,255,243,237,237,243,255,0,248,220,222,218,222,220,224,15,7,3,0,1,3,3,6
    DEFB 255,255,255,0,192,102,55,31,0,63,127,0,255,255,0,0,0,255,255,0,255,255,0,0,255,255,255,0,3,102,236,248
    DEFB 240,224,192,0,128,192,192,96,0,252,254,0,255,255,0,0,0,0,0,0,0,2,62,127,0,0,0,0,29,255,191,223
    DEFB 123,127,123,127,63,127,127,0,226,157,254,66,255,223,253,0,0,0,0,0,187,255,255,255,0,0,0,0,0,240,254,222
    DEFB 196,243,255,255,255,191,255,5,126,174,240,254,222,254,254,246,15,15,14,14,14,14,15,15,192,192,192,192,192,192,192,64
    DEFB 14,30,30,30,31,15,22,0,192,192,192,192,192,202,202,0,0,1,3,3,3,3,3,3,0,208,112,112,48,112,240,240
    DEFB 3,3,3,2,3,163,162,0,112,112,112,120,248,248,120,0,3,15,63,14,28,56,124,254,192,240,252,112,56,28,62,127
    DEFB 120,120,56,126,255,14,15,7,30,30,28,126,255,112,112,160,7,31,6,14,28,126,255,56,224,248,224,112,56,126,255,28
    DEFB 120,120,124,255,28,14,15,15,30,30,62,255,56,112,112,240,0,0,0,36,7,156,255,255,0,0,0,144,128,192,248,248
    DEFB 255,0,45,45,45,45,45,45,248,0,160,160,160,160,160,160,0,0,0,0,0,1,0,0,4,6,39,23,0,15,159,25
    DEFB 0,0,0,0,0,1,3,7,20,89,63,3,127,255,207,191,32,96,228,232,0,240,249,152,0,0,0,0,0,128,0,0
    DEFB 40,154,252,192,254,255,243,253,0,0,0,0,0,128,192,224,45,45,45,45,45,45,45,45,160,160,160,161,161,160,161,161
    DEFB 45,45,45,255,255,255,255,0,160,161,161,248,249,249,248,0,0,0,0,251,251,0,251,251,0,0,0,247,247,5,240,240
    DEFB 0,251,251,0,251,251,0,0,0,240,240,5,247,247,0,0,7,14,14,7,3,0,0,0,127,126,252,60,190,63,55,119
    DEFB 0,0,0,0,15,31,0,63,119,247,231,0,255,255,0,255,254,126,63,60,125,252,236,238,224,112,112,224,192,0,0,0
    DEFB 238,239,231,0,255,255,0,255,0,0,0,0,240,248,0,252,7,15,31,28,24,28,28,31,128,192,224,224,96,224,224,224
    DEFB 20,31,27,31,31,63,0,90,160,224,96,224,224,240,0,80,0,1,1,15,15,1,1,1,224,240,176,30,30,176,176,240
    DEFB 1,1,1,1,1,3,0,0,240,240,176,240,240,248,0,0,0,0,1,3,3,1,3,3,0,120,252,254,190,220,222,254
    DEFB 2,3,7,0,45,0,0,0,238,254,255,0,32,0,0,0,0,1,1,1,1,1,1,1,252,254,182,254,122,254,166,254
    DEFB 1,1,3,0,9,0,0,0,254,254,255,0,104,0,0,0,30,63,109,127,51,30,127,0,0,0,128,191,183,183,183,0
    DEFB 0,0,0,255,189,189,189,0,0,0,0,192,246,254,246,0,255,255,0,127,64,94,82,82,255,255,0,255,129,189,165,165
    DEFB 94,76,94,64,127,0,255,0,189,153,189,129,255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2,254,0,255,0
    DEFB 0,15,63,127,255,199,147,199,0,0,0,0,3,15,31,63,255,127,112,63,31,192,247,251,0,240,252,254,255,227,201,227
    DEFB 255,254,14,252,248,3,239,223,0,0,0,0,192,240,248,252,61,57,59,59,59,60,31,15,253,254,223,175,223,254,3,254
    DEFB 3,15,63,61,0,127,255,0,255,255,255,239,0,255,255,0,191,127,251,245,251,127,192,127,188,156,220,220,220,60,248,240
    DEFB 255,255,255,247,0,255,255,0,192,240,252,188,0,254,255,0,0,96,96,96,96,96,96,96,96,96,96,96,96,96,96,96
    DEFB 32,32,32,32,32,32,32,32,32,32,32,32,22,22,22,22,66,66,4,96,70,70,70,70,70,70,69,69,71,71,6,6
    DEFB 6,6,6,6,6,71,71,65,65,6,6,6,6,6,6,6,6,6,6,6,32,5,5,5,5,5,5,5,5,7,7,7
    DEFB 7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,68,68,6,6,68
    DEFB 68,6,6,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,5,5,5,5,5,5,32,5,5,7,7,5,5,7,7,5,5,6,6,5,5,6,6,6,6,7,7,6,6,7,7
    DEFB 7,7,7,7,7,7,7,5,5,5,5,5,5,5,5,68,68,68,68,68,68,68,68,7,7,7,7,70,70,71,71,70
    DEFB 70,71,71,7,7,7,7,7,7,7,7,71,71,7,7,71,71,7,7,7,7,7,7,7,7,7,7,5,5,5,5,5
    DEFB 5,5,5,7,7,7,7,7,7,5,5,7,5,5,5,5,5,5,5,5,5,7,7,5,5,7,7,1,2,3,4,1
    DEFB 5,3,6,7,8,9,10,0,0,0,0,1,11,12,13,14,2,15,4,16,17,18,19,16,20,21,22,23,24,25,26,27
    DEFB 17,18,19,28,29,30,31,32,33,0,0,0,0,0,0,34,0,0,0,23,20,25,22,0,0,0,34,14,2,21,22,1
    DEFB 35,25,26,14,35,21,26,27,24,21,26,27,20,21,22,0,0,36,37,0,0,34,0,38,39,40,41,0,34,0,0,0
    DEFB 0,0,36,0,0,37,0,0,38,0,40,39,0,41,0,42,43,44,45,0,0,46,47,0,48,0,49,50,51,52,0,53
    DEFB 54,55,56,57,58,59,60,61,62,63,64,65,0,66,67,23,24,68,19,69,70,71,72,73,74,75,76,77,78,79,80,81
    DEFB 82,83,84,85,86,87,88,89,90,91,92,0,93,94,95,96,0,97,98,34,0,36,37,0,99,100,101,102,103,104,105,106
    DEFB 107,108,109,110,111,112,113,114,115,116,117,0,0,118,0,119,120,0,121,122,123,124,125,126,127,128,129,130,131,132,133,134
    DEFB 135,136,137,138,0,0,0,139,140,141,142,143,144,145,146,0,0,0,147,0,148,149,150,151,152,0,0,106,110,0,0,153
    DEFB 154,0,0,155,0,156,157,0,0,158,0,0,159,0,160,161,162,0,0,0,163,164,165,166,167,0,168,169,170,171,172,173
    DEFB 174,175,0,175,0,176,177,178,179,0,0,180,0,181,0,182,183,184,185,0,186,0,187,188,0,189,0,190,191,192,193,194
    DEFB 195,196,197,0,198,0,199,200,0,201,0,202,203,204,205,0,206,0,207,0,0,208,209,210,211,0,212,0,213,214,215,216
    DEFB 217,218,219,220,0,221,222,223,224,220,0,0,0,225,226,227,0,228,0,0,229,0,0,230,231,0,232,0,0,233,234,0
    DEFB 0,128,132,0,0,235,236,237,238,239,0,240,0,0,0,0,241,242,243,244,0,245,246,27,20,18,247,248,249,250,251,252
    DEFB 253,254,255,0,1,2,3,4,5,6,7,8,9,10,11,12,13,11,14,34,38,0,40,15,16,17,18,19,20,21,22,23
    DEFB 24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55
    DEFB 56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,0,0,83,84,0
    DEFB 0,85,86,87,88,89,90,88,91,90,92,0,93,94,95,96,0,97,98,99,100,101,102,103,104,105,106,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,85,85,85,85,0,85,85,85,85,85,85,85,85,85,85,85,85,85,85,85,85,85,80,80,85,85,84
    DEFB 81,85,85,170,170,170,0,170,170,170,170,170,170,170,170,170,0,170,0,170,170,170,170,170,80,0,170,0,64,16,136,34
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,80,0,0,0,0,0,0,0,0,0,0,0,0,170,170
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,170,170,170,170,170,170,170,170,170,136,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,0,6,6,7,3,3
    DEFB 8,9,6,6,6,6,6,6,6,6,6,10,11,10,3,3,10,12,10,12,10,11,10,12,10,12,10,13,3,3,3,3
    DEFB 3,3,3,3,3,14,3,15,3,3,3,3,3,3,3,3,3,3,13,3,3,14,3,3,3,3,13,16,3,3,17,18
    DEFB 16,3,3,17,18,19,18,16,3,3,17,20,3,3,10,12,10,3,3,10,12,10,12,10,13,3,8,20,21,13,3,3
    DEFB 22,3,3,3,3,3,3,3,3,3,8,20,23,3,3,3,3,3,13,3,3,3,24,3,3,3,8,19,18,18,18,16
    DEFB 3,3,17,18,18,18,18,18,18,18,19,0,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,6,6,6,6,6
    DEFB 6,7,3,3,8,9,6,6,6,6,6,10,11,10,12,10,12,10,3,3,10,12,10,12,10,11,10,3,3,13,3,3
    DEFB 3,3,3,13,3,3,3,3,3,13,3,3,3,3,3,3,3,3,22,3,3,3,3,3,3,3,3,3,3,17,18,16
    DEFB 3,3,3,3,17,18,18,18,18,18,18,3,3,10,12,10,3,3,3,3,10,12,10,12,10,12,10,15,3,3,3,15
    DEFB 3,3,3,15,3,3,3,15,25,26,8,3,3,22,3,3,3,3,3,3,3,3,3,3,27,28,8,18,18,18,18,18
    DEFB 16,3,3,17,18,18,18,18,18,18,19,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,6,6,6,6,7
    DEFB 3,3,8,9,6,6,6,6,6,6,6,10,11,10,12,10,3,3,10,12,10,12,10,11,10,12,10,20,3,3,3,3
    DEFB 3,3,3,3,3,13,3,3,3,3,8,20,3,3,3,3,3,3,3,3,3,3,15,3,3,24,8,20,3,3,29,30
    DEFB 3,3,31,32,3,3,17,16,3,3,8,20,3,3,33,34,13,3,35,36,3,3,10,12,3,3,37,20,21,3,3,3
    DEFB 3,3,3,3,3,13,3,3,3,13,3,20,23,3,24,3,3,3,15,3,3,3,24,3,3,3,3,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,20,3,3,3,3
    DEFB 3,3,3,3,3,3,3,3,3,3,3,20,3,13,3,3,3,3,15,3,3,3,3,3,3,13,3,19,18,16,3,3
    DEFB 3,17,18,18,16,13,3,3,17,18,18,10,11,10,3,3,15,10,11,10,12,3,3,3,10,12,10,3,3,13,3,3
    DEFB 3,3,3,13,3,3,3,15,25,26,8,3,3,3,3,3,3,3,3,3,24,3,38,39,27,28,8,18,18,18,18,18
    DEFB 16,3,3,17,18,16,40,41,17,18,19,0,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,6,6,6,6,6
    DEFB 6,7,3,3,8,9,6,6,6,6,6,10,11,10,12,10,12,10,3,3,10,12,10,12,10,11,10,13,3,3,3,3
    DEFB 3,3,3,3,22,3,3,13,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,16,3,3,17,16
    DEFB 3,24,42,43,3,3,17,18,16,15,3,20,13,3,10,12,13,3,44,45,3,3,10,12,10,3,3,20,21,3,3,3
    DEFB 3,3,3,3,3,3,3,13,3,3,3,20,23,3,3,3,3,3,3,3,3,3,3,3,3,3,15,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,3,3,3,22,3
    DEFB 3,14,3,24,3,3,3,3,3,13,8,3,3,3,3,3,3,14,3,3,3,3,3,3,3,3,8,3,3,3,17,18
    DEFB 18,19,18,18,18,18,18,16,3,3,8,3,3,22,10,12,10,12,10,12,10,12,10,12,3,3,8,15,3,3,3,3
    DEFB 3,3,3,3,3,3,13,3,3,46,8,3,3,3,3,13,3,3,24,3,3,3,3,3,3,23,8,18,18,18,18,18
    DEFB 18,18,18,16,3,3,17,18,18,18,19,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,6,6,6,7,3
    DEFB 3,8,9,6,6,6,6,6,6,6,6,10,11,10,12,3,3,10,12,10,12,10,11,10,12,10,12,20,3,3,3,3
    DEFB 22,3,3,15,3,3,3,3,3,3,3,20,3,3,3,3,3,3,3,3,3,3,3,3,13,3,15,20,3,13,3,17
    DEFB 18,16,3,3,17,18,18,16,3,3,17,20,3,3,15,10,12,10,15,3,10,12,10,12,3,3,8,20,21,3,47,48
    DEFB 49,50,51,52,3,3,3,24,3,3,8,20,23,3,53,54,55,56,57,58,3,3,15,3,3,3,8,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,0,0,0,0,0,0,0,1,2,3,3,4,5,0,0,6,6,6,6,6
    DEFB 6,6,6,6,7,3,3,8,9,6,6,10,11,10,12,10,11,10,12,10,11,3,3,10,11,10,12,3,3,3,3,3
    DEFB 3,15,3,14,3,3,3,3,3,3,3,3,13,3,3,3,3,3,3,14,3,15,3,3,13,3,15,18,18,18,16,3
    DEFB 3,3,17,19,18,18,16,3,3,3,3,10,11,10,12,3,3,3,10,11,10,12,10,3,3,3,3,20,25,26,3,3
    DEFB 3,3,22,3,3,3,3,3,3,15,3,20,27,28,3,3,15,3,3,3,15,3,3,3,3,3,3,19,18,18,18,16
    DEFB 59,60,17,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,0,1,2,3,3,4,5,0,0,6,6,6,6,6
    DEFB 6,6,6,6,7,3,3,8,9,6,6,10,11,10,12,10,11,10,12,10,11,3,3,10,11,10,12,3,3,3,3,3
    DEFB 3,15,3,14,3,3,3,3,3,3,3,3,13,3,3,3,3,3,3,14,3,15,3,3,13,3,15,18,18,18,16,3
    DEFB 3,3,17,19,18,18,16,3,3,3,3,10,11,10,12,3,3,3,10,11,10,12,10,3,3,3,3,20,25,26,3,3
    DEFB 3,3,22,3,3,3,3,3,3,15,3,20,27,28,3,3,15,3,3,3,15,3,3,3,3,3,3,19,18,18,18,16
    DEFB 3,3,17,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,13,3,3,3,3
    DEFB 3,13,3,3,3,3,3,3,3,3,8,3,3,3,24,61,62,63,64,65,66,67,15,3,3,3,8,18,18,16,68,69
    DEFB 70,71,72,73,74,75,76,17,18,18,19,10,11,10,77,78,79,80,15,81,82,83,84,10,11,10,12,13,3,24,85,86
    DEFB 87,88,89,90,91,92,93,13,3,3,3,3,3,3,3,94,95,96,97,98,99,100,3,3,3,3,15,18,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,18,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,6,6,6,6,6
    DEFB 7,3,3,8,9,6,6,6,6,6,6,10,11,10,12,10,12,3,3,10,12,10,12,10,11,10,12,20,22,3,3,3
    DEFB 3,15,3,3,3,3,3,3,3,3,8,20,3,3,3,3,3,3,3,3,13,3,3,3,3,3,8,20,3,3,101,102
    DEFB 13,3,101,102,3,3,101,102,3,3,8,103,3,3,104,105,3,3,104,105,24,3,104,105,3,3,8,15,3,3,3,3
    DEFB 3,13,3,15,3,3,3,13,3,21,8,3,3,3,3,3,3,3,3,3,3,3,3,3,3,23,8,18,18,16,3,3
    DEFB 17,18,18,18,18,18,18,18,18,18,19,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,11,10,12,10,11,10,12,10,11,10,12,3,3,3,3,3
    DEFB 3,3,3,3,3,14,3,13,3,15,3,3,13,3,3,3,15,3,3,3,13,14,3,3,3,3,3,18,18,16,3,3
    DEFB 106,107,3,3,17,19,18,16,3,3,3,10,11,10,3,3,108,109,3,3,10,11,10,12,3,3,3,20,25,26,3,13
    DEFB 3,15,3,3,3,3,3,3,3,3,3,20,110,28,3,3,3,3,3,3,3,3,3,3,24,3,3,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,18,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,6,6,6,6,6
    DEFB 7,3,3,8,9,6,6,6,6,6,6,10,11,10,12,10,12,3,3,10,12,10,12,10,11,10,12,3,3,3,3,3
    DEFB 3,3,3,3,3,3,3,13,3,3,8,3,15,3,3,3,15,3,3,3,15,3,3,3,3,3,8,3,3,3,101,102
    DEFB 3,3,111,112,3,3,101,102,13,3,8,3,3,3,104,105,3,3,113,114,3,3,104,105,3,3,8,3,3,13,3,3
    DEFB 3,3,3,3,3,3,3,13,3,21,8,3,3,3,3,3,15,3,3,3,3,3,3,3,15,23,8,18,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,20,15,3,3,3
    DEFB 3,3,3,24,3,3,22,3,3,3,8,20,3,3,3,3,3,3,15,3,3,3,3,3,15,3,8,20,3,3,17,18
    DEFB 18,18,18,18,18,16,3,3,3,3,8,20,3,3,10,12,10,12,10,12,10,12,3,3,3,3,37,20,21,3,3,15
    DEFB 3,14,3,13,3,3,3,3,3,115,3,20,23,3,3,3,3,14,3,3,3,3,3,3,24,116,15,19,18,18,18,18
    DEFB 18,19,18,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,20,15,3,3,3
    DEFB 3,3,3,24,3,3,22,3,3,3,8,20,3,3,3,3,3,3,15,3,3,3,3,3,15,3,8,20,3,3,17,18
    DEFB 18,18,18,18,18,16,3,3,3,3,8,20,3,3,10,12,10,12,10,12,10,12,3,3,3,3,37,20,21,3,3,15
    DEFB 3,14,3,13,3,3,3,3,3,3,3,20,23,3,3,3,3,14,3,3,3,3,3,3,24,3,15,19,18,18,18,18
    DEFB 18,19,18,18,18,18,18,18,18,18,18,0,0,0,0,0,0,0,1,2,3,3,4,5,0,0,0,6,6,6,6,6
    DEFB 6,6,6,7,3,3,8,9,6,6,6,10,11,10,12,10,12,10,11,10,3,3,10,12,10,12,10,20,3,3,3,14
    DEFB 3,3,3,3,3,3,3,3,3,24,3,20,3,3,13,14,3,3,13,3,3,3,13,3,3,3,3,20,3,3,17,19
    DEFB 18,16,3,3,17,18,18,16,3,3,3,103,3,3,10,12,10,12,3,3,10,12,10,12,3,3,13,3,3,3,22,3
    DEFB 3,15,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,38,39,3,15,3,3,15,3,3,18,18,18,18,18
    DEFB 18,16,40,41,17,18,18,18,18,18,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,3,3,3,3,3
    DEFB 3,13,3,3,3,3,3,3,3,13,8,3,3,3,15,3,3,3,3,3,3,3,3,3,3,3,8,3,3,117,12,3
    DEFB 3,3,118,119,3,15,42,43,3,3,8,3,3,120,121,3,13,3,122,123,3,3,44,45,3,3,8,3,3,3,3,3
    DEFB 3,15,3,3,3,3,3,3,3,46,8,3,15,3,3,3,3,3,3,3,3,3,15,3,3,23,8,18,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,6,6,6,6,7
    DEFB 3,3,8,9,6,6,6,6,6,6,6,10,11,10,12,10,3,3,10,11,10,12,10,11,10,12,10,20,3,3,3,3
    DEFB 3,3,3,3,3,3,3,3,3,3,3,20,3,3,13,3,3,3,3,3,3,3,13,3,3,3,13,20,3,3,124,125
    DEFB 3,3,124,125,3,3,124,125,3,3,17,20,3,3,126,127,24,3,126,127,3,3,126,127,3,3,8,20,21,15,3,3
    DEFB 3,3,3,3,3,3,22,3,3,24,8,20,23,3,3,3,3,3,13,3,3,3,3,3,15,3,8,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,6,6,6,6,10,11,10,12,10,12,10,11,10,12,10,12,10,11,10,12,3,3,3,3,3
    DEFB 3,3,3,3,3,13,3,3,3,24,8,3,3,3,3,3,3,3,15,3,3,3,3,3,3,3,8,16,3,13,124,125
    DEFB 3,3,128,129,3,3,124,125,3,3,8,20,3,3,126,127,3,3,130,131,15,3,126,127,3,3,8,20,21,3,3,3
    DEFB 3,3,3,3,3,3,3,3,3,13,8,20,23,22,3,13,3,3,3,3,3,3,13,3,3,3,8,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,0,6,6,7,3,3
    DEFB 8,9,6,6,6,6,6,6,6,6,6,10,11,10,3,3,10,11,10,12,10,11,10,12,10,11,10,20,3,3,3,3
    DEFB 3,3,3,3,3,3,22,3,3,3,3,20,13,3,3,3,13,3,3,3,3,3,3,3,15,3,3,20,3,24,3,3
    DEFB 3,3,132,133,3,3,3,3,3,3,17,20,3,3,3,3,3,3,134,135,13,3,3,3,3,3,8,20,21,3,3,3
    DEFB 3,13,3,3,3,3,3,3,3,3,8,20,23,3,3,3,3,3,3,3,24,3,3,13,3,3,8,19,18,18,18,18
    DEFB 18,18,18,18,18,18,18,18,18,18,19,0,0,0,0,0,0,0,0,255,255,255,0,124,124,124,0,255,127,45,63,0
    DEFB 31,31,0,255,254,180,252,0,248,248,0,0,0,0,0,0,0,0,1,0,0,5,15,62,127,191,253,31,255,255,255,255
    DEFB 199,120,0,248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191,0,0,0,0,0,0,0,128,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,1,3,3,6,7,31,120,227,139,51,121,121,224,248,30,199,209,204,158,158,0,0,0,0,128
    DEFB 192,192,96,30,30,30,30,30,30,30,30,208,216,208,216,208,216,208,216,3,7,15,11,28,63,62,63,246,236,208,160,64
    DEFB 64,128,0,61,70,120,250,250,252,252,0,1,2,5,11,23,43,93,62,1,6,26,43,38,58,38,43,128,96,88,212,100
    DEFB 92,100,212,0,128,192,224,240,232,220,190,111,55,11,5,2,2,1,0,192,224,240,208,56,252,124,252,188,98,30,95,95
    DEFB 63,63,0,16,24,56,48,0,56,56,56,6,12,13,13,13,13,12,6,56,56,56,56,124,16,16,124,6,3,3,1,0
    DEFB 0,0,0,188,8,195,243,243,195,8,188,61,16,195,207,207,195,16,61,121,121,51,139,227,120,31,7,158,158,204,209,199
    DEFB 30,248,224,96,48,176,176,176,176,48,96,96,192,192,128,0,0,0,0,255,127,127,127,127,127,127,127,254,254,254,0,239
    DEFB 239,239,0,255,252,243,231,236,236,231,240,255,63,47,135,215,199,151,55,255,254,254,254,254,254,254,254,30,30,30,0,63
    DEFB 123,127,255,216,216,216,0,252,252,254,255,255,0,255,0,255,128,128,128,255,0,255,0,254,0,0,0,252,252,252,252,252
    DEFB 252,252,0,127,62,93,107,119,107,93,62,126,190,220,234,246,234,220,190,63,63,63,63,63,63,63,0,15,15,0,1,1
    DEFB 1,0,0,255,255,0,255,255,255,204,204,255,255,0,254,248,254,204,204,255,255,0,127,31,127,204,204,240,240,0,128,128
    DEFB 128,128,128,127,127,126,126,126,126,125,56,251,0,127,204,222,127,252,248,119,55,135,113,7,215,127,62,254,254,254,254,254
    DEFB 254,124,56,127,64,32,33,18,16,8,8,7,0,3,2,1,1,0,0,254,2,65,5,8,32,65,0,127,64,32,33,146
    DEFB 144,72,72,255,0,255,0,2,8,144,129,231,0,243,18,9,41,68,4,0,0,0,0,128,128,64,64,224,0,240,16,8
    DEFB 40,68,4,0,0,3,12,49,12,3,0,0,128,96,24,198,24,96,128,66,64,63,0,31,16,8,8,10,2,255,0,255
    DEFB 0,0,0,4,4,2,2,1,0,0,0,0,0,0,0,255,0,0,0,66,64,63,0,159,144,72,72,36,36,18,18,249
    DEFB 0,0,0,32,32,16,16,248,0,0,0,127,127,96,127,127,0,255,255,225,225,33,225,225,1,225,225,0,0,0,2,4
    DEFB 0,0,255,31,27,27,27,27,27,31,225,30,63,109,127,51,30,127,0,0,0,128,191,183,183,183,0,0,0,0,255,189
    DEFB 189,189,0,0,0,0,192,246,254,246,0,127,127,127,0,112,112,112,112,255,255,255,0,1,7,7,7,0,112,112,112,112
    DEFB 112,112,112,15,15,31,59,59,59,59,59,255,255,255,0,128,224,224,224,254,254,254,0,14,14,14,14,240,240,248,252,252
    DEFB 252,252,252,0,14,14,14,14,14,14,14,1,1,1,1,1,1,1,1,255,255,0,127,64,94,82,82,255,255,0,255,129
    DEFB 189,165,165,94,76,94,64,127,0,255,0,189,153,189,129,255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2,254
    DEFB 0,255,0,112,0,112,112,112,112,112,113,59,59,59,63,0,127,255,255,113,112,0,112,112,112,254,0,255,0,3,3,3
    DEFB 0,0,0,252,252,252,252,0,254,255,255,14,0,14,14,14,14,14,142,255,0,192,192,192,0,0,0,142,14,0,14,14
    DEFB 14,127,0,1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0
    DEFB 248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,0,16,16,16,16,16,0,0,0,0,0,0,0
    DEFB 0,0,252,127,127,96,127,127,0,255,255,240,240,48,240,240,0,255,255,225,225,33,225,225,1,225,225,135,135,128,135,135
    DEFB 128,135,135,248,216,216,218,220,216,248,135,204,204,197,205,205,205,205,255,0,6,134,178,182,182,182,255,24,216,203,91,216
    DEFB 219,219,255,0,1,97,96,33,97,97,255,6,182,176,166,182,182,182,255,3,3,195,219,91,195,219,255,212,212,214,214,214
    DEFB 214,214,255,0,10,138,216,218,138,218,255,192,192,195,195,194,195,195,255,0,13,13,109,109,77,109,255,40,40,45,45,44
    DEFB 45,45,255,20,22,178,182,150,182,182,255,48,176,166,182,182,182,182,255,24,24,216,216,88,216,216,255,10,218,217,139,219
    DEFB 219,219,255,3,3,67,67,3,67,67,255,12,108,101,45,108,109,109,255,3,3,131,179,179,179,179,255,204,204,201,205,205
    DEFB 205,205,255,0,6,134,180,54,150,182,255,0,192,195,131,195,195,195,255,12,13,105,109,109,109,109,255,6,182,182,22,182
    DEFB 182,182,255,3,3,195,219,219,219,219,255,240,240,48,240,240,0,255,255,7,31,60,112,96,99,103,101,224,248,60,14,6
    DEFB 198,230,166,254,254,254,0,239,239,239,0,103,99,98,96,111,127,127,0,230,198,70,6,246,254,254,0,255,0,255,0,255
    DEFB 128,128,128,255,0,255,0,254,0,0,0,128,128,128,128,128,128,128,128,255,255,0,59,55,40,24,57,255,255,0,187,119
    DEFB 0,0,224,255,255,0,187,119,0,0,112,255,255,0,187,119,0,0,222,255,255,0,187,119,0,0,247,255,255,0,184,116
    DEFB 12,28,152,31,31,0,15,5,5,5,5,255,255,0,255,247,247,247,247,255,255,0,255,223,223,223,223,255,255,0,255,125
    DEFB 125,125,125,248,248,0,240,192,192,192,192,49,40,25,57,49,41,24,57,188,246,220,120,224,177,247,222,49,41,25,56,49
    DEFB 41,25,57,123,239,189,247,222,123,239,189,7,13,71,6,3,129,128,192,123,239,189,247,222,123,239,0,192,96,224,160,240
    DEFB 208,97,238,0,0,0,0,184,244,220,121,222,123,239,189,247,222,123,111,148,140,28,152,148,140,156,24,61,23,30,43,47
    DEFB 61,151,222,148,140,156,152,20,140,156,152,255,255,0,63,63,63,63,0,255,255,0,192,192,192,192,0,59,59,59,59,59
    DEFB 59,59,0,0,0,4,6,14,14,30,29,255,255,0,0,0,0,0,0,16,24,56,57,125,253,254,222,0,8,12,28,156
    DEFB 222,239,247,255,255,0,3,3,3,3,0,255,255,0,252,252,252,252,0,0,0,0,0,64,96,112,112,220,220,220,220,220
    DEFB 220,220,0,48,40,24,59,55,46,12,12,247,0,0,187,119,238,204,204,172,0,0,187,119,238,204,204,237,0,0,187,119
    DEFB 238,204,204,91,0,0,187,119,238,204,204,148,12,28,184,116,236,204,204,61,59,59,27,13,7,0,63,142,167,119,115,174
    DEFB 126,0,191,115,107,93,93,215,254,0,253,120,184,184,176,96,192,0,248,0,0,0,0,0,0,127,127,0,0,0,0,3
    DEFB 31,255,255,255,255,59,59,59,59,59,59,255,255,220,220,220,220,220,220,0,0,7,63,255,248,255,255,15,127,254,240,0
    DEFB 0,255,255,255,255,0,12,12,12,31,31,255,255,0,1,1,1,255,255,240,254,127,15,0,0,255,255,0,0,224,252,255
    DEFB 31,255,255,255,255,0,128,128,128,255,255,255,255,0,48,48,48,248,248,0,0,0,0,192,248,255,255,0,0,0,0,0
    DEFB 0,254,254,59,59,59,59,59,59,59,59,220,220,220,220,220,220,220,220,31,24,24,24,24,25,24,24,255,0,0,24,195
    DEFB 231,195,24,25,24,24,25,24,24,127,127,60,24,195,231,195,24,255,255,255,0,0,97,12,158,12,97,248,24,24,152,24
    DEFB 24,24,152,243,97,12,158,12,97,255,255,152,152,24,24,24,152,254,254,59,59,59,35,35,35,0,0,220,220,220,140,140
    DEFB 140,0,0,0,0,0,0,63,63,63,0,255,255,255,0,255,255,255,0,127,127,0,123,123,123,123,123,255,255,0,119,119
    DEFB 119,119,119,254,254,0,94,94,94,94,94,0,0,0,0,252,252,252,0,216,216,216,216,216,216,216,216,1,3,6,12,24
    DEFB 48,96,192,217,216,216,216,216,216,216,216,128,192,96,48,24,12,6,3,27,27,27,27,27,27,27,27,155,27,27,27,27
    DEFB 27,27,27,3,3,3,3,3,7,0,0,0,128,192,224,240,248,96,56,0,1,3,7,15,31,6,28,192,192,192,192,192
    DEFB 224,0,0,0,0,0,0,127,64,94,94,0,0,0,0,254,2,122,122,0,0,0,0,127,64,92,88,0,0,0,0,254
    DEFB 2,58,122,0,0,0,0,127,64,64,64,0,0,0,0,254,2,2,2,29,13,1,1,1,1,1,1,1,1,0,0,0
    DEFB 0,0,0,255,0,1,1,1,127,127,127,255,0,128,128,128,254,254,254,1,1,129,65,97,49,17,9,128,128,129,130,134
    DEFB 140,136,144,184,176,128,128,128,128,128,128,128,128,0,0,0,0,0,0,94,94,64,64,64,94,94,46,122,122,2,2,2
    DEFB 122,122,116,54,22,26,10,12,4,2,3,108,104,88,80,48,32,64,192,80,65,67,71,79,94,92,40,242,226,194,130,10
    DEFB 26,58,116,48,17,27,11,13,4,2,3,236,232,216,144,48,32,64,192,64,71,71,78,76,78,71,39,2,226,226,114,50
    DEFB 114,226,228,48,16,24,11,13,5,2,3,12,8,24,208,176,160,64,192,0,0,0,12,28,56,96,192,5,6,3,0,0
    DEFB 0,0,0,160,96,192,0,0,0,0,0,0,0,0,48,56,28,6,3,1,1,0,0,0,0,0,0,128,128,0,0,0
    DEFB 0,0,0,1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0,0,0,0,0,0,3,3,3,3,51,120,32,7
    DEFB 159,57,49,0,0,6,6,6,0,0,3,97,99,195,255,195,99,97,49,192,204,30,4,224,249,156,140,0,0,0,0,0
    DEFB 192,192,192,134,198,195,255,195,198,134,140,0,0,96,96,96,0,0,192,3,3,0,0,0,0,0,0,57,159,7,32,120
    DEFB 51,3,15,0,0,0,0,0,7,7,0,15,15,0,63,63,255,255,0,156,249,224,4,30,204,192,240,192,192,0,0,0
    DEFB 0,0,0,240,240,0,252,252,255,255,0,0,0,0,0,0,224,224,0,255,255,255,204,255,243,243,119,255,255,255,204,255
    DEFB 207,207,0,255,255,255,204,255,60,60,0,255,255,255,204,255,243,243,0,255,255,255,204,255,60,60,119,119,119,119,119,119
    DEFB 119,119,119,119,119,119,119,119,116,116,116,0,0,31,31,31,31,31,0,0,0,254,254,254,254,254,0,0,0,127,127,127
    DEFB 127,127,0,0,0,248,248,248,248,248,0,119,119,119,119,119,55,55,55,116,116,116,116,116,116,116,116,0,255,247,247,239
    DEFB 239,222,222,0,255,189,189,123,123,247,247,0,255,239,239,222,222,189,189,0,255,123,123,247,247,239,239,55,55,55,55,55
    DEFB 55,55,55,135,135,128,135,135,128,135,135,0,0,0,1,3,7,14,28,0,15,127,248,195,31,119,119,0,240,254,31,3
    DEFB 56,190,191,0,0,0,128,192,224,112,56,24,59,54,118,110,110,110,224,232,232,110,110,110,118,52,56,0,0,247,247,247
    DEFB 247,247,0,1,0,189,189,189,189,189,0,0,0,247,247,247,247,247,247,0,0,189,189,189,189,189,189,24,28,236,238,246
    DEFB 246,246,23,7,7,230,246,246,238,236,220,246,236,208,160,64,64,128,0,0,0,63,0,127,64,255,0,0,0,252,0,254
    DEFB 2,255,0,111,55,11,5,2,2,1,0,0,0,0,0,127,127,127,0,25,28,14,7,255,255,255,0,131,247,119,24,192
    DEFB 248,255,15,192,188,188,248,195,31,255,240,152,56,112,224,255,255,255,0,0,0,0,0,254,254,254,0,1,1,3,0,7
    DEFB 4,15,0,31,16,63,0,127,64,255,0,255,0,255,0,255,0,255,0,128,128,192,0,224,32,240,0,248,8,252,0,254
    DEFB 2,255,0,0,3,14,25,51,43,107,91,0,0,0,0,0,0,7,28,65,91,107,43,51,25,238,59,0,224,56,76,102
    DEFB 106,107,109,65,109,107,106,102,76,59,238,0,0,0,0,0,0,240,28,48,38,102,86,214,194,214,86,140,196,214,218,219
    DEFB 195,219,218,102,38,48,28,7,255,255,0,214,196,140,56,224,255,255,0,24,17,53,45,109,97,109,45,134,178,179,181,181
    DEFB 161,181,181,53,17,24,14,3,255,255,0,179,178,134,28,240,255,255,0,0,0,0,0,0,0,0,28,0,0,0,0,0
    DEFB 0,24,24,28,28,28,0,255,255,239,255,24,126,126,0,255,255,239,255,13,31,63,63,31,31,0,31,192,224,240,240,224
    DEFB 224,0,224,29,31,31,15,7,0,63,123,176,248,248,16,224,0,252,222,0,0,0,0,4,18,9,18,0,0,0,0,32
    DEFB 64,32,64,255,0,127,127,120,120,28,28,255,0,255,255,248,248,0,0,28,28,31,28,28,28,255,0,0,0,255,0,0
    DEFB 0,0,0,255,0,127,127,120,120,0,0,255,0,255,255,248,248,56,56,56,56,248,56,56,56,255,0,119,119,119,119,55
    DEFB 15,31,31,239,239,231,230,224,240,248,248,31,15,0,14,30,31,255,0,248,240,0,112,240,120,255,0,0,63,127,0,127
    DEFB 111,111,111,0,252,254,0,254,252,252,252,55,31,0,52,22,127,255,0,248,248,0,176,160,248,255,0,48,60,27,15,31
    DEFB 127,0,14,0,0,240,240,248,248,0,224,13,15,15,14,7,0,31,63,176,248,240,48,224,0,240,248,0,0,0,0,96
    DEFB 120,110,83,0,0,0,0,0,0,0,192,123,123,119,119,55,7,15,31,220,222,238,236,224,224,240,248,15,14,14,14,30
    DEFB 62,255,0,112,112,112,112,120,124,255,0,84,85,85,85,85,85,85,87,120,76,86,86,92,112,192,0,92,120,112,126,0
    DEFB 0,255,0,0,0,0,0,0,0,255,0,0,3,7,7,3,0,0,0,0,0,128,128,192,224,112,56,0,0,0,0,0
    DEFB 0,1,3,28,14,7,3,1,255,192,184,0,0,0,128,192,255,15,119,0,0,0,0,0,0,0,128,3,3,3,3,1
    DEFB 0,0,3,111,79,111,184,192,255,0,255,2,3,7,0,15,15,0,0,73,255,255,0,255,255,0,0,219,203,219,119,15
    DEFB 255,0,255,128,128,128,128,0,0,0,192,146,255,255,0,255,255,0,0,64,192,224,0,240,240,0,0,7,31,63,60,59
    DEFB 55,53,55,224,248,252,60,220,236,172,236,55,51,57,60,30,62,126,119,236,204,156,60,120,124,126,238,0,0,0,0,0
    DEFB 3,7,0,0,7,55,0,190,190,190,0,61,125,255,28,28,28,28,28,247,247,255,1,1,1,1,1,0,208,220,0,251
    DEFB 251,251,0,0,0,0,0,0,192,224,0,223,223,255,128,128,128,128,128,124,124,255,56,56,56,56,56,119,123,61,30,15
    DEFB 14,30,30,238,222,188,120,240,112,120,120,62,62,63,127,62,22,255,0,124,124,126,126,248,104,255,0,7,31,61,56,61
    DEFB 61,63,53,224,248,188,28,188,188,252,172,63,51,63,63,127,0,255,0,252,76,252,252,254,0,255,0,28,28,3,30,60
    DEFB 63,63,63,7,7,247,7,0,127,127,127,0,55,23,23,0,31,31,0,0,247,247,247,0,127,127,0,224,224,239,224,0
    DEFB 127,127,127,56,56,192,120,60,124,124,124,0,244,240,240,0,120,120,0,0,120,77,77,15,15,15,15,15,15,8,69,69
    DEFB 69,69,15,15,15,15,15,78,78,78,78,15,15,15,70,69,70,69,69,69,69,69,69,69,115,15,115,115,115,15,15,15
    DEFB 15,15,78,78,15,15,15,15,15,15,115,115,115,115,65,65,65,65,65,65,65,65,3,3,65,65,65,65,65,65,65,120
    DEFB 120,15,15,7,7,7,7,6,6,6,6,6,6,6,6,15,7,7,5,5,7,5,6,6,6,6,6,6,6,6,70,70
    DEFB 70,70,70,70,15,15,15,15,15,15,15,22,22,22,22,22,22,75,75,22,22,75,75,22,22,75,75,22,22,15,15,15
    DEFB 15,15,15,120,22,22,22,22,22,22,22,15,75,75,75,75,75,75,15,15,15,15,15,75,75,75,75,75,75,75,75,75
    DEFB 75,75,75,15,15,15,70,15,70,70,15,15,70,15,75,75,75,75,75,75,70,70,70,70,70,70,66,66,70,70,6,6
    DEFB 70,70,6,6,70,70,66,66,70,70,70,70,70,70,70,70,66,66,7,7,6,6,6,7,2,2,2,2,2,2,15,15
    DEFB 15,15,115,115,22,22,15,15,15,15,15,15,15,15,15,15,115,115,115,115,22,22,22,22,15,15,15,15,15,15,15,15
    DEFB 115,115,22,22,70,70,70,70,70,70,70,70,70,70,7,7,70,70,7,7,75,75,75,75,75,75,15,15,15,15,15,15
    DEFB 75,75,75,75,75,75,120,22,22,22,22,22,22,22,22,22,22,22,22,7,7,7,7,22,22,22,22,22,22,7,7,7
    DEFB 7,7,6,6,6,6,6,6,6,6,6,6,6,6,6,6,70,70,6,6,71,71,70,70,66,66,6,6,6,6,6,6
    DEFB 6,69,69,65,65,66,66,66,66,68,68,70,70,70,70,68,68,66,66,70,70,70,70,66,66,7,7,7,7,7,7,7
    DEFB 7,7,7,7,7,69,69,71,71,6,6,6,6,6,6,6,6,69,69,65,65,7,7,7,7,7,7,5,5,7,7,5
    DEFB 1,1,2,3,1,1,4,5,1,1,6,7,1,1,8,9,1,1,10,11,1,1,12,13,1,1,14,10,15,16,15,16
    DEFB 17,18,19,20,21,22,23,20,24,25,23,26,27,28,29,30,31,32,33,34,35,27,36,29,17,18,19,37,38,38,39,40
    DEFB 24,25,41,26,42,43,44,45,46,47,44,45,48,47,44,45,48,49,44,45,50,51,44,45,52,53,44,45,51,54,44,45
    DEFB 46,55,44,45,56,57,44,45,58,49,44,45,0,0,0,0,0,59,0,60,61,62,63,64,61,65,63,66,67,68,0,0
    DEFB 69,70,71,72,73,70,74,72,65,0,75,0,76,77,78,79,0,0,80,81,0,0,82,83,84,85,86,87,88,89,90,91
    DEFB 10,92,78,79,93,94,95,96,94,97,96,98,99,100,101,102,103,104,105,106,0,0,107,108,109,110,111,112,10,113,78,114
    DEFB 115,116,78,114,115,117,78,79,118,116,119,114,1,1,120,121,1,1,122,123,1,1,124,125,126,127,128,129,130,131,132,133
    DEFB 134,135,136,137,138,139,44,45,140,141,44,45,142,143,44,45,76,144,145,146,76,144,147,147,148,149,150,151,147,147,150,151
    DEFB 0,0,0,107,0,0,108,0,152,113,119,114,0,109,0,111,110,0,112,0,1,1,153,154,1,1,155,156,1,1,157,158
    DEFB 1,1,159,160,1,1,161,162,1,1,160,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,180,181,182
    DEFB 183,184,185,186,187,188,44,45,189,190,44,45,191,192,44,45,178,193,44,45,194,195,44,45,196,186,44,45,1,1,10,2
    DEFB 1,1,3,10,197,198,199,200,201,202,203,204,205,206,207,208,209,210,199,200,10,15,10,15,16,10,16,10,211,212,211,212
    DEFB 213,214,215,216,217,218,219,220,10,42,44,45,43,10,44,45,221,222,223,224,225,226,224,224,226,227,224,224,221,222,224,228
    DEFB 229,230,231,232,232,233,230,234,1,1,235,236,1,1,10,10,1,1,237,238,1,1,239,240,1,1,241,242,1,1,243,244
    DEFB 10,245,10,246,247,248,249,250,251,10,252,10,253,254,255,0,1,2,3,4,5,6,7,8,10,9,44,45,10,11,44,45
    DEFB 12,10,44,45,13,14,44,45,15,16,44,45,246,252,44,45,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32
    DEFB 1,1,33,34,1,1,35,36,1,1,34,37,38,0,39,40,0,0,41,42,0,38,43,44,45,46,44,45,47,48,44,45
    DEFB 49,50,44,45,0,0,0,0,152,92,119,79,51,144,119,114,1,1,10,52,1,1,53,54,1,1,55,10,1,1,4,5
    DEFB 1,1,6,7,1,1,8,9,10,56,10,57,58,59,60,61,62,10,63,10,17,64,19,0,0,0,65,66,67,25,0,26
    DEFB 68,69,44,45,70,71,44,45,72,73,44,45,46,74,46,75,76,76,76,76,77,49,78,49,0,79,80,81,82,0,83,84
    DEFB 85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,0,0,101,102,103,104,105,106,107,108,106,109,110,111,112,113
    DEFB 114,115,116,117,17,18,19,145,38,38,146,145,24,25,146,26,46,148,44,45,149,148,44,45,149,49,44,45,67,68,0,0
    DEFB 118,119,120,121,0,0,122,123,124,125,126,127,128,129,130,131,132,133,134,135,0,0,136,137,138,139,140,141,142,143,144,145
    DEFB 146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,169,172,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,64,85,85,4,5,1,5,5,0,85,85,85,85,80,80,80,81
    DEFB 80,84,5,5,5,0,0,1,64,80,16,0,0,0,68,85,17,4,80,1,5,5,5,68,85,17,84,81,85,85,85,85
    DEFB 80,85,85,85,85,0,0,0,0,0,0,0,85,80,85,85,85,80,85,85,85,85,85,85,85,85,85,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0,0,0,0,0,0,0,170,170
    DEFB 170,170,170,170,170,170,170,170,80,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,64,16,170,136,34
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,0,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,102,85,153,170,170,170,102,85,153,170,170,170,102,85,153,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,1,2,3,0,4
    DEFB 5,6,0,1,2,3,0,1,2,3,7,8,9,10,7,11,12,13,7,8,9,10,7,14,15,16,17,18,19,20,17,21
    DEFB 22,23,17,18,19,20,17,24,25,26,27,28,29,30,27,27,31,27,27,28,29,30,27,27,31,27,31,27,32,33,34,27
    DEFB 27,27,31,27,32,33,34,27,27,27,35,27,31,36,37,27,31,38,39,27,31,36,37,27,31,27,40,27,27,41,42,27
    DEFB 27,43,44,27,27,41,42,27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,47,48,48,48,48,48,48,48,49,27,31,50,48,48,48,48,0,51,52,53,0,1
    DEFB 2,3,0,51,52,53,0,51,52,53,7,54,55,56,7,8,9,10,7,54,55,56,7,54,55,56,17,57,58,59,17,18
    DEFB 19,20,17,57,58,59,17,57,58,59,27,27,31,27,27,28,29,30,27,27,31,27,27,27,31,27,31,27,27,27,31,27
    DEFB 32,33,34,27,27,27,31,27,27,27,27,27,31,60,61,60,31,27,60,61,60,61,60,61,60,61,31,27,27,62,63,62
    DEFB 27,27,62,63,62,63,62,63,62,63,27,27,31,27,27,27,31,27,27,27,31,27,27,64,65,66,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,67,68,66,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,0,69
    DEFB 70,71,0,1,2,3,0,72,73,74,7,8,9,10,7,75,76,77,7,8,9,10,7,78,79,80,17,18,19,20,17,81
    DEFB 82,83,17,18,19,20,17,84,85,86,27,28,29,30,27,27,31,27,27,28,29,30,27,27,31,66,31,27,32,33,34,27
    DEFB 27,27,31,27,32,33,34,27,27,66,60,61,60,61,60,27,31,27,27,60,61,60,61,27,31,66,62,63,62,63,62,27
    DEFB 27,27,31,62,63,62,63,27,27,66,40,27,31,27,27,27,31,27,27,27,31,27,27,27,45,66,40,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,46,66,40,27,31,50,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,87,88
    DEFB 89,90,91,92,87,88,0,1,2,3,7,8,9,10,93,94,95,96,97,95,93,94,7,8,9,10,17,18,19,20,98,99
    DEFB 100,101,102,103,98,99,17,18,19,20,40,28,29,30,27,27,31,104,105,27,31,27,27,28,29,66,40,27,32,33,34,27
    DEFB 27,104,105,27,27,27,31,27,32,66,40,27,31,60,61,60,31,104,105,27,60,61,60,27,31,66,40,27,27,62,63,62
    DEFB 27,104,105,27,62,63,62,27,27,66,40,45,31,27,27,27,31,104,105,27,31,27,27,27,31,66,40,46,27,27,31,27
    DEFB 27,104,105,27,27,27,31,27,27,66,47,48,48,48,48,48,48,48,48,48,48,48,49,27,31,66,0,106,107,108,0,109
    DEFB 110,111,0,106,107,108,0,1,2,3,7,112,113,114,7,115,116,117,7,112,113,114,7,8,9,10,17,118,119,120,17,121
    DEFB 122,123,17,118,119,120,17,18,19,20,40,27,31,27,27,27,31,27,27,27,31,27,27,28,29,30,40,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,32,33,40,27,31,124,125,27,31,27,60,61,60,61,60,27,31,27,40,27,27,126,127,27
    DEFB 27,27,62,63,62,63,62,27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,47,48,48,48,49,27,31,50,48,48,48,48,48,48,48,48,0,69,70,71,0,1
    DEFB 2,3,0,69,70,71,0,1,2,3,7,75,76,77,7,8,9,10,7,75,76,77,7,8,9,10,17,81,82,83,17,18
    DEFB 19,20,17,81,82,83,17,18,19,20,27,27,31,27,27,28,29,30,27,27,31,27,27,28,29,30,31,27,27,27,31,27
    DEFB 32,33,34,27,27,27,31,27,32,33,60,61,60,61,60,27,31,38,39,27,31,60,61,60,61,60,62,63,62,63,62,27
    DEFB 27,43,44,27,27,62,63,62,63,62,27,27,31,27,27,27,31,27,27,27,31,27,27,64,65,66,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,67,68,66,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,128,129,130,0,1
    DEFB 2,3,0,128,129,130,0,1,2,3,7,131,132,133,7,8,9,10,7,131,132,133,7,8,9,10,17,134,135,136,17,18
    DEFB 19,20,17,134,135,136,17,18,19,20,27,27,31,27,27,28,29,30,27,27,31,27,27,28,29,66,31,27,27,27,31,27
    DEFB 32,33,34,27,27,27,31,27,32,66,60,61,60,61,27,27,31,60,61,60,61,27,27,27,31,137,62,63,62,63,31,27
    DEFB 27,62,63,62,63,27,31,27,27,137,40,64,65,27,27,27,31,27,138,27,31,27,27,27,31,27,40,67,68,27,31,27
    DEFB 27,27,138,27,27,27,31,27,27,27,47,48,48,48,48,48,48,48,47,48,48,48,49,27,31,50,0,1,2,3,0,128
    DEFB 129,130,0,72,73,74,0,69,70,71,7,8,9,10,7,131,132,133,7,78,79,80,7,75,76,77,17,18,19,20,17,134
    DEFB 135,136,17,84,85,86,17,81,82,83,40,28,29,30,27,27,31,27,27,27,31,27,27,27,31,27,40,27,32,33,34,27
    DEFB 27,27,31,27,27,27,31,27,27,27,137,27,31,60,61,60,61,60,61,60,61,60,61,27,31,139,137,27,27,62,63,62
    DEFB 63,62,63,62,63,62,63,27,27,66,27,27,31,27,27,27,31,138,27,27,31,27,27,27,45,66,31,27,27,27,31,27
    DEFB 27,138,31,27,27,27,31,27,46,66,48,48,48,48,48,48,48,47,48,48,48,48,48,48,48,47,0,140,141,142,0,1
    DEFB 2,3,0,143,144,145,0,140,141,142,7,146,147,148,7,8,9,10,7,149,150,151,7,146,147,148,17,152,153,154,17,18
    DEFB 19,20,17,155,156,157,17,152,153,154,40,27,31,27,27,28,29,30,27,27,31,27,27,27,31,66,40,27,27,27,31,27
    DEFB 32,33,34,27,27,27,31,27,27,66,40,27,31,158,159,27,31,27,60,61,60,61,60,27,31,137,40,27,27,160,161,27
    DEFB 27,27,62,63,62,63,62,27,27,137,40,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,47,49,31,27,50,48,48,48,48,48,48,48,48,48,48,48,0,72,73,74,0,140
    DEFB 141,142,0,72,73,74,0,1,2,3,7,78,79,80,7,146,147,148,7,78,79,80,7,8,9,10,17,84,85,86,17,152
    DEFB 153,154,17,84,85,86,17,18,19,20,40,27,31,27,27,27,31,27,27,27,31,138,27,28,29,30,40,27,27,27,31,27
    DEFB 27,27,31,27,27,138,31,27,32,33,137,27,31,162,162,27,31,163,164,27,31,60,61,27,31,27,137,27,27,165,166,27
    DEFB 27,167,168,27,27,62,63,27,27,27,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,0,143,144,145,0,1
    DEFB 2,3,0,1,2,3,0,1,2,3,7,149,150,151,7,14,15,16,7,169,170,171,7,14,15,16,17,155,156,157,17,24
    DEFB 25,26,17,172,173,174,17,24,25,26,27,27,31,27,27,138,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,138
    DEFB 27,27,31,27,27,27,31,27,27,27,27,27,60,61,60,61,60,27,27,27,60,61,60,61,60,61,31,27,62,63,62,63
    DEFB 62,27,31,27,62,63,62,63,62,63,27,27,31,27,27,27,31,27,27,27,31,27,27,64,65,66,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,67,68,66,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,0,1
    DEFB 2,3,0,1,2,3,0,143,144,145,7,8,9,10,7,14,15,16,7,8,9,10,7,149,150,151,17,18,19,20,17,24
    DEFB 25,26,17,18,19,20,17,155,156,157,27,28,29,30,27,27,31,27,27,138,29,30,27,137,175,27,31,27,32,33,34,27
    DEFB 27,27,31,138,32,33,34,27,27,27,60,61,60,61,60,61,31,27,60,61,60,61,60,27,31,139,62,63,62,63,62,63
    DEFB 27,27,62,63,62,63,62,27,27,66,40,64,65,27,27,27,31,27,27,27,31,27,27,27,31,66,40,67,68,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,66,47,48,48,48,48,49,31,27,50,48,48,48,48,48,48,47,0,1,2,3,0,1
    DEFB 2,3,0,1,2,3,0,143,144,145,7,8,9,10,7,14,15,16,7,8,9,10,7,149,150,151,17,18,19,20,17,24
    DEFB 25,26,17,18,19,20,17,155,156,157,27,28,29,30,27,27,31,27,27,138,29,30,27,27,31,27,31,27,32,33,34,27
    DEFB 27,27,31,138,32,33,34,27,27,27,60,61,60,61,60,61,31,27,60,61,60,61,60,27,31,139,62,63,62,63,62,63
    DEFB 27,27,62,63,62,63,62,27,27,66,40,64,65,27,27,27,31,27,27,27,31,27,27,27,31,66,40,67,68,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,66,47,48,48,48,48,49,31,27,50,48,48,48,48,48,48,47,0,1,2,3,0,143
    DEFB 144,145,0,72,73,74,0,1,2,3,7,14,15,16,7,149,150,151,7,78,79,80,7,14,15,16,17,24,25,26,17,155
    DEFB 156,157,17,84,85,86,17,24,25,26,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,35,27,31,162,162,162,162,27,27,176,177,27,27,27,31,27,40,27,27,165,166,165
    DEFB 166,27,31,178,179,27,31,27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,27,47,48,48,48,48,48,48,48,48,48,49,27,27,50,48,48,0,106,107,108,0,69
    DEFB 70,71,0,109,110,111,0,69,70,71,7,112,113,114,7,75,76,77,7,115,116,117,7,75,76,77,17,118,119,120,17,81
    DEFB 82,83,17,121,122,123,17,81,82,83,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,66,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,66,27,27,60,61,60,27,31,38,39,27,31,60,61,27,31,137,31,27,62,63,62,27
    DEFB 27,43,44,27,27,62,63,27,27,137,27,27,31,27,27,27,31,27,27,27,31,138,27,27,31,27,31,27,27,27,31,27
    DEFB 27,27,31,27,27,138,31,27,27,27,48,48,48,48,48,48,48,48,48,48,48,47,48,48,48,48,0,106,107,108,0,1
    DEFB 2,3,0,109,110,111,0,143,144,145,7,112,113,114,7,8,9,10,7,115,116,117,7,149,150,151,17,118,119,120,17,18
    DEFB 19,20,17,121,122,123,17,155,156,157,40,27,31,27,138,28,29,30,27,27,31,27,27,27,31,27,40,27,27,27,138,27
    DEFB 32,33,34,27,27,27,31,27,27,27,137,27,31,60,61,60,31,27,180,181,31,27,27,27,31,139,137,27,27,62,63,62
    DEFB 27,27,182,183,27,27,31,27,27,66,27,27,31,27,27,27,31,27,27,27,31,27,27,27,45,66,31,27,27,27,31,27
    DEFB 27,27,31,27,27,27,31,27,46,66,48,48,48,48,48,49,31,27,50,48,48,48,48,48,48,47,0,1,2,3,0,1
    DEFB 2,3,0,1,2,3,0,1,2,3,7,8,9,10,7,8,9,10,7,8,9,10,7,8,9,10,17,18,19,20,17,18
    DEFB 19,20,17,18,19,20,17,18,19,20,27,28,29,30,27,28,29,30,27,28,29,30,27,28,29,66,31,27,32,33,34,27
    DEFB 32,33,34,27,32,33,34,27,32,66,60,61,60,27,27,184,137,27,27,185,186,27,27,60,61,60,62,63,62,27,31,187
    DEFB 188,27,31,189,190,27,31,62,63,62,40,64,65,27,27,27,31,27,27,27,31,27,27,27,31,66,40,67,68,27,31,27
    DEFB 27,27,31,27,27,27,31,27,27,66,47,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47
    SECTION BANK_3
    DEFB 24,192,208,206,167,208,135,212,127,213,119,214,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 127,127,96,127,127,0,255,255,240,240,48,240,240,0,255,255,252,0,0,8,4,4,0,0,15,31,63,0,55,55,55,0
    DEFB 240,248,252,0,184,184,184,0,255,192,192,192,192,128,0,0,255,255,255,127,127,127,127,127,255,255,255,252,248,243,231,236
    DEFB 255,255,255,63,31,47,135,215,255,255,255,254,254,254,254,254,0,0,0,0,0,0,0,1,0,0,5,15,62,127,191,253
    DEFB 31,255,255,255,255,199,120,0,248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191,0,0,0,0,0,0,0,128
    DEFB 61,61,61,0,127,255,0,119,119,119,0,125,125,125,0,119,184,184,184,0,254,255,0,188,252,0,0,80,40,4,0,0
    DEFB 188,188,0,220,220,220,0,188,127,127,127,127,127,126,126,126,236,231,240,251,0,127,225,204,126,126,126,127,127,125,56,16
    DEFB 222,225,127,0,255,252,248,112,199,151,55,119,55,135,252,113,254,254,254,254,254,254,254,254,7,215,215,31,255,127,62,28
    DEFB 254,254,254,254,254,124,56,16,3,7,15,11,28,63,62,63,61,70,120,250,250,252,252,0,246,236,208,160,64,64,128,0
    DEFB 0,0,63,0,127,64,255,0,111,55,11,5,2,2,1,0,0,0,252,0,254,2,255,0,192,224,240,208,56,252,124,252
    DEFB 188,98,30,95,95,63,63,0,119,119,0,255,255,0,247,247,255,0,255,0,255,128,128,128,247,0,251,251,251,0,255,255
    DEFB 188,188,0,255,255,0,222,222,222,0,223,223,223,0,255,255,255,0,255,0,254,0,0,0,252,252,252,252,252,252,252,0
    DEFB 1,1,3,0,7,4,15,0,255,0,255,0,255,0,255,0,31,16,63,0,127,64,255,0,128,128,192,0,224,32,240,0
    DEFB 248,8,252,0,254,2,255,0,63,63,63,63,63,63,63,0,0,0,2,74,110,44,56,0,225,225,33,225,225,1,225,225
    DEFB 0,0,0,2,4,0,0,255,31,27,27,27,27,27,31,225,24,24,24,126,24,24,24,24,53,94,107,29,6,58,47,1
    DEFB 232,188,214,120,32,244,94,128,7,31,31,127,0,29,29,31,192,240,240,252,0,224,184,248,31,15,7,0,61,125,125,123
    DEFB 16,224,192,0,236,238,239,247,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,6,11,13,3,0,0,0,0
    DEFB 160,208,112,128,0,0,0,0,123,115,115,51,0,7,15,15,247,246,240,240,0,240,240,120,14,14,14,0,30,31,255,0
    DEFB 56,56,56,0,60,62,255,0,2,3,7,23,31,59,53,55,0,0,32,160,176,248,184,120,31,0,115,31,115,0,255,0
    DEFB 176,0,204,184,204,0,255,0,1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7
    DEFB 112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,0,16,16,16,16,16,0,0
    DEFB 0,0,0,0,0,0,0,252,127,127,96,127,127,0,255,255,240,240,48,240,240,0,255,255,225,225,33,225,225,1,225,225
    DEFB 135,135,128,135,135,128,135,135,248,216,216,218,220,216,248,135,7,63,127,255,255,255,255,0,31,31,31,31,31,31,31,0
    DEFB 252,252,60,132,196,248,255,254,15,3,3,3,3,0,255,47,227,227,227,227,227,227,227,0,224,252,252,252,252,252,252,0
    DEFB 240,0,0,0,0,0,255,240,128,128,128,129,131,28,232,8,0,0,0,0,127,64,94,94,0,0,0,0,254,2,122,122
    DEFB 0,0,0,0,127,64,92,88,0,0,0,0,254,2,58,122,0,0,0,0,127,64,64,64,0,0,0,0,254,2,2,2
    DEFB 126,62,166,192,248,255,252,252,32,32,32,32,0,255,15,3,60,132,196,248,255,254,126,62,24,24,24,126,24,24,24,24
    DEFB 16,16,16,16,0,255,240,0,8,8,9,3,28,224,128,128,0,0,0,0,255,240,16,16,128,129,131,28,232,8,8,8
    DEFB 94,94,64,64,64,94,94,46,54,22,26,10,12,4,2,3,122,122,2,2,2,122,122,116,80,65,67,71,79,94,92,40
    DEFB 108,104,88,80,48,32,64,192,48,17,27,11,13,4,2,3,242,226,194,130,10,26,58,116,64,71,71,78,76,78,71,39
    DEFB 236,232,216,144,48,32,64,192,48,16,24,11,13,5,2,3,2,226,226,114,50,114,226,228,12,8,24,208,176,160,64,192
    DEFB 166,192,248,255,252,252,60,132,32,32,0,255,15,3,3,3,135,112,15,0,0,128,192,56,255,15,128,255,0,0,0,0
    DEFB 16,16,0,255,240,0,0,0,9,3,28,224,128,128,128,129,255,240,1,255,0,0,0,0,225,14,240,0,0,1,3,28
    DEFB 1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0,1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0
    DEFB 135,135,128,135,135,128,135,135,128,128,128,128,128,128,128,128,3,3,3,3,3,7,0,0,0,128,192,224,240,248,96,56
    DEFB 0,1,3,7,15,31,6,28,192,192,192,192,192,224,0,0,29,13,1,1,1,1,1,1,255,0,1,1,1,127,127,127
    DEFB 1,1,129,65,97,49,17,9,255,0,128,128,128,254,254,254,184,176,128,128,128,128,128,128,128,128,129,130,134,140,136,144
    DEFB 0,0,0,12,28,56,96,192,5,6,3,0,0,0,0,0,160,96,192,0,0,0,0,0,0,0,0,48,56,28,6,3
    DEFB 127,127,96,96,127,127,96,96,254,254,6,6,254,254,6,6,98,96,96,127,127,96,96,98,38,6,6,254,254,6,6,38
    DEFB 103,103,110,110,110,102,103,96,230,230,118,118,118,102,230,6,96,127,127,96,96,98,127,127,6,254,254,6,6,38,254,254
    DEFB 15,15,15,0,0,63,127,255,255,255,255,0,0,223,223,223,255,255,255,0,0,253,253,253,240,240,240,0,0,252,254,255
    DEFB 1,0,15,31,63,0,255,255,251,251,251,251,251,251,251,0,255,0,247,247,247,0,255,255,223,0,255,255,255,0,255,255
    DEFB 0,0,4,6,14,14,30,29,16,24,56,57,125,253,254,222,253,0,127,127,127,0,255,255,0,8,12,28,156,222,239,247
    DEFB 0,0,0,0,64,96,112,112,128,0,240,248,252,0,255,255,223,223,223,223,223,223,223,0,251,251,251,251,251,251,251,0
    DEFB 61,59,59,27,13,7,0,63,142,167,119,115,174,126,0,191,127,127,0,247,247,247,0,0,115,107,93,93,215,254,0,253
    DEFB 120,184,184,176,96,192,0,248,15,31,31,30,29,29,31,14,192,224,224,0,176,184,248,16,15,7,0,61,125,125,121,123
    DEFB 240,224,0,238,239,239,231,247,0,0,0,0,0,0,32,240,112,119,119,55,7,15,15,15,14,236,236,224,224,240,240,240
    DEFB 0,14,14,14,15,15,255,0,0,112,112,112,120,120,255,0,1,0,0,127,255,63,15,3,240,96,0,254,255,254,248,192
    DEFB 3,7,15,31,0,255,255,0,192,224,240,248,0,255,255,0,0,15,127,255,255,255,255,0,191,63,15,128,240,239,239,239
    DEFB 188,188,188,156,0,224,255,248,252,252,252,252,252,252,252,0,4,4,4,4,4,0,255,0,127,127,127,127,127,127,127,0
    DEFB 143,143,143,143,143,143,143,0,254,16,16,16,16,0,255,254,0,0,0,0,0,0,255,128,240,241,241,241,241,241,241,0
    DEFB 0,240,254,254,254,254,254,0,64,64,64,64,64,7,252,4,0,0,0,1,14,240,0,0,24,36,24,152,212,212,173,146
    DEFB 255,0,217,217,0,255,127,0,3,5,3,69,169,169,41,17,255,0,219,219,0,255,255,0,111,15,128,240,191,191,191,63
    DEFB 248,248,24,8,224,191,188,188,15,128,240,239,239,239,111,15,188,156,0,224,255,248,248,248,0,0,0,0,0,255,4,4
    DEFB 96,96,96,96,0,255,127,0,0,0,0,0,0,255,254,16,128,128,128,128,0,255,0,0,4,4,4,0,7,252,64,64
    DEFB 0,0,1,14,240,0,0,0,64,64,64,7,252,4,4,4,0,1,14,240,0,0,0,0,0,0,0,0,0,0,0,2
    DEFB 0,0,0,1,7,23,119,251,3,3,25,61,126,255,255,127,251,253,252,248,241,71,159,62,0,7,111,239,247,247,247,250
    DEFB 111,239,239,239,239,239,247,0,240,131,31,127,248,192,0,0,63,255,255,0,0,0,0,0,238,239,239,239,239,239,255,0
    DEFB 0,224,238,207,223,223,223,63,252,255,255,0,0,0,0,0,15,193,248,254,31,3,0,0,0,0,0,128,192,216,222,191
    DEFB 191,127,127,30,142,225,249,124,128,160,120,124,254,255,254,253,0,0,0,0,0,0,128,192,128,240,191,191,191,63,15,128
    DEFB 24,8,224,191,188,188,188,156,240,239,239,239,111,15,128,240,0,224,255,248,248,248,24,8,4,0,7,252,64,64,64,64
    DEFB 1,14,240,0,0,0,0,1,64,7,252,4,4,4,4,0,14,240,0,0,0,0,1,14,3,7,15,31,31,15,39,121
    DEFB 0,0,0,1,0,3,3,3,126,254,254,252,252,25,225,251,62,152,233,243,231,206,156,188,120,240,192,128,0,0,0,0
    DEFB 56,112,112,224,192,192,128,128,24,24,0,251,251,24,24,24,30,15,3,1,0,0,0,0,123,23,143,207,231,115,57,60
    DEFB 28,14,14,7,3,3,1,1,192,224,240,248,240,204,156,126,254,127,127,63,56,135,159,223,0,0,0,0,128,192,192,192
    DEFB 191,191,191,63,15,128,240,239,224,191,188,188,188,156,0,224,224,63,1,0,0,128,112,15,63,0,255,0,0,0,0,224
    DEFB 0,255,4,4,4,4,4,0,0,255,127,0,0,0,0,0,255,0,192,127,0,0,0,0,255,127,0,255,0,0,0,0
    DEFB 0,255,254,16,16,16,16,0,0,255,0,0,0,0,0,0,255,254,0,255,0,0,0,0,255,0,3,254,0,0,0,0
    DEFB 7,252,64,64,64,64,64,7,240,0,0,0,0,1,14,240,252,0,255,0,0,0,0,7,7,252,128,0,0,1,14,240
    DEFB 3,7,7,7,0,15,15,15,243,243,247,231,230,6,238,238,15,15,15,15,15,15,15,0,238,238,238,238,206,206,206,14
    DEFB 128,0,0,0,0,0,0,0,24,24,0,251,24,24,24,0,1,0,0,0,0,0,0,0,207,207,239,231,96,103,119,119
    DEFB 192,224,224,0,224,240,240,240,119,119,119,112,115,115,115,112,240,240,240,0,240,240,240,0,0,3,0,0,0,3,0,0
    DEFB 2,0,0,0,0,0,0,1,0,248,8,8,8,240,0,0,0,255,128,128,128,255,0,0,63,32,32,32,63,0,0,252
    DEFB 241,17,17,17,225,0,0,127,0,199,68,68,68,135,0,0,0,254,2,2,2,252,0,0,255,0,0,0,255,0,0,227
    DEFB 143,136,136,136,15,0,0,255,0,63,32,32,32,63,0,0,0,241,17,17,17,225,0,0,252,4,4,4,248,0,0,31
    DEFB 127,64,64,64,127,0,0,248,0,255,0,0,0,255,0,0,0,143,136,136,136,15,0,0,227,34,34,34,195,0,0,255
    DEFB 255,1,1,1,254,0,0,199,0,192,0,0,0,192,0,0,0,0,0,0,0,0,0,128,4,4,4,248,0,0,31,16
    DEFB 64,64,64,127,0,0,248,8,16,16,31,0,0,126,2,0,8,8,240,0,0,63,32,0,34,34,34,195,0,0,255,128
    DEFB 1,1,1,254,0,0,199,68,128,128,255,0,0,241,17,0,68,68,135,0,0,255,0,0,16,16,16,31,0,0,254,2
    DEFB 8,8,8,240,0,0,63,32,2,2,252,0,0,143,136,0,32,32,63,0,0,252,4,0,128,128,128,255,0,0,241,17
    DEFB 68,68,68,135,0,0,255,0,17,17,225,0,0,127,64,0,0,0,254,0,0,226,34,0,0,255,255,0,254,254,0,0
    DEFB 0,255,255,0,127,127,0,0,0,15,208,0,0,188,67,0,0,128,97,30,0,3,140,112,255,192,192,208,192,192,0,0
    DEFB 255,0,0,0,0,0,0,0,255,0,0,2,0,0,0,0,255,3,3,35,3,3,0,0,0,224,24,7,0,0,227,28
    DEFB 0,3,116,128,0,239,16,0,0,0,29,224,0,59,196,0,0,248,6,1,0,192,56,7,1,3,27,30,15,30,59,30
    DEFB 128,192,216,248,112,248,92,248,9,1,0,0,0,0,0,0,48,0,0,0,0,0,0,0,128,192,216,248,112,248,93,227
    DEFB 27,31,14,31,58,31,12,0,1,3,27,30,15,30,187,198,209,108,239,109,214,119,147,128,48,0,0,192,224,96,176,112
    DEFB 128,192,216,248,112,250,85,227,1,12,15,13,6,7,3,0,27,31,14,223,186,95,172,112,1,3,27,30,239,30,187,198
    DEFB 217,121,240,120,220,120,144,128,1,3,27,30,15,30,59,30,128,192,216,248,112,248,92,248,128,192,216,248,112,248,93,227
    DEFB 1,3,27,30,15,30,187,198,176,192,216,248,112,248,92,248,176,192,216,248,112,250,85,227,1,3,27,30,239,30,187,198
    DEFB 0,0,1,1,3,7,31,0,62,62,28,60,108,92,120,0,22,125,255,255,248,224,128,0,248,246,253,255,31,7,1,0
    DEFB 0,0,48,88,48,0,0,0,0,0,12,26,12,0,0,0,0,0,128,192,224,240,232,0,116,108,60,62,62,62,30,0
    DEFB 120,120,120,120,120,120,120,0,30,30,30,30,30,30,30,0,255,255,0,255,255,0,128,128,224,224,0,224,224,0,8,28
    DEFB 255,0,0,0,0,0,0,0,240,208,224,128,134,135,129,135,4,8,24,24,28,15,7,0,0,0,4,0,0,64,128,0
    DEFB 127,127,0,127,31,0,16,32,224,224,0,224,224,0,0,0,15,10,12,14,96,192,192,96,255,128,128,128,128,128,128,128
    DEFB 255,1,1,1,0,0,0,0,255,128,128,128,129,129,128,128,192,128,192,192,168,144,156,148,240,96,32,96,192,192,195,59
    DEFB 0,0,0,0,0,0,119,247,3,1,0,1,20,56,48,40,0,0,192,240,232,0,239,239,15,14,6,10,0,1,5,198
    DEFB 255,0,0,0,0,128,0,0,255,128,128,128,128,147,191,0,255,0,0,1,22,126,126,0,223,223,0,223,253,253,253,0
    DEFB 191,191,0,191,251,251,251,0,126,126,0,126,247,247,247,0,255,248,0,253,239,239,239,0,255,224,0,248,223,223,223,0
    DEFB 255,0,0,0,0,0,128,0,0,0,0,36,7,156,255,255,0,0,0,144,128,192,248,248,255,0,45,45,45,45,45,45
    DEFB 248,0,160,160,160,160,160,160,45,45,45,45,45,45,45,45,160,160,160,161,161,160,161,161,45,45,45,255,255,255,255,0
    DEFB 160,161,161,248,249,249,248,0,0,0,0,251,251,0,251,251,0,0,0,247,247,5,240,240,0,251,251,0,251,251,0,0
    DEFB 0,240,240,5,247,247,0,0,3,7,15,8,11,12,7,3,120,252,180,180,253,180,180,120,0,63,255,255,255,255,120,119
    DEFB 192,224,240,16,80,48,224,192,0,252,255,255,255,252,30,238,6,15,30,60,184,248,112,0,120,48,0,0,0,0,0,0
    DEFB 111,110,109,109,110,111,55,56,1,1,1,1,1,7,63,0,246,118,182,182,118,246,236,28,128,128,128,128,128,224,252,0
    DEFB 0,0,0,0,0,3,7,0,0,7,55,0,190,190,190,0,61,125,255,28,28,28,28,28,247,247,255,1,1,1,1,1
    DEFB 0,208,220,0,251,251,251,0,0,0,0,0,0,192,224,0,223,223,255,128,128,128,128,128,124,124,255,56,56,56,56,56
    DEFB 28,28,3,30,60,63,63,63,7,7,247,7,0,127,127,127,0,55,23,23,0,31,31,0,0,247,247,247,0,127,127,0
    DEFB 224,224,239,224,0,127,127,127,56,56,192,120,60,124,124,124,0,244,240,240,0,120,120,0,127,255,254,224,227,227,227,195
    DEFB 191,127,255,0,12,12,12,12,223,191,127,0,48,48,48,48,239,223,191,0,195,195,195,195,247,239,223,0,12,12,12,12
    DEFB 251,247,239,7,55,55,55,54,163,99,227,227,227,227,227,255,12,12,12,12,12,12,12,255,195,163,99,227,227,227,227,227
    DEFB 12,12,12,12,12,12,12,12,0,48,120,76,48,0,0,0,0,12,30,50,12,0,0,0,48,48,48,48,48,48,48,48
    DEFB 195,195,195,195,195,195,195,195,53,51,55,55,55,55,55,255,54,53,51,55,55,55,55,55,227,195,163,99,227,227,227,227
    DEFB 55,54,53,51,55,55,55,55,0,63,63,60,63,59,57,56,0,255,255,0,0,128,192,192,56,56,56,56,56,56,56,56
    DEFB 0,1,1,1,1,1,1,1,0,255,255,16,16,56,68,254,0,128,128,0,0,0,0,0,186,41,125,57,17,125,187,85
    DEFB 0,0,0,0,0,1,0,6,0,3,15,29,127,231,1,3,15,31,63,127,123,117,106,84,7,143,222,251,247,239,95,63
    DEFB 0,192,240,248,248,252,254,255,255,255,255,255,239,215,171,85,128,192,192,224,240,240,240,240,1,1,1,1,0,0,0,0
    DEFB 56,56,124,126,255,111,247,0,0,0,0,0,0,96,248,0,57,109,69,131,254,124,0,0,40,0,0,0,0,0,0,3
    DEFB 126,124,60,26,18,54,255,255,0,3,3,1,3,7,15,0,0,123,255,255,255,255,255,0,168,0,0,0,0,0,240,252
    DEFB 240,112,56,24,0,0,0,0,0,120,252,248,252,254,255,0,0,120,120,22,77,77,22,115,115,115,115,22,22,22,22,22
    DEFB 22,77,77,77,22,77,115,115,115,115,115,115,115,115,22,22,6,7,6,7,22,22,77,22,77,77,77,22,22,7,7,7
    DEFB 7,7,22,4,120,22,22,70,20,20,70,70,70,70,16,22,20,20,69,69,71,71,70,70,70,70,70,70,70,70,70,70
    DEFB 22,22,22,22,22,22,22,7,7,77,77,7,7,77,77,115,115,22,22,22,22,77,77,77,78,77,77,77,77,115,115,115
    DEFB 22,115,22,22,22,22,22,22,22,77,77,77,77,77,77,77,77,115,115,22,22,120,22,22,22,22,22,22,22,22,22,22
    DEFB 22,22,22,22,22,69,69,69,69,70,70,69,69,22,22,22,22,22,22,22,22,70,70,22,70,70,22,22,7,70,70,7
    DEFB 70,70,6,6,6,6,5,71,71,66,66,5,5,5,5,7,77,77,7,77,7,7,77,77,7,7,77,77,65,65,65,65
    DEFB 77,77,77,77,77,77,77,77,77,77,77,77,22,22,22,22,22,22,6,6,22,22,6,6,22,22,22,22,77,77,77,77
    DEFB 77,77,77,77,22,22,22,22,6,6,6,6,22,6,22,22,22,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77
    DEFB 77,22,22,22,6,6,6,6,22,22,22,22,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,15,15,77,77,6,6,6,6,77,77,77,77,96,96,32,32
    DEFB 96,32,96,32,32,96,32,32,96,32,32,32,32,32,32,32,32,22,22,22,22,66,66,22,22,22,22,22,22,22,22,70
    DEFB 70,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,22,7,7,7,7,7,7,7,7,7,7
    DEFB 7,7,7,6,6,7,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,7,7,5,5,7,7,5,75,75,75,75
    DEFB 75,75,75,75,75,75,66,66,75,75,75,75,75,75,6,6,6,6,6,6,6,67,67,67,67,67,67,67,6,6,6,6
    DEFB 67,67,7,7,67,67,7,1,2,3,4,1,2,5,6,1,2,3,6,1,2,7,8,1,2,9,10,1,2,4,5,1
    DEFB 2,3,11,1,2,12,13,1,2,14,15,1,2,16,4,6,17,3,18,19,20,21,6,6,20,3,6,22,23,24,25,26
    DEFB 27,28,29,17,19,18,21,6,30,3,31,32,0,0,33,0,34,35,0,36,17,37,18,6,38,39,40,41,20,42,43,6
    DEFB 20,39,43,38,41,40,42,6,44,39,44,45,46,47,46,46,48,46,49,50,38,50,40,0,51,0,0,0,0,0,0,0
    DEFB 0,0,51,1,52,53,54,1,2,55,6,1,2,56,57,58,59,60,61,0,0,0,0,62,63,53,54,64,65,39,43,66
    DEFB 67,68,69,70,71,72,73,0,0,74,75,76,77,78,79,51,0,0,0,62,80,53,81,82,83,53,81,82,84,53,54,85
    DEFB 83,86,81,87,88,89,90,91,92,93,94,1,87,3,89,88,91,90,93,92,2,94,6,1,2,3,95,1,2,96,97,1
    DEFB 2,98,99,1,2,100,6,1,2,3,7,1,2,8,9,1,2,10,6,101,102,103,104,105,106,107,108,6,101,3,103,102
    DEFB 105,104,107,106,20,108,6,6,109,3,110,111,112,113,114,115,116,117,118,119,20,120,6,6,22,3,24,23,26,25,28,27
    DEFB 20,29,6,121,122,123,124,125,126,127,128,6,121,39,123,122,125,124,127,126,20,128,43,6,129,39,43,130,131,39,43,132
    DEFB 131,39,43,132,20,39,43,1,2,3,56,1,2,57,6,1,2,3,55,133,2,86,81,6,64,39,43,65,20,39,43,134
    DEFB 80,86,81,1,2,3,135,1,2,136,62,1,2,62,137,1,2,138,6,6,62,3,62,139,140,131,141,142,143,144,132,62
    DEFB 20,62,6,6,62,39,43,145,146,39,43,147,148,39,43,62,20,39,43,134,63,86,54,1,2,57,55,0,0,51,0,149
    DEFB 150,151,152,153,154,155,156,1,2,3,62,1,2,157,158,1,2,159,160,1,2,62,6,1,2,95,96,1,2,97,98,1
    DEFB 2,99,100,6,161,3,162,163,164,165,166,167,163,168,169,170,20,162,6,109,111,110,113,112,115,114,117,116,119,118,120,6
    DEFB 171,39,172,173,174,175,175,176,177,175,175,171,20,172,43,129,130,39,43,131,132,39,43,178,179,180,181,0,0,0,182,183
    DEFB 184,185,186,187,188,189,190,0,0,0,74,0,0,75,0,0,76,0,78,77,0,79,0,191,88,192,193,91,194,195,104,196
    DEFB 197,198,199,200,201,202,203,0,204,0,205,206,0,207,0,208,209,210,211,212,213,7,8,214,215,9,10,216,217,218,219,62
    DEFB 62,62,220,11,221,222,223,224,225,226,227,228,229,230,231,232,16,233,234,62,62,235,62,236,237,238,239,240,241,242,243,62
    DEFB 244,245,246,247,248,249,250,250,250,250,250,251,252,250,253,254,62,255,0,1,2,3,4,5,6,7,8,9,10,11,12,13
    DEFB 14,15,16,17,18,19,20,21,250,22,22,250,250,22,22,250,23,22,22,24,25,26,27,0,28,0,29,30,31,32,33,34
    DEFB 35,36,37,38,39,40,41,42,43,44,45,46,0,47,0,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64
    DEFB 65,66,67,68,69,68,69,69,70,69,70,69,69,69,69,69,71,69,71,72,73,74,75,76,77,78,79,76,80,78,81,82
    DEFB 77,83,84,0,74,0,76,75,0,77,0,76,85,86,87,88,77,89,79,90,91,78,79,90,92,78,81,93,94,83,84,0
    DEFB 78,0,0,79,0,0,0,90,95,86,87,96,91,89,79,6,97,3,98,99,100,101,102,103,97,104,98,103,20,104,6,6
    DEFB 105,39,43,0,0,39,43,106,105,39,43,106,20,39,43,0,0,75,51,107,108,109,110,0,0,0,111,0,0,112,0,113
    DEFB 114,115,116,116,117,109,118,119,0,120,121,0,122,123,124,116,109,125,116,126,127,39,43,128,129,39,43,130,131,39,43,132
    DEFB 133,39,43,134,135,136,137,138,139,140,141,142,143,144,145,1,2,16,6,36,20,37,6,50,20,50,43,0,146,147,148,149
    DEFB 0,150,151,152,153,0,154,155,0,156,0,51,76,0,78,157,158,159,160,161,162,163,164,165,166,167,168,169,170,168,171,1
    DEFB 2,172,173,1,2,174,175,1,2,176,177,178,179,180,181,182,183,184,185,179,186,181,187,188,181,39,43,184,185,39,43,181
    DEFB 189,39,43,190,191,192,193,194,195,196,0,197,198,199,200,201,0,202,203,192,204,205,206,207,0,0,0,208,209,210,211,212
    DEFB 213,214,0,51,0,74,75,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,64,85,85,85,85,85,81,80,84,85,68,85,85,85,85,17,85,85,85,85,85,85,85,85,85,85,85,85,85,0,0
    DEFB 85,85,85,85,85,0,0,85,85,68,85,85,17,4,0,5,1,0,85,64,16,85,85,81,84,85,5,5,5,5,85,85
    DEFB 85,0,0,0,84,81,69,17,0,85,85,85,85,80,80,80,85,85,85,5,5,5,85,21,85,81,85,1,85,21,0,170
    DEFB 170,170,170,170,170,170,85,85,170,170,170,170,170,170,170,170,85,85,170,170,170,170,170,170,85,85,170,0,0,0,170,170
    DEFB 170,170,170,170,170,170,170,80,170,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,64
    DEFB 16,136,34,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,0,0,0,0,0,0,0,0,0,0,170,0,0,0,0,170,170,170,170,132,33,170,170,170,170,170,8,2,170
    DEFB 170,170,170,170,170,170,170,170,170,16,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 136,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,80,0,1,2,3,4,2,5,6,7
    DEFB 8,9,1,3,4,0,1,10,11,12,13,14,12,15,16,17,18,19,11,13,14,10,11,20,21,22,22,22,22,23,24,25
    DEFB 26,27,21,22,22,20,21,28,29,29,29,29,29,30,29,29,29,29,29,29,29,30,29,29,30,29,29,29,29,29,29,29
    DEFB 28,29,29,29,29,29,29,31,29,29,2,32,33,2,29,29,34,35,29,29,2,33,2,36,29,29,22,22,37,22,29,29
    DEFB 38,39,29,29,22,37,22,36,40,28,29,29,29,29,29,29,29,30,29,29,29,29,29,36,41,29,29,29,42,29,29,29
    DEFB 29,29,29,29,30,29,29,43,44,44,44,44,44,45,29,29,46,44,44,44,44,44,44,2,47,48,2,2,49,50,51,52
    DEFB 53,54,55,56,57,58,2,12,59,60,12,12,61,62,63,64,65,66,67,68,69,70,12,22,71,72,22,22,73,74,75,76
    DEFB 77,78,79,22,22,22,22,36,29,29,29,42,29,29,29,29,29,29,29,29,29,29,29,36,30,29,29,29,29,29,29,29
    DEFB 42,29,29,29,28,29,29,36,29,29,2,32,2,2,80,81,2,82,2,29,29,29,83,36,29,29,22,22,22,22,84,85
    DEFB 22,22,22,29,29,29,86,36,29,29,29,42,29,29,29,29,29,29,29,29,29,40,86,36,42,29,29,29,30,29,29,29
    DEFB 42,29,29,29,42,41,86,43,44,45,29,29,46,44,44,44,44,44,44,44,44,44,43,2,5,56,57,58,5,87,88,89
    DEFB 90,5,56,57,58,5,2,12,15,68,69,70,15,91,92,93,94,15,68,69,70,15,12,22,23,22,22,22,23,95,96,97
    DEFB 98,23,22,22,22,23,22,29,29,29,29,29,29,29,29,29,29,99,29,28,29,29,29,29,29,29,42,29,29,29,42,29
    DEFB 29,99,29,29,29,29,29,2,32,80,100,2,101,29,29,2,32,2,33,82,2,29,29,22,22,84,85,22,29,29,29,22
    DEFB 22,22,37,22,22,29,42,36,29,29,29,102,29,29,29,29,29,29,29,30,29,29,29,36,42,29,28,103,29,29,42,29
    DEFB 29,29,29,29,29,29,29,43,44,44,44,44,44,44,44,44,44,44,44,44,44,44,44,2,5,56,57,58,5,87,88,89
    DEFB 90,5,56,57,58,5,2,12,15,68,69,70,15,91,92,93,94,15,68,69,70,15,12,22,23,22,22,22,23,95,96,97
    DEFB 98,23,22,22,22,23,22,29,29,29,29,29,29,29,29,29,29,99,29,28,29,29,29,29,29,29,42,29,29,29,42,29
    DEFB 29,99,29,29,29,29,29,2,32,80,100,2,101,29,29,2,32,2,33,82,2,29,29,22,22,84,85,22,29,29,29,22
    DEFB 22,22,37,22,22,29,42,36,29,29,29,29,29,29,29,29,29,29,29,30,29,29,29,36,42,29,28,29,29,29,42,29
    DEFB 29,29,29,29,29,29,29,43,44,44,44,44,44,44,44,44,44,44,44,44,44,44,44,0,1,104,105,106,107,5,2,2
    DEFB 108,109,110,2,2,5,2,10,11,111,112,113,114,15,12,12,115,116,117,12,12,15,12,20,21,118,119,120,121,23,22,22
    DEFB 122,123,123,22,22,23,22,29,29,29,29,29,29,30,29,29,29,29,29,42,29,29,29,29,29,29,42,29,29,29,29,29
    DEFB 30,29,29,29,29,29,42,29,29,29,124,125,29,29,29,2,32,2,2,33,2,82,2,29,29,29,126,127,29,29,29,22
    DEFB 22,22,22,37,22,22,22,29,29,29,29,29,29,29,29,42,29,29,29,42,128,129,86,29,42,29,29,29,28,29,29,29
    DEFB 29,29,29,29,130,131,86,44,44,44,44,44,44,44,45,29,29,46,44,44,44,44,43,2,132,133,134,135,35,35,136,137
    DEFB 35,35,132,133,134,135,2,12,138,139,140,141,142,143,144,145,146,147,138,139,140,141,12,12,148,13,14,149,150,151,152,152
    DEFB 153,154,148,13,14,149,12,22,155,156,157,158,159,160,161,161,162,163,155,156,157,158,22,29,101,29,29,29,164,165,166,167
    DEFB 168,169,29,29,101,29,29,29,29,30,29,29,29,170,171,172,173,29,29,29,29,30,29,174,174,174,174,174,174,175,176,177
    DEFB 178,174,174,174,174,174,174,179,179,179,179,179,179,175,176,177,178,179,179,179,179,179,179,180,181,182,183,184,29,29,29,29
    DEFB 29,29,29,42,185,186,180,187,188,189,190,191,29,29,29,29,29,28,29,29,192,193,187,2,2,2,2,2,2,5,2,2
    DEFB 2,2,2,3,4,0,1,12,194,195,196,195,197,15,194,195,196,195,197,13,14,10,11,22,198,199,200,199,201,23,198,199
    DEFB 200,199,201,22,22,20,21,29,28,29,29,29,29,29,29,42,29,99,29,29,29,30,29,29,29,29,29,101,29,29,29,29
    DEFB 29,99,29,29,29,29,29,2,32,2,33,82,2,29,29,29,2,32,33,2,29,29,29,22,22,22,37,22,22,29,29,29
    DEFB 22,22,37,22,29,29,29,36,128,202,29,29,29,29,29,42,29,30,29,29,29,29,29,36,130,131,29,29,42,29,29,29
    DEFB 29,29,29,29,42,29,29,43,44,44,44,44,44,44,44,44,44,45,29,29,46,44,44,2,2,5,2,3,4,2,5,2
    DEFB 2,3,4,2,5,2,2,12,12,15,12,13,14,12,15,12,12,13,14,12,15,12,12,22,22,23,22,22,22,22,23,22
    DEFB 22,22,22,22,23,22,22,29,29,29,29,29,29,29,29,29,29,42,29,29,29,29,86,29,28,29,29,29,29,29,42,29
    DEFB 29,29,29,29,29,42,86,2,32,33,2,42,29,29,2,32,2,33,82,2,101,29,35,22,22,37,22,29,29,29,22,22
    DEFB 22,37,22,22,29,29,35,29,29,29,29,28,29,29,29,30,99,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29
    DEFB 99,29,29,29,28,29,29,44,44,44,44,44,44,44,44,44,43,44,44,44,44,44,44,2,56,57,58,87,88,89,90,49
    DEFB 50,51,2,2,47,48,2,12,68,69,70,91,92,93,94,61,62,63,12,12,59,60,12,22,22,22,22,95,96,97,98,73
    DEFB 74,75,22,22,71,72,22,36,29,29,29,29,29,29,29,30,29,29,29,29,29,29,29,36,29,29,29,29,42,29,29,29
    DEFB 29,29,29,29,29,29,30,35,29,28,2,32,2,2,2,33,2,2,82,2,29,29,83,35,29,29,22,22,22,22,22,37
    DEFB 22,22,22,22,29,29,86,29,29,29,29,29,29,29,29,29,29,101,29,29,29,40,86,101,29,29,30,29,29,42,29,29
    DEFB 29,29,29,29,42,41,86,44,44,44,45,29,29,46,44,44,44,44,44,44,44,44,43,2,5,2,2,5,2,52,53,54
    DEFB 55,2,5,2,2,5,2,12,15,12,12,15,12,64,65,66,67,12,15,12,12,15,12,22,23,22,22,23,22,76,77,78
    DEFB 79,22,23,22,22,23,22,29,29,29,29,29,29,29,29,29,29,29,29,42,29,29,86,29,29,29,42,29,29,29,42,29
    DEFB 30,29,29,29,29,29,86,2,32,80,100,2,29,29,29,29,2,32,2,80,81,82,2,22,22,84,85,22,42,29,29,29
    DEFB 22,22,22,84,85,22,22,36,128,129,29,29,29,29,29,30,29,29,29,29,29,28,86,36,130,131,28,29,29,29,29,29
    DEFB 29,29,29,29,30,29,86,43,44,44,44,44,44,45,29,29,46,44,44,44,44,44,43,2,0,1,2,2,203,204,205,206
    DEFB 2,56,57,58,5,2,2,12,10,11,12,12,207,208,209,210,12,68,69,70,15,12,12,22,20,21,22,22,211,212,213,214
    DEFB 22,22,22,22,23,22,22,29,29,28,29,29,29,29,29,29,29,29,29,42,29,29,29,29,42,29,29,29,29,29,29,29
    DEFB 30,29,29,29,29,29,29,31,29,29,215,35,29,29,29,2,32,80,100,2,29,29,83,36,29,29,216,217,29,29,29,22
    DEFB 22,84,85,22,29,29,86,36,40,29,29,29,29,29,29,29,101,29,29,29,29,42,86,36,41,29,29,29,42,29,30,29
    DEFB 29,29,29,101,29,29,86,43,44,44,44,44,44,44,44,44,44,44,44,44,44,44,43,2,5,2,56,57,58,6,7,8
    DEFB 218,2,3,4,2,5,2,12,15,12,68,69,70,16,17,18,219,12,13,14,12,15,12,22,23,22,22,22,22,24,25,26
    DEFB 220,22,22,22,22,23,22,29,29,29,29,29,29,29,29,42,29,29,29,29,29,29,29,29,30,29,29,29,42,29,29,29
    DEFB 29,29,29,29,42,29,29,29,29,2,33,2,29,29,221,222,29,29,2,32,80,100,2,29,29,22,37,22,29,29,223,224
    DEFB 30,29,22,22,84,85,22,29,29,28,29,29,29,29,29,29,29,29,29,29,128,129,86,29,30,29,29,29,42,29,29,29
    DEFB 29,29,29,29,225,131,86,44,44,44,44,44,44,44,44,44,44,44,44,44,44,44,43,2,5,2,2,108,109,110,2,47
    DEFB 48,6,7,8,218,0,1,12,15,12,12,115,116,117,12,59,60,16,17,18,219,10,11,22,23,22,22,122,123,123,22,71
    DEFB 72,24,25,26,220,20,21,42,29,29,29,30,29,29,101,29,29,42,29,29,29,29,86,29,29,29,29,29,29,29,29,29
    DEFB 29,29,29,29,29,29,86,2,33,2,29,29,29,226,227,29,29,29,2,32,80,100,2,22,37,22,42,29,29,228,229,29
    DEFB 42,29,22,22,84,85,22,36,128,129,29,29,29,29,29,29,29,29,29,29,29,29,86,36,130,131,29,29,29,29,42,29
    DEFB 30,29,29,29,30,29,86,43,44,44,45,29,29,46,44,44,44,44,44,44,44,44,43,2,5,2,2,230,231,232,2,5
    DEFB 2,56,57,58,2,5,2,12,15,12,12,233,234,235,12,15,12,68,69,70,12,15,12,22,23,22,22,236,237,238,22,23
    DEFB 22,22,22,22,22,23,22,36,29,29,29,29,29,29,29,42,29,29,29,29,29,29,86,36,42,29,30,29,29,29,29,29
    DEFB 29,29,28,29,29,29,86,36,29,29,239,240,29,29,241,242,29,29,2,32,29,29,35,36,29,29,243,244,29,29,245,246
    DEFB 42,29,22,22,29,29,35,36,247,29,29,28,29,29,29,29,29,29,29,29,29,29,29,36,41,29,29,29,29,29,42,29
    DEFB 29,29,29,29,29,29,42,43,44,44,44,44,44,44,44,44,45,29,29,46,44,44,44,2,5,2,6,7,8,218,2,203
    DEFB 204,205,206,2,2,5,2,12,15,12,16,17,18,219,12,207,208,209,210,12,12,15,12,22,23,22,24,25,26,220,22,211
    DEFB 212,213,214,22,22,23,22,36,29,29,29,42,29,29,29,29,29,42,29,99,29,29,29,36,29,29,29,29,29,29,42,29
    DEFB 29,29,29,99,29,29,29,35,29,29,2,32,33,2,29,29,29,2,32,33,2,42,29,35,30,29,22,22,37,22,29,29
    DEFB 30,22,22,37,22,29,29,29,29,29,29,29,29,42,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,30
    DEFB 29,29,29,29,29,101,29,44,44,44,44,44,44,44,44,44,44,44,44,44,44,44,44,41,40,60,43,0,53,48,40,55
    DEFB 0,42,45,0,49,43,38,42,105,0,42,46,43,0,47,49,45,52,44,55,0,40,38,0,38,42,40,53,53,107,0,48
    DEFB 44,55,0,42,46,43,0,45,57,43,44,0,47,49,48,60,43,38,0,47,40,60,43,0,52,57,0,48,0,56,49,45
    DEFB 39,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,41,45,52,49,0,62,52,48,49,42,43,49,38,0,50,48,55
    DEFB 43,0,39,46,45,53,43,105,0,42,48,59,43,40,42,0,42,45,0,42,46,43,0,46,40,47,46,0,38,43,48,42
    DEFB 105,0,46,43,0,39,40,53,53,0,0,54,43,0,39,48,40,42,40,44,47,105,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,48,0,38,45,49,56,43,49,43,49,104,0,41,48,56,43,0,46,40,50,107,0,48,44,55
    DEFB 0,0,0,0,0,38,39,40,44,47,0,48,38,0,46,40,38,0,38,57,43,53,53,0,49,43,48,56,46,43,38,0
    DEFB 0,0,0,51,45,52,105,0,40,42,0,39,40,53,53,0,41,53,51,0,54,48,56,59,0,48,42,0,46,40,50,105
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,43,0,41,53,48,50,43,0,47,40,60,43,38,0,51,45,52,0,38,39,40,41,42,0,0,0,0,0,41,43,43
    DEFB 42,105,0,41,45,49,0,48,0,41,43,39,0,38,43,56,45,44,55,38,0,51,45,52,0,0,0,49,52,44,0,41
    DEFB 48,38,42,43,49,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,41,53,48,50,43
    DEFB 0,47,52,48,49,55,38,0,51,45,52,105,0,41,45,49,0,48,0,0,0,41,43,39,0,38,43,56,45,44,55,38
    DEFB 0,44,45,42,46,40,44,47,0,56,48,44,0,46,48,49,50,0,0,51,45,52,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,41,53,48,50,43,0,54,53,40,44,55,38,0
    DEFB 48,53,53,0,54,52,42,0,51,45,52,105,0,41,45,49,0,48,0,41,43,39,0,38,43,56,45,44,55,38,0,42
    DEFB 46,43,51,0,38,42,48,44,55,0,0,38,42,40,53,53,0,48,44,55,0,56,48,44,44,45,42,0,46,52,49,42
    DEFB 0,51,45,52,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,48,0,56,49,52,43,53,0,41,53,48,50,43,104,0,40,42,0,42,52,49,44,38,0,51
    DEFB 45,52,0,0,0,48,54,45,52,42,105,0,41,45,49,0,48,0,41,43,39,0,38,43,56,45,44,55,38,0,51,45
    DEFB 52,0,0,47,45,0,42,46,43,0,45,57,57,45,38,40,42,43,0,39,48,51,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,48
    DEFB 0,56,49,52,43,53,0,41,53,48,50,43,104,0,40,42,0,49,45,45,42,38,0,51,45,52,0,42,45,42,46,43
    DEFB 0,38,57,45,42,105,0,40,42,0,39,40,53,53,0,38,45,45,44,0,57,48,38,38,107,0,0,48,44,55,0,51
    DEFB 45,52,0,56,48,44,0,38,42,40,53,53,0,38,39,40,44,47,105,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,51,45,52,49,0,38,39,45,49
    DEFB 55,0,47,45,43,38,0,42,46,49,45,52,47,46,0,40,42,0,0,0,0,53,40,59,43,0,38,50,45,59,43,105
    DEFB 0,45,44,53,51,0,38,40,53,60,43,49,0,54,40,42,43,38,0,42,46,43,0,55,43,48,55,105,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,124,124,28,20,0,0,254,130,62,34,1,1,255,1,62
    DEFB 34,3,2,255,0,190,162,7,4,255,0,254,98,7,4,255,0,254,98,3,3,255,255,156,148,7,5,255,2,220,84,7
    DEFB 5,255,50,220,84,7,5,255,50,220,84,7,5,255,2,220,84,7,4,255,130,156,148,3,2,255,68,156,148,1,1,255
    DEFB 57,28,20,1,1,255,255,156,148,7,6,255,0,220,84,31,25,255,1,252,52,63,33,255,1,254,34,127,65,255,17,255
    DEFB 33,127,65,255,85,255,129,127,69,255,1,126,98,127,65,255,85,28,20,127,65,255,1,28,20,63,35,255,85,28,20,29
    DEFB 21,255,1,28,20,11,11,255,255,156,148,7,4,255,16,220,84,7,4,239,40,220,84,7,4,239,40,220,84,7,4,239
    DEFB 40,220,84,15,8,255,24,252,52,15,8,255,24,252,52,0,0,124,124,28,20,0,0,254,130,62,34,1,1,255,1,62
    DEFB 34,3,2,255,0,190,162,7,4,255,0,254,98,7,4,255,0,254,98,3,3,255,255,156,148,7,5,255,2,220,84,7
    DEFB 5,255,50,220,84,7,5,255,50,220,84,7,5,255,2,220,84,7,4,255,130,156,148,3,2,255,68,156,148,1,1,255
    DEFB 57,28,20,1,1,255,255,156,148,7,6,255,0,220,84,31,25,255,1,252,52,63,33,255,1,254,34,127,65,255,17,255
    DEFB 33,127,65,255,85,255,129,127,69,255,1,126,98,127,65,255,85,28,20,127,65,255,1,28,20,63,35,255,85,28,20,29
    DEFB 21,255,1,28,20,9,9,255,255,28,20,3,2,255,0,156,148,3,2,255,16,156,148,1,1,255,17,28,20,1,1,255
    DEFB 25,28,20,1,1,255,24,156,148,3,2,255,16,156,148,56,40,62,62,0,0,124,68,127,65,0,0,124,68,255,128,128
    DEFB 128,125,69,255,0,192,64,127,70,255,0,224,32,127,70,255,0,224,32,57,41,255,255,192,192,59,42,255,64,224,160,59
    DEFB 42,255,76,224,160,59,42,255,76,224,160,59,42,255,64,224,160,57,41,255,65,224,32,57,41,255,34,192,64,56,40,255
    DEFB 156,128,128,57,41,255,255,128,128,59,42,255,0,224,96,63,44,255,128,248,152,127,68,255,128,252,132,255,132,255,136,254
    DEFB 130,255,129,255,170,254,130,126,70,255,128,254,162,56,40,255,170,254,130,56,40,255,128,254,130,56,40,255,170,252,196,56
    DEFB 40,255,128,184,168,57,41,255,255,208,208,59,42,255,8,224,32,59,42,247,20,224,32,59,42,247,20,224,32,59,42,247
    DEFB 20,224,32,63,44,255,24,240,16,63,44,255,24,240,16,56,40,62,62,0,0,124,68,127,65,0,0,124,68,255,128,128
    DEFB 128,125,69,255,0,192,64,127,70,255,0,224,32,127,70,255,0,224,32,57,41,255,255,192,192,59,42,255,64,224,160,59
    DEFB 42,255,76,224,160,59,42,255,76,224,160,59,42,255,64,224,160,57,41,255,65,224,32,57,41,255,34,192,64,56,40,255
    DEFB 156,128,128,57,41,255,255,128,128,59,42,255,0,224,96,63,44,255,128,248,152,127,68,255,128,252,132,255,132,255,136,254
    DEFB 130,255,129,255,170,254,130,126,70,255,128,254,162,56,40,255,170,254,130,56,40,255,128,254,130,56,40,255,170,252,196,56
    DEFB 40,255,128,184,168,56,40,255,255,144,144,57,41,255,0,192,64,57,41,255,8,192,64,56,40,255,136,128,128,56,40,255
    DEFB 152,128,128,57,41,255,24,128,128,57,41,255,8,192,64,3,2,255,0,192,64,7,4,255,0,224,32,15,8,255,0,240
    DEFB 16,15,8,255,0,240,16,15,9,255,195,240,144,14,10,189,165,112,80,15,11,255,102,240,208,14,10,189,165,112,80,15
    DEFB 9,255,195,240,144,15,8,255,24,240,16,7,4,255,0,224,32,3,2,255,0,192,64,3,2,255,165,192,64,1,1,255
    DEFB 0,128,128,3,3,255,255,192,192,15,12,255,0,240,48,31,17,255,231,248,136,63,36,255,0,252,36,63,39,255,231,252
    DEFB 228,63,36,255,0,252,36,63,39,255,231,252,228,63,38,255,0,252,100,61,37,255,231,188,164,63,35,255,0,252,196,31
    DEFB 19,255,231,248,200,15,14,255,0,240,112,3,2,255,24,192,64,3,2,231,102,192,64,3,2,195,66,192,64,3,2,195
    DEFB 66,192,64,7,4,195,66,224,32,15,8,195,66,240,16,3,2,255,0,192,64,7,4,255,0,224,32,15,8,255,0,240
    DEFB 16,15,8,255,0,240,16,15,9,255,195,240,144,14,10,189,165,112,80,15,11,255,102,240,208,14,10,189,165,112,80,15
    DEFB 9,255,195,240,144,15,8,255,24,240,16,7,4,255,0,224,32,3,2,255,0,192,64,3,2,255,165,192,64,1,1,255
    DEFB 0,128,128,3,3,255,255,192,192,15,12,255,0,240,48,31,17,255,231,248,136,63,36,255,0,252,36,63,39,255,231,252
    DEFB 228,63,36,255,0,252,36,63,39,255,231,252,228,63,38,255,0,252,100,61,37,255,231,188,164,63,35,255,0,252,196,31
    DEFB 19,255,231,248,200,15,14,255,0,240,112,7,4,255,60,224,32,7,4,195,195,224,32,15,9,0,0,240,144,15,9,0
    DEFB 0,240,144,31,17,0,0,248,136,63,33,0,0,252,132,3,2,255,0,192,64,7,4,255,0,224,32,15,8,255,0,240
    DEFB 16,15,8,255,0,240,16,15,9,255,195,240,144,14,10,189,165,112,80,15,11,255,102,240,208,14,10,189,165,112,80,15
    DEFB 9,255,195,240,144,15,8,255,24,240,16,7,4,255,0,224,32,3,2,255,0,192,64,3,2,255,165,192,64,1,1,255
    DEFB 0,128,128,3,3,255,255,192,192,15,12,255,0,240,48,31,17,255,231,248,136,63,36,255,0,252,36,63,39,255,231,252
    DEFB 228,63,36,255,0,252,36,63,39,255,231,252,228,63,38,255,0,252,100,61,37,255,231,188,164,63,35,255,0,252,196,31
    DEFB 19,255,231,248,200,15,14,255,0,240,112,3,2,255,24,192,64,3,2,231,102,192,64,3,2,195,66,192,64,3,2,195
    DEFB 66,192,64,7,4,195,66,224,32,15,8,195,66,240,16,3,2,255,0,192,64,7,4,255,0,224,32,15,8,255,0,240
    DEFB 16,15,8,255,0,240,16,15,9,255,195,240,144,14,10,189,165,112,80,15,11,255,102,240,208,14,10,189,165,112,80,15
    DEFB 9,255,195,240,144,15,8,255,24,240,16,7,4,255,0,224,32,3,2,255,0,192,64,3,2,255,165,192,64,1,1,255
    DEFB 0,128,128,3,3,255,255,192,192,15,12,255,0,240,48,31,17,255,231,248,136,63,36,255,0,252,36,63,39,255,231,252
    DEFB 228,63,36,255,0,252,36,63,39,255,231,252,228,63,38,255,0,252,100,61,37,255,231,188,164,63,35,255,0,252,196,31
    DEFB 19,255,231,248,200,15,14,255,0,240,112,7,4,255,60,224,32,7,4,195,195,224,32,15,9,0,0,240,144,15,9,0
    DEFB 0,240,144,31,17,0,0,248,136,63,33,0,0,252,132,1,1,240,48,0,0,1,1,252,12,0,0,0,0,254,130,0
    DEFB 0,0,0,255,129,0,0,1,1,255,0,128,128,7,6,255,0,224,96,63,56,255,0,252,28,127,64,255,0,254,2,63
    DEFB 63,255,255,252,252,1,1,255,0,240,144,3,2,255,12,240,144,1,1,255,0,248,136,1,1,255,128,248,72,3,2,255
    DEFB 0,240,112,7,4,255,0,224,32,7,4,255,0,204,76,63,62,255,0,222,210,127,66,255,1,255,161,255,129,255,3,255
    DEFB 33,255,128,255,134,254,50,127,64,255,76,255,57,63,32,255,72,255,129,31,28,255,0,254,194,15,12,255,0,252,252,31
    DEFB 20,255,0,224,160,63,36,255,16,224,160,63,36,255,16,240,144,127,68,255,16,240,144,127,72,255,16,248,136,255,136,255
    DEFB 16,248,72,255,136,255,16,252,68,255,160,255,0,252,4,113,81,240,48,0,0,169,169,252,12,0,0,252,116,254,130,0
    DEFB 0,248,216,255,129,0,0,249,137,255,0,128,128,247,86,255,0,224,96,191,184,255,0,252,28,127,64,255,0,254,2,127
    DEFB 79,255,255,252,252,253,133,255,0,240,144,255,134,255,12,240,144,253,133,255,0,248,136,125,69,255,128,248,72,127,66,255
    DEFB 0,240,112,63,32,255,0,224,32,31,16,255,0,204,76,15,12,255,0,222,210,3,2,255,1,255,161,1,1,255,3,255
    DEFB 33,3,2,255,134,254,50,3,2,255,76,255,57,7,4,255,72,255,129,7,4,255,0,254,194,15,12,255,0,252,252,31
    DEFB 20,255,0,224,160,63,36,255,16,224,160,63,36,255,16,240,144,127,68,255,16,240,144,127,72,255,16,248,136,255,136,255
    DEFB 16,248,72,255,136,255,16,252,68,255,160,255,0,252,4,0,0,15,12,128,128,0,0,63,48,128,128,0,0,127,65,0
    DEFB 0,0,0,255,129,0,0,1,1,255,0,128,128,7,6,255,0,224,96,63,56,255,0,252,28,127,64,255,0,254,2,63
    DEFB 63,255,255,252,252,15,9,255,0,128,128,15,9,255,48,192,64,31,17,255,0,128,128,31,18,255,1,128,128,15,14,255
    DEFB 0,192,64,7,4,255,0,224,32,51,50,255,0,224,32,123,75,255,0,252,124,255,133,255,128,254,66,255,132,255,192,255
    DEFB 129,127,76,255,97,255,1,255,156,255,50,254,2,255,129,255,18,252,4,127,67,255,0,248,56,63,63,255,0,240,48,7
    DEFB 5,255,0,248,40,7,5,255,8,252,36,15,9,255,8,252,36,15,9,255,8,254,34,31,17,255,8,254,18,31,18,255
    DEFB 8,255,17,63,34,255,8,255,17,63,32,255,0,255,5,0,0,15,12,142,138,0,0,63,48,149,149,0,0,127,65,63
    DEFB 46,0,0,255,129,31,27,1,1,255,0,159,145,7,6,255,0,239,106,63,56,255,0,253,29,127,64,255,0,254,2,63
    DEFB 63,255,255,254,242,15,9,255,0,191,161,15,9,255,48,255,97,31,17,255,0,191,161,31,18,255,1,190,162,15,14,255
    DEFB 0,254,66,7,4,255,0,252,4,51,50,255,0,248,8,123,75,255,0,240,48,255,133,255,128,192,64,255,132,255,192,128
    DEFB 128,127,76,255,97,192,64,255,156,255,50,192,64,255,129,255,18,224,32,127,67,255,0,224,32,63,63,255,0,240,48,7
    DEFB 5,255,0,248,40,7,5,255,8,252,36,15,9,255,8,252,36,15,9,255,8,254,34,31,17,255,8,254,18,31,18,255
    DEFB 8,255,17,63,34,255,8,255,17,63,32,255,0,255,5,1,1,207,75,243,210,132,132,1,1,255,48,255,12,142,138,1
    DEFB 1,255,0,255,0,158,146,1,1,255,0,255,0,158,146,0,0,255,255,255,255,30,18,0,0,255,128,255,1,30,18,1
    DEFB 1,255,24,255,24,158,146,1,1,255,44,255,52,158,146,33,33,255,24,255,24,158,146,112,80,255,128,255,1,30,18,248
    DEFB 136,255,138,255,81,30,18,252,132,127,74,254,82,62,50,254,130,63,32,252,4,126,82,255,137,127,127,254,254,254,146,127
    DEFB 65,255,128,255,1,254,146,63,34,255,0,255,0,254,82,63,34,255,112,255,14,254,82,31,20,255,80,255,10,254,50,31
    DEFB 20,255,112,255,14,254,50,15,12,255,64,255,2,254,50,15,8,255,64,255,2,254,18,15,8,255,96,255,6,254,18,15
    DEFB 8,255,176,255,13,254,18,7,5,255,31,255,248,252,188,3,2,255,14,247,23,126,66,7,4,255,10,248,8,60,36,7
    DEFB 4,255,18,248,8,24,24,7,4,255,49,248,8,0,0,15,8,239,47,252,4,0,0,15,8,192,64,252,132,0,0,31
    DEFB 16,192,64,254,130,0,0,15,15,128,128,124,124,0,0,1,1,207,75,243,210,132,132,1,1,255,48,255,12,142,138,1
    DEFB 1,255,0,255,0,158,146,1,1,255,0,255,0,158,146,0,0,255,255,255,255,30,18,0,0,255,128,255,1,30,18,1
    DEFB 1,255,24,255,24,158,146,1,1,255,44,255,52,158,146,33,33,255,24,255,24,158,146,112,80,255,128,255,1,30,18,248
    DEFB 136,255,138,255,81,30,18,252,132,127,74,254,82,62,50,254,130,63,32,252,4,126,82,255,137,127,127,254,254,254,146,127
    DEFB 65,255,128,255,1,254,146,63,34,255,0,255,0,254,82,63,34,255,112,255,14,254,82,31,20,255,80,255,10,254,50,31
    DEFB 20,255,112,255,14,254,50,15,12,255,64,255,2,254,50,15,8,255,64,255,2,254,18,15,8,255,96,255,6,254,18,15
    DEFB 8,255,176,255,13,254,18,7,5,255,31,255,248,252,188,3,2,255,12,247,23,126,66,3,2,255,22,248,8,60,36,7
    DEFB 4,255,34,248,8,24,24,15,8,255,99,252,4,0,0,31,16,220,92,252,132,0,0,31,16,128,128,126,66,0,0,63
    DEFB 32,128,128,127,65,0,0,31,31,0,0,62,62,0,0,33,33,207,75,243,210,128,128,113,81,255,48,255,12,128,128,121
    DEFB 73,255,0,255,0,128,128,121,73,255,0,255,0,128,128,120,72,255,255,255,255,0,0,120,72,255,128,255,1,0,0,121
    DEFB 73,255,24,255,24,128,128,121,73,255,44,255,52,128,128,121,73,255,24,255,24,132,132,120,72,255,128,255,1,14,10,120
    DEFB 72,255,138,255,81,31,17,124,76,127,74,254,82,63,33,126,74,63,32,252,4,127,65,127,73,127,127,254,254,255,145,127
    DEFB 73,255,128,255,1,254,130,127,74,255,0,255,0,252,68,127,74,255,112,255,14,252,68,127,76,255,80,255,10,248,40,127
    DEFB 76,255,112,255,14,248,40,127,76,255,64,255,2,240,48,127,72,255,64,255,2,240,16,127,72,255,96,255,6,240,16,127
    DEFB 72,255,176,255,13,240,16,63,61,255,31,255,248,224,160,126,66,239,232,255,112,192,64,60,36,31,16,255,80,224,32,24
    DEFB 24,31,16,255,72,224,32,0,0,31,16,255,140,224,32,0,0,63,32,247,244,240,16,0,0,63,33,3,2,240,16,0
    DEFB 0,127,65,3,2,248,8,0,0,62,62,1,1,240,240,33,33,207,75,243,210,128,128,113,81,255,48,255,12,128,128,121
    DEFB 73,255,0,255,0,128,128,121,73,255,0,255,0,128,128,120,72,255,255,255,255,0,0,120,72,255,128,255,1,0,0,121
    DEFB 73,255,24,255,24,128,128,121,73,255,44,255,52,128,128,121,73,255,24,255,24,132,132,120,72,255,128,255,1,14,10,120
    DEFB 72,255,138,255,81,31,17,124,76,127,74,254,82,63,33,126,74,63,32,252,4,127,65,127,73,127,127,254,254,255,145,127
    DEFB 73,255,128,255,1,254,130,127,74,255,0,255,0,252,68,127,74,255,112,255,14,252,68,127,76,255,80,255,10,248,40,127
    DEFB 76,255,112,255,14,248,40,127,76,255,64,255,2,240,48,127,72,255,64,255,2,240,16,127,72,255,96,255,6,240,16,127
    DEFB 72,255,176,255,13,240,16,63,61,255,31,255,248,224,160,126,66,239,232,255,48,192,64,60,36,31,16,255,104,192,64,24
    DEFB 24,31,16,255,68,224,32,0,0,63,32,255,198,240,16,0,0,63,33,59,58,248,8,0,0,126,66,1,1,248,8,0
    DEFB 0,254,130,1,1,252,4,0,0,124,124,0,0,248,248,1,1,255,1,128,128,3,2,255,0,192,64,7,4,255,0,248
    DEFB 56,15,8,255,0,252,4,31,16,255,0,254,2,15,15,255,255,252,252,1,1,255,0,240,144,3,2,255,12,240,144,3
    DEFB 2,255,12,248,136,3,2,255,0,248,136,1,1,255,1,248,136,0,0,255,195,240,16,0,0,255,255,224,32,1,1,255
    DEFB 0,192,64,15,14,255,0,224,32,31,18,255,1,240,16,63,34,255,1,240,16,63,34,255,1,248,8,63,32,255,1,248
    DEFB 8,31,16,255,1,248,136,15,14,255,1,248,136,1,1,254,254,248,136,3,2,255,1,248,8,3,2,255,1,240,16,3
    DEFB 2,255,0,224,224,7,4,255,0,128,128,7,4,255,24,192,64,15,8,231,100,224,32,15,8,131,130,240,16,31,16,129
    DEFB 129,240,16,63,32,131,130,240,16,31,31,7,4,240,16,0,0,254,254,0,0,1,1,255,1,128,128,3,2,255,0,192
    DEFB 64,7,4,255,0,248,56,15,8,255,0,252,4,31,16,255,0,254,2,15,15,255,255,252,252,1,1,255,0,240,144,3
    DEFB 2,255,12,240,144,3,2,255,12,248,136,3,2,255,0,248,136,1,1,255,1,248,136,0,0,255,195,240,16,0,0,255
    DEFB 255,224,32,1,1,255,0,192,64,15,14,255,0,224,32,31,18,255,1,240,16,63,34,255,1,240,16,63,34,255,1,248
    DEFB 8,63,32,255,1,248,8,31,16,255,1,248,136,15,14,255,1,248,136,1,1,254,254,248,136,3,2,255,1,240,16,3
    DEFB 2,255,0,224,224,3,2,255,1,0,0,3,2,255,17,0,0,3,2,254,18,0,0,1,1,254,34,0,0,0,0,254
    DEFB 226,0,0,0,0,126,66,0,0,0,0,254,130,0,0,1,1,255,128,128,128,3,2,255,0,192,64,31,28,255,0,224
    DEFB 32,63,32,255,0,240,16,127,64,255,0,248,8,63,63,255,255,240,240,15,9,255,0,128,128,15,9,255,48,192,64,31
    DEFB 17,255,48,192,64,31,17,255,0,192,64,31,17,255,128,128,128,15,8,255,195,0,0,7,4,255,255,0,0,3,2,255
    DEFB 0,128,128,7,4,255,0,240,112,15,8,255,128,248,72,15,8,255,128,252,68,31,16,255,128,252,68,31,16,255,128,252
    DEFB 4,31,17,255,128,248,8,31,17,255,128,240,112,31,17,127,127,128,128,31,16,255,128,192,64,15,8,255,128,192,64,7
    DEFB 7,255,0,192,64,1,1,255,0,224,32,3,2,255,24,224,32,7,4,231,38,240,16,15,8,193,65,240,16,15,8,129
    DEFB 129,248,8,15,8,193,65,252,4,15,8,224,32,248,248,0,0,127,127,0,0,1,1,255,128,128,128,3,2,255,0,192
    DEFB 64,31,28,255,0,224,32,63,32,255,0,240,16,127,64,255,0,248,8,63,63,255,255,240,240,15,9,255,0,128,128,15
    DEFB 9,255,48,192,64,31,17,255,48,192,64,31,17,255,0,192,64,31,17,255,128,128,128,15,8,255,195,0,0,7,4,255
    DEFB 255,0,0,3,2,255,0,128,128,7,4,255,0,240,112,15,8,255,128,248,72,15,8,255,128,252,68,31,16,255,128,252
    DEFB 68,31,16,255,128,252,4,31,17,255,128,248,8,31,17,255,128,240,112,31,17,127,127,128,128,15,8,255,128,192,64,7
    DEFB 7,255,0,192,64,0,0,255,128,192,64,0,0,255,136,192,64,0,0,127,72,192,64,0,0,127,68,128,128,0,0,127
    DEFB 71,0,0,0,0,126,66,0,0,0,0,127,65,0,0,0,0,255,128,224,32,17,17,255,0,240,16,57,41,255,0,240
    DEFB 16,61,37,255,0,240,16,61,37,255,0,240,16,61,37,255,0,240,16,61,37,255,63,240,144,61,37,255,8,240,144,61
    DEFB 37,255,8,240,16,61,37,255,8,240,16,61,37,255,42,240,144,61,37,255,8,240,16,60,36,255,136,224,32,126,102,255
    DEFB 255,255,255,255,129,255,0,255,128,127,102,255,0,255,136,127,66,255,0,255,136,127,66,255,0,247,182,127,64,255,0,255
    DEFB 136,63,33,255,0,255,136,31,19,255,0,255,136,13,13,255,0,255,201,0,0,255,255,127,65,1,1,255,0,190,162,3
    DEFB 2,255,0,156,148,3,2,255,8,200,72,3,2,247,20,192,64,7,4,231,36,224,32,7,4,195,66,224,32,7,4,195
    DEFB 66,224,32,15,8,199,68,224,32,31,16,207,72,224,32,0,0,127,127,192,192,0,0,255,128,224,32,17,17,255,0,240
    DEFB 16,57,41,255,0,240,16,61,37,255,0,240,16,61,37,255,0,240,16,61,37,255,0,240,16,61,37,255,63,240,144,61
    DEFB 37,255,8,240,144,61,37,255,8,240,16,61,37,255,8,240,16,61,37,255,42,240,144,61,37,255,8,240,16,60,36,255
    DEFB 136,224,32,126,102,255,255,255,255,255,129,255,0,255,128,127,102,255,0,255,136,127,66,255,0,255,136,127,66,255,0,247
    DEFB 182,127,64,255,0,255,136,63,33,255,0,255,136,31,19,255,0,255,136,13,13,255,0,255,201,0,0,255,255,127,65,1
    DEFB 1,255,0,190,162,1,1,255,0,156,156,1,1,255,16,128,128,3,2,255,16,128,128,1,1,255,49,0,0,0,0,223
    DEFB 209,0,0,0,0,63,33,0,0,0,0,127,65,0,0,7,4,255,1,0,0,15,8,255,0,136,136,15,8,255,0,156
    DEFB 148,15,8,255,0,188,164,15,8,255,0,188,164,15,8,255,0,188,164,15,9,255,252,188,164,15,9,255,16,188,164,15
    DEFB 8,255,16,188,164,15,8,255,16,188,164,15,9,255,84,188,164,15,8,255,16,188,164,7,4,255,17,60,36,255,255,255
    DEFB 255,126,102,255,1,255,0,255,129,255,17,255,0,254,102,255,17,255,0,254,66,239,109,255,0,254,66,255,17,255,0,254
    DEFB 2,255,17,255,0,252,132,255,17,255,0,248,200,255,147,255,0,176,176,254,130,255,255,0,0,125,69,255,0,128,128,57
    DEFB 41,255,0,192,64,19,18,255,16,192,64,3,2,239,40,192,64,7,4,231,36,224,32,7,4,195,66,224,32,7,4,195
    DEFB 66,224,32,7,4,227,34,240,16,7,4,243,18,248,8,3,3,254,254,0,0,7,4,255,1,0,0,15,8,255,0,136
    DEFB 136,15,8,255,0,156,148,15,8,255,0,188,164,15,8,255,0,188,164,15,8,255,0,188,164,15,9,255,252,188,164,15
    DEFB 9,255,16,188,164,15,8,255,16,188,164,15,8,255,16,188,164,15,9,255,84,188,164,15,8,255,16,188,164,7,4,255
    DEFB 17,60,36,255,255,255,255,126,102,255,1,255,0,255,129,255,17,255,0,254,102,255,17,255,0,254,66,239,109,255,0,254
    DEFB 66,255,17,255,0,254,2,255,17,255,0,252,132,255,17,255,0,248,200,255,147,255,0,176,176,254,130,255,255,0,0,125
    DEFB 69,255,0,128,128,57,57,255,0,128,128,1,1,255,8,128,128,1,1,255,8,192,64,0,0,255,140,128,128,0,0,251
    DEFB 139,0,0,0,0,252,132,0,0,0,0,254,130,0,0
    SECTION BANK_4
    DEFB 24,192,224,203,89,205,45,209,34,210,23,211,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 255,126,124,56,56,16,16,0,255,255,0,0,0,0,0,0,254,254,254,0,239,239,239,0,0,0,0,0,0,0,0,1
    DEFB 0,0,5,15,62,127,191,253,31,255,255,255,255,199,120,0,248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191
    DEFB 0,0,0,0,0,0,0,128,0,0,0,0,0,0,0,0,0,0,0,1,3,7,14,28,0,15,127,248,195,31,119,119
    DEFB 0,240,254,31,3,56,190,191,0,0,0,128,192,224,112,56,3,7,15,11,28,63,62,63,61,70,120,250,250,252,252,0
    DEFB 246,236,208,160,64,64,128,0,0,0,63,0,127,64,255,0,111,55,11,5,2,2,1,0,0,0,252,0,254,2,255,0
    DEFB 192,224,240,208,56,252,124,252,1,19,19,50,51,35,0,55,188,98,30,95,95,63,63,0,55,127,63,7,7,15,63,0
    DEFB 0,32,32,96,96,32,0,96,96,248,240,128,128,192,240,0,24,59,54,118,110,110,110,224,232,232,110,110,110,118,52,56
    DEFB 0,0,247,247,247,247,247,0,1,0,189,189,189,189,189,0,0,0,247,247,247,247,247,247,0,0,189,189,189,189,189,189
    DEFB 24,28,236,238,246,246,246,23,7,7,230,246,246,238,236,220,255,0,255,0,255,128,128,128,255,0,255,0,254,0,0,0
    DEFB 252,252,252,252,252,252,252,0,1,1,3,0,7,4,15,0,255,0,255,0,255,0,255,0,31,16,63,0,127,64,255,0
    DEFB 128,128,192,0,224,32,240,0,248,8,252,0,254,2,255,0,63,63,63,63,63,63,63,0,0,0,0,0,127,127,127,0
    DEFB 25,28,14,7,255,255,255,0,131,247,119,24,192,248,255,15,192,188,188,248,195,31,255,240,152,56,112,224,255,255,255,0
    DEFB 0,0,0,0,254,254,254,0,1,1,1,1,1,1,1,1,0,0,0,2,4,0,0,255,31,27,27,27,27,27,31,225
    DEFB 0,0,31,0,0,0,15,0,0,0,7,0,0,0,3,0,0,0,248,0,0,0,240,0,0,0,224,0,0,0,192,0
    DEFB 0,3,14,25,51,43,107,91,0,0,0,0,0,0,7,28,65,91,107,43,51,25,238,59,0,224,56,76,102,106,107,109
    DEFB 65,109,107,106,102,76,59,238,0,0,0,0,0,0,240,28,135,135,128,135,135,128,135,135,240,240,48,240,240,0,255,255
    DEFB 248,216,216,218,220,216,248,135,0,0,0,0,0,0,0,252,48,38,102,86,214,194,214,86,140,196,214,218,219,195,219,218
    DEFB 102,38,48,28,7,255,255,0,214,196,140,56,224,255,255,0,24,17,53,45,109,97,109,45,134,178,179,181,181,161,181,181
    DEFB 53,17,24,14,3,255,255,0,179,178,134,28,240,255,255,0,128,128,128,128,128,128,128,128,0,16,16,16,16,16,0,0
    DEFB 1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0,248,240,224
    DEFB 3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,127,127,96,127,127,0,255,255,127,255,254,224,227,227,227,195
    DEFB 191,127,255,0,12,12,12,12,223,191,127,0,48,48,48,48,239,223,191,0,195,195,195,195,247,239,223,0,12,12,12,12
    DEFB 251,247,239,7,55,55,55,54,163,99,227,227,227,227,227,255,12,12,12,12,12,12,12,255,195,163,99,227,227,227,227,227
    DEFB 12,12,12,12,12,12,12,12,0,48,120,76,48,0,0,0,0,12,30,50,12,0,0,0,48,48,48,48,48,48,48,48
    DEFB 195,195,195,195,195,195,195,195,53,51,55,55,55,55,55,255,54,53,51,55,55,55,55,55,227,195,163,99,227,227,227,227
    DEFB 55,54,53,51,55,55,55,55,255,128,158,191,171,191,148,128,255,0,0,0,42,127,42,0,255,0,0,0,128,247,143,0
    DEFB 255,1,1,1,1,249,241,1,255,127,128,179,191,179,128,255,255,255,0,49,252,49,0,255,255,255,0,248,243,152,0,255
    DEFB 255,254,1,205,253,205,1,255,225,225,33,225,225,1,225,225,32,80,32,80,32,48,24,12,0,0,0,0,0,0,31,63
    DEFB 0,0,0,0,0,0,224,240,4,10,4,10,4,12,24,48,6,3,1,0,0,0,0,0,39,39,188,223,107,48,31,15
    DEFB 1,63,99,61,1,31,1,14,144,144,241,227,70,28,248,240,96,192,128,0,0,0,0,0,128,252,24,188,128,248,128,112
    DEFB 12,12,24,24,28,0,0,0,48,48,24,24,28,0,0,0,255,136,255,132,132,132,132,132,255,136,255,33,33,33,33,33
    DEFB 132,132,132,132,132,132,132,255,15,31,23,26,31,14,15,7,255,136,255,8,8,8,8,8,255,136,255,66,66,66,66,66
    DEFB 240,248,232,88,248,112,240,224,66,66,66,66,66,66,66,255,132,132,132,132,132,132,132,132,3,0,31,55,53,55,53,23
    DEFB 132,132,132,132,132,0,255,255,15,13,12,12,28,0,0,0,192,0,248,236,172,236,172,232,66,66,66,66,66,66,66,66
    DEFB 240,112,96,96,112,0,0,0,66,66,66,66,66,0,255,255,126,255,153,153,231,126,90,0,0,0,0,0,3,15,29,53
    DEFB 0,0,0,0,240,252,239,175,0,0,0,0,0,0,255,255,0,0,0,0,0,0,248,252,192,192,192,192,192,192,192,192
    DEFB 63,31,0,255,255,0,127,76,82,82,76,127,0,255,255,0,246,237,0,255,255,0,255,153,238,221,0,255,255,0,255,50
    DEFB 165,165,153,255,0,255,255,0,74,74,50,255,0,255,255,0,236,216,0,255,255,0,254,102,150,150,102,254,0,255,255,0
    DEFB 192,255,255,192,192,192,192,192,192,192,192,192,255,255,0,0,0,0,0,0,0,1,3,3,1,7,31,124,240,224,224,192
    DEFB 0,0,0,0,0,0,3,63,0,0,0,0,0,31,248,0,248,192,0,0,0,0,0,0,0,0,7,63,63,60,56,48
    DEFB 0,0,0,0,127,224,0,0,0,0,0,63,248,0,0,3,4,124,252,192,0,0,0,0,31,16,0,0,15,31,28,16
    DEFB 0,0,0,255,0,0,0,254,0,0,0,255,0,0,0,15,254,0,0,62,254,128,0,0,15,0,0,12,15,1,0,0
    DEFB 0,0,0,252,31,0,0,192,0,0,0,0,254,7,0,0,255,15,0,0,240,255,63,15,0,6,7,3,0,0,0,0
    DEFB 0,0,0,0,0,248,31,0,0,0,0,0,0,0,192,252,0,0,224,252,255,63,31,15,31,3,0,0,0,128,128,128
    DEFB 128,224,248,62,15,7,7,3,0,0,0,0,0,128,192,192,3,3,1,0,0,0,0,0,192,224,224,240,124,31,7,1
    DEFB 0,0,0,0,0,0,192,248,48,56,60,63,63,7,0,0,63,3,0,0,0,0,0,0,0,248,31,0,0,0,0,0
    DEFB 0,0,0,0,192,252,124,4,16,28,31,15,0,0,16,31,0,0,224,127,0,0,0,0,3,0,0,248,63,0,0,0
    DEFB 0,0,128,254,62,0,0,254,0,0,1,15,12,0,0,15,254,0,0,0,255,0,0,0,15,0,0,0,255,0,0,0
    DEFB 15,63,255,240,0,0,15,255,0,0,0,0,3,7,6,0,192,0,0,31,252,0,0,0,0,0,7,254,0,0,0,0
    DEFB 15,31,63,255,252,224,0,0,128,128,128,0,0,0,3,31,0,31,248,0,0,0,0,0,252,192,0,0,0,0,0,0
    DEFB 3,7,7,15,62,248,224,128,192,192,128,0,0,0,0,0,30,63,109,127,51,30,127,0,0,0,128,191,183,183,183,0
    DEFB 0,0,0,255,189,189,189,0,0,0,0,192,246,254,246,0,255,255,0,127,64,94,82,82,255,255,0,255,129,189,165,165
    DEFB 94,76,94,64,127,0,255,0,189,153,189,129,255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2,254,0,255,0
    DEFB 126,255,153,153,231,126,90,0,126,255,153,153,231,126,90,0,0,0,0,0,0,0,1,3,0,0,1,7,28,112,192,128
    DEFB 0,0,0,0,0,0,0,1,0,0,0,0,0,1,31,248,15,124,224,0,0,0,0,0,128,0,0,0,0,0,0,0
    DEFB 0,0,0,0,3,255,192,0,0,0,0,0,255,224,0,0,0,0,0,0,255,7,0,0,0,0,0,0,192,255,3,0
    DEFB 0,0,0,0,0,128,248,31,0,0,0,0,0,0,0,128,1,0,0,0,0,0,0,0,240,62,7,0,0,0,0,0
    DEFB 0,0,128,224,56,14,3,1,0,0,0,0,0,0,128,192,0,0,0,0,1,3,7,14,12,24,56,48,96,96,192,192
    DEFB 14,28,112,224,192,128,0,0,0,0,0,0,0,0,1,7,0,0,0,0,28,124,248,224,15,62,60,48,32,0,0,0
    DEFB 0,7,31,30,0,0,0,0,0,254,254,0,0,0,0,0,0,0,0,0,0,1,15,31,0,0,0,0,30,254,248,128
    DEFB 0,15,15,0,0,0,0,0,0,224,254,127,7,0,0,0,0,0,0,0,8,15,15,1,0,0,0,0,0,128,240,248
    DEFB 0,0,0,0,0,6,7,7,0,0,0,0,0,0,128,224,240,124,62,15,7,3,1,1,112,56,14,7,3,1,0,0
    DEFB 0,0,0,0,128,128,128,128,0,0,0,0,128,192,224,112,48,24,28,12,6,6,3,3,1,1,1,3,3,3,3,3
    DEFB 192,128,128,128,0,0,0,0,3,3,3,3,3,1,1,1,0,0,0,0,128,128,128,192,8,8,24,24,24,56,56,56
    DEFB 56,56,56,24,24,24,8,8,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,28,16,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,16,28,62,15,7,3,1,1,1,0,0,1,1,1,3,7,15,62,128,128,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,128,128,3,1,1,1,0,0,0,0,128,128,128,192,192,192,192,192,0,0,0,0,1,1,1,3
    DEFB 192,192,192,192,192,128,128,128,192,192,96,96,48,56,24,12,14,7,3,1,0,0,0,0,0,0,128,192,224,112,28,14
    DEFB 0,0,0,32,48,60,62,15,7,1,0,0,0,0,0,0,224,248,124,28,0,0,0,0,31,15,1,0,0,0,0,0
    DEFB 128,248,254,30,0,0,0,0,0,0,0,0,30,31,7,0,0,0,0,0,0,254,254,0,1,15,15,8,0,0,0,0
    DEFB 248,240,128,0,0,0,0,0,0,0,0,0,0,15,15,0,0,0,0,7,127,254,224,0,1,1,3,7,15,62,124,240
    DEFB 7,7,6,0,0,0,0,0,224,128,0,0,0,0,0,0,128,128,128,128,0,0,0,0,0,0,1,3,7,14,56,112
    DEFB 3,3,6,6,12,28,24,48,112,224,192,128,0,0,0,0,3,1,0,0,0,0,0,0,128,192,112,28,7,1,0,0
    DEFB 0,0,0,0,0,224,124,15,248,31,1,0,0,0,0,0,0,192,255,3,0,0,0,0,0,0,224,255,0,0,0,0
    DEFB 0,0,7,255,0,0,0,0,0,3,255,192,0,0,0,0,0,0,0,0,0,7,62,240,31,248,128,0,0,0,0,0
    DEFB 1,3,14,56,224,128,0,0,192,128,0,0,0,0,0,0,0,0,0,0,0,0,4,4,0,0,0,1,11,11,15,15
    DEFB 31,4,4,4,4,4,4,4,9,15,15,0,2,2,3,10,0,0,0,128,224,224,240,240,32,240,240,0,192,192,128,136
    DEFB 0,0,1,0,2,6,19,42,46,46,59,170,238,238,187,170,174,238,187,170,238,238,187,0,238,238,187,170,238,238,187,0
    DEFB 236,236,185,170,238,238,187,170,0,0,128,128,128,168,184,168,0,1,7,15,63,127,126,125,255,255,255,255,128,63,255,192
    DEFB 255,255,255,255,127,63,219,207,255,255,255,255,254,252,219,243,255,255,255,255,1,252,255,3,0,128,224,240,252,254,126,190
    DEFB 125,123,123,123,123,123,123,125,125,126,127,127,127,127,127,127,158,63,97,105,111,102,48,159,109,101,37,37,101,109,205,155
    DEFB 207,240,63,143,224,255,254,254,56,247,207,24,119,111,108,73,182,166,164,164,166,182,179,217,121,252,134,182,246,102,12,249
    DEFB 28,239,243,56,216,237,109,109,243,15,252,241,7,255,255,255,190,222,222,222,222,222,222,190,190,126,254,254,254,254,254,254
    DEFB 127,127,127,127,63,31,31,15,254,254,255,255,255,255,255,255,73,109,110,119,177,156,207,243,237,217,59,243,198,29,251,231
    DEFB 255,255,127,127,255,255,255,255,254,254,254,254,252,248,248,240,0,15,63,127,255,199,147,199,0,0,0,0,3,15,31,63
    DEFB 255,127,112,63,31,192,247,251,0,240,252,254,255,227,201,227,255,254,14,252,248,3,239,223,0,0,0,0,192,240,248,252
    DEFB 2,3,35,55,119,119,111,238,0,16,24,56,186,250,118,119,222,221,91,123,59,29,7,0,183,187,187,218,220,184,224,0
    DEFB 0,8,24,28,93,95,110,238,64,192,196,236,238,238,246,119,237,221,221,91,59,29,7,0,123,187,218,222,220,184,224,0
    DEFB 61,57,59,59,59,60,31,15,253,254,223,175,223,254,3,254,3,15,63,61,0,127,255,0,255,255,255,239,0,255,255,0
    DEFB 191,127,251,245,251,127,192,127,188,156,220,220,220,60,248,240,255,255,255,247,0,255,255,0,192,240,252,188,0,254,255,0
    DEFB 237,221,221,91,59,29,7,0,123,187,218,222,220,184,224,0,222,221,91,123,59,29,7,0,183,187,187,218,220,184,224,0
    DEFB 198,198,198,255,255,198,198,198,49,49,49,255,255,49,49,49,198,198,198,255,198,198,132,132,49,49,49,255,49,49,33,33
    DEFB 7,30,59,127,95,123,63,0,224,240,248,250,251,243,230,0,124,254,238,254,222,124,0,63,254,255,223,255,247,255,126,0
    DEFB 127,119,255,251,127,63,0,126,158,223,191,183,191,62,0,124,255,239,255,223,255,126,118,0,126,126,118,127,127,126,60,0
    DEFB 0,41,41,41,77,77,77,77,77,77,72,22,22,22,22,77,77,69,7,69,7,77,70,77,70,70,70,22,22,22,22,22
    DEFB 22,22,22,41,41,77,7,7,7,7,7,77,22,22,22,22,22,22,77,77,77,6,6,6,6,6,6,6,6,6,6,77
    DEFB 77,77,77,6,6,6,6,6,6,6,6,77,77,70,70,70,70,70,70,77,75,75,75,75,75,75,75,75,75,75,66,66
    DEFB 75,75,75,75,75,75,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,3,3,3,70,3
    DEFB 3,70,3,3,71,3,66,71,3,66,3,77,7,7,7,7,3,7,7,7,7,7,7,7,7,3,3,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,7,7,7,7,7,7,5,5,7,5,5,7,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,7,7,70,70,7,70,70,70,70,70,70,70,77,77,77,77,77
    DEFB 77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,77,5,5,5,5,5,5,70,70,70,70,70,70,70
    DEFB 70,5,5,7,7,5,5,7,7,66,66,66,66,3,3,3,3,7,7,5,5,7,7,5,5,1,2,3,3,1,1,3
    DEFB 4,2,1,5,6,1,2,7,8,1,1,9,3,2,1,3,3,1,2,10,11,1,1,12,13,2,1,14,10,1,1,3
    DEFB 10,2,1,11,12,1,2,13,14,1,1,10,3,3,3,3,3,3,15,3,16,17,0,0,18,0,19,20,0,21,22,23
    DEFB 24,25,3,26,3,10,27,10,28,29,30,31,32,33,10,34,10,3,10,3,10,27,29,28,31,30,33,32,34,10,3,10
    DEFB 3,22,25,24,26,3,3,35,36,3,37,35,37,38,39,40,39,39,41,39,42,43,3,43,36,44,45,35,36,46,47,35
    DEFB 36,48,49,35,36,3,44,35,36,45,46,35,36,47,48,35,36,49,3,35,36,10,50,51,52,0,0,0,0,0,53,0
    DEFB 54,55,0,56,0,53,55,54,56,0,0,0,0,0,57,58,59,60,0,61,62,63,64,65,66,67,68,69,70,71,72,73
    DEFB 74,75,76,65,66,0,0,77,78,79,80,81,82,83,64,51,66,10,76,51,66,1,2,84,85,1,1,86,87,2,1,88
    DEFB 89,10,22,10,24,90,91,92,93,94,95,96,97,91,98,93,99,100,93,35,36,96,97,35,36,93,101,35,36,83,64,3
    DEFB 102,83,64,103,104,83,64,105,3,83,64,3,3,83,64,102,103,83,64,104,105,3,106,35,36,107,108,35,36,109,3,35
    DEFB 36,106,107,35,36,108,109,35,36,0,0,0,77,0,0,78,0,75,50,65,52,0,79,0,81,80,0,82,0,83,110,51
    DEFB 52,2,1,111,112,1,2,113,114,115,116,10,117,118,119,120,10,3,10,35,36,10,121,35,36,122,10,35,36,10,3,35
    DEFB 36,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,1,1,3,139,2,1,139,139,1,2,139,139,1,1,139
    DEFB 3,1,2,4,5,1,1,6,7,2,1,8,9,2,1,5,6,1,2,7,8,3,139,3,139,139,139,139,139,139,22,139
    DEFB 24,15,17,16,140,0,0,141,142,19,21,143,23,17,0,144,144,0,19,144,144,21,3,23,3,3,139,35,36,139,139,35
    DEFB 36,139,3,35,36,37,145,37,146,147,148,149,150,151,43,152,43,153,153,154,154,0,0,155,156,157,158,159,160,161,162,163
    DEFB 164,165,166,167,168,169,170,171,172,173,174,175,176,0,0,177,178,179,180,0,0,181,182,183,184,185,186,187,188,189,190,191
    DEFB 192,193,194,195,196,197,198,199,200,201,202,0,0,17,0,140,141,0,19,142,143,145,147,146,149,148,151,150,152,0,0,203
    DEFB 204,0,0,205,206,207,208,209,210,208,211,210,212,1,1,139,139,139,3,139,3,83,64,213,214,83,64,214,214,214,214,35
    DEFB 36,214,213,35,36,1,2,4,5,1,1,6,7,2,1,8,9,15,17,16,0,0,0,18,20,19,21,0,23,37,38,37
    DEFB 40,39,39,39,39,41,43,42,43,0,0,215,216,217,218,219,220,221,222,0,0,223,224,0,0,225,226,227,228,0,0,229
    DEFB 230,0,231,0,232,233,0,0,0,234,235,236,220,237,238,239,240,241,242,243,244,245,246,227,247,0,248,249,0,250,0,251
    DEFB 0,252,253,254,255,0,0,0,1,0,2,0,3,4,0,5,0,0,6,0,7,8,0,9,0,10,11,12,13,0,14,0
    DEFB 15,0,0,16,0,17,226,18,19,20,21,22,23,24,25,26,27,217,28,29,30,31,0,0,32,33,0,34,0,35,36,0
    DEFB 0,37,226,227,38,0,0,39,40,0,0,41,42,217,43,44,220,45,46,0,0,1,1,3,84,2,1,85,86,1,2,87
    DEFB 88,1,1,89,3,3,90,3,92,91,94,93,96,95,91,97,93,98,22,99,24,98,3,99,3,3,100,35,36,93,96,35
    DEFB 36,97,93,35,36,101,3,35,36,47,48,49,50,51,0,52,0,53,54,55,56,57,58,56,56,1,1,3,59,2,1,60
    DEFB 61,1,2,62,63,1,1,64,3,3,65,3,66,67,68,69,70,71,72,73,74,75,22,76,24,75,3,76,3,3,77,35
    DEFB 36,78,79,35,36,80,81,35,36,82,3,35,36,0,83,84,85,86,0,87,88,89,90,91,92,93,94,95,96,97,98,99
    DEFB 100,101,102,103,104,93,94,105,106,89,90,107,108,89,90,91,92,93,94,95,96,93,94,105,106,89,90,107,108,1,2,10
    DEFB 111,1,1,112,113,2,1,114,10,10,115,10,10,116,118,117,120,119,10,10,10,10,10,35,36,121,122,35,36,109,110,109
    DEFB 110,109,110,111,112,113,114,115,116,117,118,119,120,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,68,68,17,68,17,85,68,16
    DEFB 81,85,85,84,65,17,5,65,80,80,20,5,0,0,0,0,0,0,0,0,0,0,0,0,0,85,17,85,85,64,80,80
    DEFB 16,68,85,85,17,17,4,5,5,1,84,81,85,85,85,85,85,85,85,85,85,85,0,0,0,0,0,0,0,0,85,85
    DEFB 85,85,170,170,85,85,170,170,170,170,170,170,170,170,170,170,170,85,85,170,170,170,170,170,170,170,170,170,170,170,170,85
    DEFB 85,170,170,170,170,170,170,170,170,170,0,0,0,0,170,170,170,170,170,170,170,80,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,64,16,170,136,34,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,102,85,153,102,85,153,102,85,153,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,85,85,85,85,170,170,170,170,170,170,170,170,170,170,170,170,0,1,2,3,4,5,6,7,8
    DEFB 0,9,10,11,12,5,0,13,14,15,16,17,18,19,20,21,13,22,23,24,25,26,13,27,28,29,30,31,27,32,33,34
    DEFB 27,35,36,37,38,27,27,39,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,44,40,40,45,46,40,40,40,45,46,40,40,40,40,40,47,44,40,40,48,49,40,40,40,48
    DEFB 49,40,40,40,40,40,50,40,40,40,40,40,40,40,40,40,40,40,40,40,40,51,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,52,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,9,10,11,12,5,55,56,57
    DEFB 0,9,10,11,12,5,0,13,22,23,24,58,18,59,60,61,13,22,23,24,25,26,13,27,35,36,37,38,27,62,63,64
    DEFB 27,35,36,37,38,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,65,66,67,68,40,40,40,68,69,70,68,68,40,40,40,44,71,72,73,27,40,40,40,27,74
    DEFB 75,27,27,40,40,40,44,39,76,77,40,40,40,40,40,40,78,40,40,40,40,40,40,39,79,80,40,40,40,40,40,40
    DEFB 78,40,40,40,40,40,40,54,53,53,53,53,81,40,40,47,54,53,53,53,53,53,53,0,9,82,83,12,5,55,56,57
    DEFB 0,9,82,83,12,5,0,13,22,84,85,58,18,59,60,61,13,22,84,85,25,26,13,27,86,87,88,89,27,62,63,64
    DEFB 27,86,87,88,89,27,27,39,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,44,40,40,65,66,67,68,40,40,90,91,40,40,68,68,68,44,40,40,71,72,73,27,40,40
    DEFB 92,93,40,40,27,27,27,40,40,40,40,40,78,40,40,40,40,40,40,40,40,40,40,40,40,40,40,40,78,40,40,40
    DEFB 40,40,40,40,40,40,40,53,53,53,53,53,54,53,53,53,53,53,53,53,53,53,53,0,94,95,96,97,5,98,99,100
    DEFB 0,1,101,102,4,5,0,13,103,104,104,105,18,106,107,108,13,14,109,110,111,26,13,27,112,113,113,114,27,115,116,117
    DEFB 27,28,118,118,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,68,69,70,68,68,40,40,68,65,66,67,68,68,40,40,47,27,74,75,27,27,40,40,27,71
    DEFB 72,73,27,27,40,40,50,40,40,40,40,40,40,40,40,119,120,121,122,123,124,125,50,40,40,40,40,40,40,40,40,126
    DEFB 127,128,129,130,131,132,50,53,53,53,53,53,53,53,53,53,53,81,40,40,47,53,54,0,1,101,102,4,5,98,99,100
    DEFB 0,1,2,3,4,5,0,13,14,133,134,17,18,106,107,108,13,14,15,16,111,26,13,27,28,135,136,31,27,115,116,117
    DEFB 27,28,29,30,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,137,138,40,40,137,138,40,40,137,138,40,40,50,39,40,40,139,140,40,40,139,140
    DEFB 40,40,139,140,40,40,50,39,40,40,40,40,40,40,40,40,40,40,40,40,40,51,50,39,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,52,50,54,81,40,40,47,53,53,53,53,53,53,53,53,53,53,54,0,94,95,96,97,5,96,141,95
    DEFB 0,94,95,96,97,5,0,13,103,104,104,105,18,104,104,104,13,103,104,104,142,26,13,27,112,113,113,114,27,113,113,113
    DEFB 27,112,113,113,114,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,39,40,40,143,144,144,143,40,40,143,144,144,143,40,40,40,39,40,40,145,146,145,145,40,40
    DEFB 145,146,145,145,40,40,40,39,51,40,40,78,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,78,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,54,53,53,53,53,53,53,53,53,53,53,53,0,1,101,102,4,5,147,148,149
    DEFB 0,1,101,102,4,5,0,13,14,109,110,17,18,150,151,152,13,14,109,110,111,26,13,27,28,118,118,31,27,153,154,155
    DEFB 27,28,118,118,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,156,157,158,159
    DEFB 160,161,40,40,40,40,40,65,66,67,68,162,163,164,165,166,167,168,169,65,66,67,68,71,72,73,27,170,171,172,173,174
    DEFB 40,175,176,71,72,73,27,40,40,40,40,177,178,179,180,181,182,183,184,40,76,77,50,40,40,40,40,40,185,186,187,188
    DEFB 189,190,40,40,79,80,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,191,192,193,194,5,98,99,100
    DEFB 0,191,192,193,194,5,0,13,195,196,197,198,18,106,107,108,13,195,196,197,199,26,13,27,200,201,202,203,27,115,116,117
    DEFB 27,200,201,202,203,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,204,205,40,40,204,205,40,40,204,205,40,40,44,39,40,40,206,207,40,40,206,207
    DEFB 40,40,206,207,40,40,44,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,53,81,40,40,47,53,53,53,53,53,53,53,0,208,209,210,211,5,98,99,100
    DEFB 0,208,209,210,211,5,0,13,212,213,214,215,18,106,107,108,13,212,213,214,216,26,13,27,217,218,219,220,27,115,116,117
    DEFB 27,217,218,219,220,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,221,222,40,40,223,224,40,40,221,222,40,40,50,39,40,40,225,226,40,40,227,228
    DEFB 40,40,225,226,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,208,209,210,211,5,98,99,100
    DEFB 0,208,209,210,211,5,0,13,212,213,214,215,18,106,107,108,13,212,213,214,216,26,13,27,217,218,219,220,27,115,116,117
    DEFB 27,217,218,219,220,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,221,222,40,40,229,230,40,40,221,222,40,40,50,39,40,40,225,226,40,40,231,232
    DEFB 40,40,225,226,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,9,10,11,12,5,147,148,149
    DEFB 0,1,101,102,4,5,0,13,22,23,24,58,18,150,151,152,13,14,109,110,111,26,13,27,35,36,37,38,27,153,154,155
    DEFB 27,28,118,118,31,27,27,39,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,39,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,39,40,68,69,70,68,68,40,40,65,66,67,68,40,40,50,39,40,27,74,75,27,27,40,40
    DEFB 71,72,73,27,40,40,50,39,51,40,40,78,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,78,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,54,53,53,53,53,53,53,53,53,53,53,54,0,191,192,193,194,5,233,234,235
    DEFB 0,191,192,193,194,5,0,13,195,196,197,198,18,236,237,238,13,195,196,197,199,26,13,27,200,201,202,203,27,239,240,239
    DEFB 27,200,201,202,203,27,27,39,40,40,40,41,42,40,78,40,40,40,40,40,40,241,40,39,40,40,40,40,40,40,78,40
    DEFB 40,40,40,40,40,242,40,39,40,40,65,66,67,65,66,67,65,66,67,68,40,40,47,39,40,40,71,72,73,71,72,73
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,191,192,193,194,5,233,234,235
    DEFB 0,191,192,193,194,5,0,13,195,196,197,198,18,236,237,238,13,195,196,197,199,26,13,27,200,201,202,203,27,239,240,239
    DEFB 27,200,201,202,203,27,27,39,40,40,40,41,42,40,78,40,40,40,40,40,40,43,40,39,40,40,40,40,40,40,78,40
    DEFB 40,40,40,40,40,40,40,39,40,40,65,66,67,65,66,67,65,66,67,68,40,40,47,39,40,40,71,72,73,71,72,73
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,94,95,96,97,5,233,234,235
    DEFB 0,1,2,3,4,5,0,13,103,104,104,105,18,236,237,238,13,14,15,16,111,26,13,27,112,113,113,114,27,239,240,239
    DEFB 27,28,29,30,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,143,144,144,143,144,40,40,40,143,144,144,143,144,40,40,44,145,146,145,145,146,40,40,40,145
    DEFB 146,145,145,146,40,40,44,39,40,40,40,40,40,40,40,40,40,78,40,40,40,40,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,54,53,53,53,53,53,0,1,2,3,4,5,233,234,235
    DEFB 0,1,101,102,4,5,0,13,14,15,16,17,18,236,237,238,13,14,109,110,111,26,13,27,28,29,30,31,27,239,240,239
    DEFB 27,28,118,118,31,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,68,65,66,67,68,68,40,40,40,65,66,67,68,40,40,47,27,71,72,73,27,27,40,40,40
    DEFB 71,72,73,27,40,40,50,40,40,40,40,119,120,121,122,123,124,125,40,40,40,51,50,40,40,40,40,126,127,128,129,130
    DEFB 131,132,40,40,40,52,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,1,101,102,4,5,98,99,100
    DEFB 0,1,101,102,4,5,0,13,14,133,134,17,18,106,107,108,13,14,133,134,111,26,13,27,28,135,136,31,27,115,116,117
    DEFB 27,28,135,136,31,27,27,40,40,40,40,40,78,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,78,40,40,40
    DEFB 40,40,40,40,40,40,40,81,40,40,65,66,67,68,40,40,65,66,67,68,40,40,40,39,40,40,71,72,73,27,40,40
    DEFB 71,72,73,27,40,40,40,39,51,40,40,40,40,40,40,40,40,78,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,54,53,53,53,53,53,0,1,101,102,4,5,98,99,100
    DEFB 0,1,101,102,4,5,0,13,14,109,110,17,18,106,107,108,13,14,109,110,111,26,13,27,28,118,118,31,27,115,116,117
    DEFB 27,28,118,118,31,27,27,40,40,40,40,41,42,40,40,119,120,121,122,123,124,125,50,40,40,40,40,40,40,40,40,126
    DEFB 127,128,129,130,131,132,50,68,68,68,40,40,40,68,68,68,40,40,40,65,66,67,68,27,27,27,40,40,40,27,27,27
    DEFB 40,40,40,71,72,73,27,40,119,120,121,122,123,124,125,40,40,40,40,40,76,77,50,40,126,127,128,129,130,131,132,40
    DEFB 40,40,40,40,79,80,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,208,209,210,211,5,147,148,149
    DEFB 0,94,95,96,97,5,0,13,212,213,214,215,18,150,151,152,13,103,104,104,142,26,13,27,217,218,219,220,27,153,154,155
    DEFB 27,112,113,113,114,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,243,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,244,39,40,40,68,68,68,40,40,40,65,66,67,68,40,40,47,39,40,40,27,27,27,40,40,40
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,208,209,210,211,5,147,148,149
    DEFB 0,94,95,96,97,5,0,13,212,213,214,215,18,150,151,152,13,103,104,104,142,26,13,27,217,218,219,220,27,153,154,155
    DEFB 27,112,113,113,114,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,39,40,40,68,68,68,40,40,40,65,66,67,68,40,40,47,39,40,40,27,27,27,40,40,40
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,54,45,42,46,0,62,52,48,49
    DEFB 42,43,49,38,104,0,44,45,39,0,42,46,43,0,0,0,0,0,0,0,0,54,48,49,54,40,56,48,44,0,39,40
    DEFB 53,53,0,45,57,43,44,0,42,45,0,51,45,52,105,0,42,46,43,55,43,48,55,0,59,40,44,47,0,40,38,0
    DEFB 40,44,38,40,55,43,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,52,49,42,106,0,57,49,48,51,0,42,45,0,42,46,43
    DEFB 0,55,48,47,55,48,0,40,44,0,42,46,43,55,43,43,57,0,39,45,45,55,107,0,38,45,52,42,46,0,39,43
    DEFB 38,42,0,45,41,0,46,43,49,43,105,48,0,38,42,48,49,0,45,41,0,41,48,60,45,52,49,0,54,52,51,38
    DEFB 0,51,45,52,49,0,0,0,0,46,43,48,53,42,46,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,56,53,40,56,59,105,0,40,42,0,38,39,40,44,47,38,0,39,40,55,43,105,0,39,49
    DEFB 43,44,0,0,0,54,45,39,38,107,0,48,44,55,0,40,38,0,47,45,44,43,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,43,0,38,42,49,45,44,47,49,45,45,50,105,0,38,40,53,60,43,49,0,38,46,40,44,43,38,0,40,44,38
    DEFB 40,55,43,105,0,39,49,43,44,0,42,46,43,0,53,45,56,59,57,40,56,59,0,40,38,0,0,40,44,0,42,46
    DEFB 43,0,50,48,38,45,44,38,0,51,48,49,55,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,49,43,105,0,48,0
    DEFB 38,40,53,60,43,49,0,43,55,47,43,105,0,44,45,39,0,42,46,43,0,55,43,48,55,0,39,40,53,53,0,41
    DEFB 43,43,53,0,40,42,107,0,48,44,55,0,53,40,43,0,0,0,0,55,45,39,44,105,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,59,43,43,57,0,40,42,0,56,53,43,48,44,105,0,42,46
    DEFB 43,0,47,49,48,60,43,51,48,49,55,0,0,40,38,0,38,45,52,42,46,107,0,57,48,38,42,0,42,46,43,0
    DEFB 39,45,53,41,0,49,52,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,40,49,45,44,0,47,45,43,38,0,42,46,49,45,52,47,46,0,42,46,43,0,55,43,48
    DEFB 55,105,0,0,0,54,49,40,44,47,0,50,43,0,38,40,53,60,43,49,0,41,49,45,50,0,52,44,55,43,49,0
    DEFB 42,46,43,53,45,44,47,0,39,48,53,53,105,0,42,46,43,0,38,45,49,56,43,49,43,49,0,42,46,43,49,43
    DEFB 0,46,48,38,0,47,45,53,55,0,41,45,49,0,48,0,53,45,56,59,57,40,56,59,105,0,0,0,0,0,0,44
    DEFB 45,0,53,45,56,59,0,53,43,41,42,0,39,45,49,42,46,0,50,51,0,42,40,50,43,105,0,0,0,50,40,44
    DEFB 55,0,42,46,43,0,46,45,45,55,43,55,0,45,44,43,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,53,43,48,55,0,45,44,107,0
    DEFB 42,46,43,44,105,0,51,45,52,0,46,48,60,43,0,57,48,40,55,105,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,43,44,0,47,45,53,55,105,0,55,45,44,43,104,0,38
    DEFB 46,45,39,0,50,43,0,42,46,43,0,0,0,53,45,56,59,105,0,42,46,43,0,46,45,45,55,43,55,0,45,44
    DEFB 43,0,59,43,43,57,38,0,0,0,0,48,39,48,51,0,41,49,45,50,0,42,39,45,105,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,40,0,48,50,0,39,49,43,44,105,0,40,0,45,57,43,44,0,53,45,56,59,38,105,0
    DEFB 42,43,44,0,0,47,45,53,55,107,0,48,44,55,0,40,0,41,45,53,53,45,39,0,51,45,52,0,42,45,0,42
    DEFB 46,43,0,55,45,45,49,105,0,40,42,0,53,40,43,38,0,48,54,45,52,42,107,0,48,44,55,0,42,46,43,0
    DEFB 0,47,52,48,49,55,38,0,56,48,49,49,51,0,40,42,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40
    DEFB 42,0,38,57,40,44,38,0,48,44,55,0,56,53,45,52,42,38,0,44,45,54,45,55,51,105,0,0,0,39,43,53
    DEFB 53,0,46,40,42,104,0,53,52,56,59,0,40,38,0,39,40,42,46,0,51,45,52,107,0,0,0,48,44,55,0,38
    DEFB 45,0,48,49,43,0,42,46,43,0,47,45,55,38,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,45,53,55,0,48,44,55,0
    DEFB 38,39,43,43,42,105,0,51,45,52,0,48,49,43,0,39,43,53,53,0,0,48,47,48,40,44,105,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,49,51,105,0,40,42,0,46,48,55,0,45,44,43,0,55
    DEFB 49,40,44,59,0,53,43,41,42,0,40,44,0,40,42,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,42,46,43,0,50,45,49,49,40,47,48,44,0,38,43,44,55,38,0,46,43,49,0,56,49
    DEFB 45,39,38,105,0,42,46,43,0,46,45,45,55,43,55,0,45,44,43,0,39,40,53,53,0,44,45,42,0,55,48,49
    DEFB 43,0,0,56,45,50,43,0,44,43,48,49,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44
    DEFB 45,42,46,40,44,47,105,0,42,46,43,0,47,45,55,38,0,55,45,0,44,45,42,0,47,40,60,43,0,41,45,49
    DEFB 0,44,45,42,46,40,44,47,105,0,55,45,0,38,45,50,43,42,46,40,44,47,0,0,0,0,0,39,45,49,42,46
    DEFB 0,48,0,38,45,44,47,0,48,44,55,0,56,45,50,43,0,48,47,48,40,44,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,0,38,42,45,53,43,0
    DEFB 48,0,56,49,45,39,44,105,0,46,43,0,47,45,42,0,48,0,0,0,0,56,48,47,43,105,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,50,51,0,54,45,45,59,104,0,42,46,43,44,0,42,48,59
    DEFB 43,0,39,46,48,42,0,40,42,0,0,0,0,42,48,52,47,46,42,0,50,43,105,0,38,39,40,44,47,107,0,48
    DEFB 44,55,0,53,40,47,46,42,0,0,0,39,40,53,53,0,53,43,48,60,43,0,42,46,43,0,54,53,48,55,43,105
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,53,40,47,46,42,0,47,45,43,38,0,39,46,43,49,43,0,48,0,38,39,45,49,55,0
    DEFB 0,0,0,0,0,56,48,44,44,45,42,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40
    DEFB 0,39,48,38,0,39,40,38,43,0,45,44,56,43,105,0,48,0,38,45,49,56,43,49,43,49,0,0,0,42,45,45
    DEFB 59,0,50,51,0,54,45,45,59,0,52,57,0,42,45,0,42,46,43,0,38,45,53,48,49,105,0,54,49,40,44,47
    DEFB 0,40,42,107,0,48,44,55,0,40,0,39,40,53,53,0,57,52,42,0,53,40,47,46,42,40,44,0,51,45,52,49
    DEFB 0,38,39,45,49,55,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,49,43,0,42,46,43,0
    DEFB 59,40,44,47,0,38,39,45,49,43,0,44,43,60,43,49,0,42,45,0,0,55,40,43,105,0,46,43,0,46,48,38
    DEFB 0,59,43,57,42,0,46,40,38,0,39,45,49,55,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,49,42,46,107,0,42,46,43,0,56,48,38,42,53,43
    DEFB 0,39,48,53,53,105,0,43,48,38,42,107,0,42,46,43,0,47,49,43,43,44,0,53,48,44,43,0,48,44,55,0
    DEFB 42,46,43,0,42,46,45,49,44,0,0,47,48,42,43,105,0,39,43,38,42,107,0,42,46,43,0,46,45,53,53,45
    DEFB 39,0,45,48,59,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,42,46,43,0,45,48,59,0,40,38,0,40,44,0,42,39,45,107,0,48,44,55,0,38,45
    DEFB 0,40,38,0,0,42,46,43,0,48,61,43,105,0,42,46,43,0,47,49,48,60,43,51,48,49,55,0,53,40,43,38
    DEFB 0,0,0,38,45,52,42,46,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,48
    DEFB 0,41,48,53,53,43,44,0,45,48,59,0,38,46,52,42,38,0,42,46,43,0,39,48,51,0,0,0,0,38,45,52
    DEFB 42,46,105,0,42,46,43,49,43,0,40,38,0,48,44,0,48,61,43,0,48,42,0,42,46,43,0,57,45,38,42,43
    DEFB 49,44,107,0,48,44,55,0,48,0,39,45,49,50,0,42,46,48,42,0,50,40,44,55,38,40,42,105,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,38,42,45,44,43
    DEFB 38,0,46,52,50,105,0,38,45,50,43,39,46,43,49,43,0,0,0,0,0,44,43,48,49,107,0,42,46,43,0,54
    DEFB 48,49,49,45,39,0,47,40,60,43,38,0,52,57,0,39,46,48,42,40,42,0,46,45,53,55,38,105,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,55,48,47,55,48,0,53,48,52,47,46,38,0
    DEFB 48,44,55,0,38,42,40,49,38,0,46,40,38,56,48,52,53,55,49,45,44,105,0,51,45,52,0,48,49,43,0,39
    DEFB 46,45,53,43,0,48,47,48,40,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,42,46,43,0,54,48,49,49,45,39,0,40,38,0,45,57,43,44,105,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56
    DEFB 52,42,0,40,44,0,42,46,43,0,38,42,45,44,43,108,0,39,48,59,43,0,42,46,43,0,0,0,0,42,46,49
    DEFB 43,43,0,48,44,55,0,40,0,45,57,43,44,105,0,42,46,43,0,39,40,42,56,46,0,0,0,38,42,45,44,43
    DEFB 0,59,44,45,39,38,0,42,46,43,0,45,49,55,43,49,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,39,43,38,42,107,0,42,46,43
    DEFB 0,42,46,45,49,44,0,47,48,42,43,105,0,43,48,38,42,107,0,0,0,54,49,40,47,40,55,109,38,0,38,46
    DEFB 49,40,44,43,105,0,42,46,43,0,55,43,48,55,0,53,40,43,0,54,43,51,45,44,55,0,42,46,43,0,39,45
    DEFB 53,41,0,49,52,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,54,49,40,47,40,55,0,42,48,59,43,38,0,42,46,43,0
    DEFB 56,48,44,55,53,43,107,0,48,44,55,0,0,40,42,0,53,40,47,46,42,38,105,0,39,43,48,49,0,50,51,0
    DEFB 50,48,44,42,53,43,105,0,0,0,0,41,40,49,43,0,39,40,53,53,0,59,44,45,39,0,51,45,52,105,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,54,49,40,47,40,55,0,59,43,43,57,38,0,51,45,52,105,0,51,45,52,49,0,39,45
    DEFB 52,44,55,38,0,56,53,45,38,43,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44
    DEFB 45,0,41,40,49,43,0,56,48,44,0,46,52,49,42,0,51,45,52,0,40,44,0,50,51,0,0,0,0,50,48,44
    DEFB 42,53,43,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40,0,48,50,0,54,49,40,47
    DEFB 40,55,105,0,48,0,62,52,48,49,42,43,49,0,53,40,43,38,0,40,44,42,46,43,0,41,40,49,43,0,54,43
    DEFB 53,45,39,105,0,54,49,40,44,47,0,50,43,0,42,46,43,0,0,56,48,44,55,53,43,0,41,49,45,50,0,42
    DEFB 46,43,0,53,40,54,49,48,49,51,0,48,44,55,0,0,0,51,45,52,0,38,46,48,53,53,0,39,48,53,59,0
    DEFB 42,46,49,45,52,47,46,105,0,0,0,0,0,0,0,42,46,43,0,47,49,45,52,44,55,0,40,38,0,38,42,40
    DEFB 53,53,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,41,40,60,43,0,39,46,45,0,39,45,52,53,55,0,44,45,42,0,53,40,43,0,55,45
    DEFB 39,44,105,0,0,38,40,53,60,43,49,107,0,48,44,55,0,45,44,53,51,0,38,40,53,60,43,49,107,0,39,40
    DEFB 53,53,0,57,43,49,38,52,48,55,43,0,42,46,43,50,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,49,43,43,0,38,42,45,44,43,38,0,38,53,43,43,57,105,0,38,42,49,40,59,43,0,42,46,43,43,48,38
    DEFB 42,107,0,39,46,43,49,43,0,42,46,43,0,38,52,44,0,47,43,42,38,0,52,57,105,0,0,42,46,43,44,0
    DEFB 42,46,43,0,39,43,38,42,107,0,39,46,43,49,43,0,40,42,0,53,40,43,38,0,0,55,45,39,44,105,0,42
    DEFB 46,43,44,0,42,46,43,0,44,45,45,44,105,0,0,0,0,0,0,0,0,0,0,42,46,43,0,43,56,46,45,0
    DEFB 55,40,43,38,105,0,54,43,47,40,44,0,48,47,48,40,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,53,52,47,46,0,45,41,0,42,46,43,0,53,45,44,47,0
    DEFB 48,49,50,104,0,0,0,0,0,0,0,0,0,53,40,47,46,42,44,40,44,47,0,56,53,43,48,49,38,0,42,46
    DEFB 43,0,49,45,45,50,0,48,44,55,0,44,45,42,46,40,44,47,0,56,48,44,0,46,48,49,50,0,51,45,52,105
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,48,53,53,0,42,46,49,43,43,0,46,48,44,47,0,40,44,0,42,46,43,0,48,40,49
    DEFB 0,0,0,0,0,42,45,47,43,42,46,43,49,105,0,41,48,49,0,54,43,53,45,39,107,0,48,0,53,45,56,59
    DEFB 0,0,0,41,48,53,53,38,0,45,57,43,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40
    DEFB 42,0,49,40,44,47,38,107,0,48,44,55,0,44,45,42,46,40,44,47,0,48,44,38,39,43,49,38,105,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,39,0,42,46,48,42,0
    DEFB 40,38,0,48,0,46,48,50,104,0,43,48,42,0,39,40,42,46,0,0,0,50,43,105,0,51,45,52,0,39,40,53
    DEFB 53,0,46,48,60,43,0,48,0,38,42,45,52,42,43,49,0,0,0,46,43,48,49,42,0,41,45,49,0,40,42,105
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,43,44,0,47,45,53,55,0,41,45,49,0,48,0,46,45
    DEFB 42,0,55,40,44,44,43,49,105,0,0,0,0,42,46,43,49,43,105,0,51,45,52,0,48,49,43,0,39,46,45,53
    DEFB 43,0,48,47,48,40,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,54,48,56,59,0,41,45,49,0,38,43,56,45,44,55,38,106,0,42,43,44,0,47,45,53
    DEFB 55,0,0,0,0,54,52,51,38,0,48,0,46,45,42,0,55,40,44,44,43,49,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44
    DEFB 45,42,46,40,44,47,0,42,45,0,56,45,45,59,104,0,42,46,43,49,43,0,40,38,0,48,0,0,0,46,48,50
    DEFB 0,40,44,0,42,46,43,0,56,45,53,55,0,53,48,49,55,43,49,107,0,54,52,42,0,40,0,39,40,53,53,0
    DEFB 44,45,42,0,47,45,0,55,45,39,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,45,39,44,0,46,43,0,47
    DEFB 45,43,38,104,0,54,49,48,44,0,39,40,57,43,38,0,46,40,38,0,0,38,39,45,49,55,105,0,42,46,43,0
    DEFB 59,40,44,47,0,40,38,0,51,45,52,49,38,107,0,0,0,0,0,41,49,40,43,44,55,105,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,0,53,48,52,47,46,38,0,48,42,0,51,45,52,49
    DEFB 0,38,39,45,49,55,105,0,44,45,44,43,0,47,45,0,52,57,0,42,45,0,42,46,43,0,46,40,47,46,0,38
    DEFB 43,48,42,105,0,38,40,49,0,0,0,54,49,48,44,0,40,44,0,42,46,43,0,47,52,48,49,55,0,49,45,45
    DEFB 50,0,40,38,0,48,0,0,0,54,43,42,42,43,49,0,50,48,42,56,46,105,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,53,40,38,42,43,44,104,0,44,45,54,45,55,51,0,55,40,43,38,0,39,46,40,53,43
    DEFB 0,42,46,40,38,57,53,48,51,38,105,0,46,48,60,43,0,48,44,45,42,46,43,49,0,53,40,41,43,107,0,39
    DEFB 40,42,46,50,51,0,42,46,48,44,59,38,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38
    DEFB 42,48,51,0,41,45,49,0,45,44,43,0,50,45,49,43,0,60,43,49,38,43,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,48,0,50,40,44,38,42,49,43
    DEFB 53,0,39,40,42,46,0,44,45,0,46,48,49,57,105,0,40,0,0,0,0,55,49,45,57,57,43,55,0,40,42,0
    DEFB 54,43,46,40,44,55,0,42,46,43,0,42,46,45,49,44,0,0,0,47,48,42,43,105,0,48,0,38,39,45,49,55
    DEFB 0,39,45,52,53,55,0,56,52,42,0,42,46,45,38,43,0,42,46,45,49,44,38,105,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,38,42,48,40,49,0,40,38,0,56,53,43,48
    DEFB 49,105,0,40,0,38,46,48,53,53,0,0,0,47,52,48,49,55,0,42,46,40,38,0,41,40,49,43,105,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,48,44,0,45,47,49,43,0,45,44,0,42,46,43,0,59,40,44,47,109,38,0,38,42,48
    DEFB 40,49,106,0,40,48,50,0,54,49,48,44,107,0,48,44,55,0,40,0,48,50,0,39,40,42,46,0,51,45,52,105
    DEFB 0,0,0,42,48,59,43,0,50,43,0,42,45,0,46,40,50,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56
    DEFB 46,48,40,44,38,0,49,52,44,0,40,44,0,42,46,43,0,39,48,53,53,105,0,54,43,53,45,39,107,42,46,43
    DEFB 0,45,52,54,53,40,43,42,42,43,0,38,42,48,44,55,38,0,45,57,43,44,105,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,50,51,0,49,40,44,47,105,0
    DEFB 42,46,43,44,0,39,43,48,49,0,50,51,0,60,43,40,53,108,0,0,0,42,46,43,0,46,45,45,55,43,55,0
    DEFB 45,44,43,0,39,40,53,53,0,41,40,44,55,0,51,45,52,0,0,46,48,53,41,0,48,38,0,45,41,42,43,44
    DEFB 105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,39,0,40,0,56,48,44,0,49,43,38,42,105,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,40,0,55,40,43,55,0,39,48,40,42,40,44,47,105,0,50,51,0,49,40,44,47,0,40
    DEFB 38,0,40,44,0,42,46,43,0,45,52,54,53,40,43,42,42,43,107,0,54,43,46,40,44,55,0,42,46,43,0,0
    DEFB 0,0,0,54,48,49,38,105,0,48,0,53,43,60,43,49,0,40,44,0,42,46,43,0,47,52,48,49,55,0,0,0
    DEFB 0,49,45,45,50,0,53,40,41,42,38,0,42,46,43,50,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,43,0,39,48,42,43,49,0,42,48,38,42,43,38,0,45,41,0,57,49,48,51,43,49,38,105,0,0,51,45,52
    DEFB 0,48,49,43,0,39,43,53,53,0,48,47,48,40,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,49,51,107,0,48,44,55,0
    DEFB 60,43,49,51,0,55,43,43,57,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,42,49,45,44,47,0,38,42,52,41,41,105,0,39,46,40
    DEFB 56,46,0,39,48,51,0,39,48,38,0,0,0,52,57,106,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,40,0,46,43,48,49,55,0,42,46,43,50,0,49,40,44,47,104,0,47,45,0,42,45,0
    DEFB 42,46,43,0,0,42,49,43,48,38,52,49,51,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,49,43,43,0,54,43,53,53,38,0,41,49,43,43,0,42,46,43,0,42,49,43,48,38,52,49,43,105,41,40,49
    DEFB 38,42,0,42,46,43,0,56,46,48,57,43,53,107,0,42,46,43,44,0,42,46,43,0,0,0,0,42,49,45,57,46
    DEFB 51,0,46,48,53,53,107,0,42,46,43,44,0,42,46,43,0,47,48,53,53,43,49,51,105,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,40,49,0,48,43,55,105,0
    DEFB 46,43,0,55,52,56,59,43,55,0,42,45,45,0,53,48,42,43,105,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,46,45,48,49,55,0,53,40,43,38,0,45,57
    DEFB 43,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,48,0,56,46,48,49,50,0,46,45,53,55,38,0,42,46,43,0,46,45,48,49,55,0,38
    DEFB 46,52,42,105,0,45,44,0,40,42,108,0,42,46,49,43,43,0,54,43,53,53,38,105,0,48,38,59,0,40,44,0
    DEFB 42,46,43,55,52,44,47,43,45,44,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46
    DEFB 43,0,56,46,48,49,47,43,38,0,53,40,59,43,0,42,46,43,0,54,45,48,49,105,0,53,43,42,0,42,46,43
    DEFB 0,39,48,53,53,0,38,42,45,57,0,46,40,50,105,0,38,42,49,40,59,43,0,0,0,0,0,39,46,40,53,43
    DEFB 0,46,43,0,49,43,43,53,38,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,45,50,43,42,46,40,44,47
    DEFB 0,54,49,43,48,42,46,43,38,0,52,44,55,43,49,0,42,46,43,0,0,39,48,42,43,49,105,0,40,42,0,40
    DEFB 38,0,40,44,0,44,45,0,46,52,49,49,51,105,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,53,48,38,42,0,38,42,45,44,43,0,49,45
    DEFB 53,53,38,0,48,39,48,51,105,0,42,46,43,57,40,56,59,0,40,38,0,55,45,44,43,0,41,45,49,105,0,42
    DEFB 46,43,0,59,40,44,47,38,0,0,0,53,40,43,0,54,43,51,45,44,55,105,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,42,46,43,0,49,45,45,41,0,56,48,50,43,0,55,45,39,44,0,46,43,49,43,105,0
    DEFB 48,0,0,0,0,57,40,56,59,0,39,45,52,53,55,0,38,46,40,41,42,0,40,42,105,0,42,46,43,51,0,55
    DEFB 52,47,0,39,40,42,46,0,45,44,43,0,40,44,0,42,46,43,0,54,45,44,43,0,57,40,42,105,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42
    DEFB 46,43,0,56,49,45,39,44,0,40,38,0,40,44,0,41,45,52,49,0,62,52,48,49,42,43,49,38,105,41,40,44
    DEFB 55,0,42,46,43,50,0,48,53,53,105,0,42,46,43,0,53,40,44,43,0,54,43,53,45,39,0,42,43,53,53,38
    DEFB 0,51,45,52,0,39,46,48,42,0,42,45,0,55,45,0,44,43,61,42,107,0,48,44,55,42,46,43,0,48,49,49
    DEFB 45,39,38,0,39,46,40,56,46,0,39,48,51,0,42,45,0,47,45,105,0,0,0,38,45,105,0,51,45,52,0,46
    DEFB 48,60,43,0,54,49,45,52,47,46,42,0,50,43,0,50,51,0,0,0,0,56,49,45,39,44,105,0,59,44,43,43
    DEFB 53,107,0,45,49,0,40,0,38,46,48,53,53,0,39,43,48,49,0,51,45,52,0,42,45,45,105,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,54,48,49,49,45,39,0,59,40,44,47,0,40
    DEFB 38,0,55,52,38,42,105,0,46,40,38,0,0,56,46,48,40,49,0,40,38,0,43,50,57,42,51,105,0,38,43,42
    DEFB 0,42,46,43,0,56,49,45,39,44,0,52,57,45,44,0,40,42,105,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0
    SECTION BANK_7
    DEFB 0,0,63,48,252,12,0,0,0,0,127,64,254,2,0,0,0,0,255,128,255,1,0,0,1,1,255,16,255,8,128,128
    DEFB 1,1,255,48,255,12,128,128,1,1,223,87,251,234,128,128,1,1,255,37,255,164,128,128,1,1,255,39,255,228,128,128
    DEFB 1,1,255,0,255,0,128,128,0,0,255,134,255,97,0,0,0,0,253,141,191,177,0,0,0,0,127,74,254,82,0,0
    DEFB 0,0,63,32,252,4,0,0,3,3,255,255,255,255,192,192,31,28,255,0,255,0,224,32,63,32,255,6,255,4,240,48
    DEFB 127,65,255,3,255,8,248,8,255,129,255,0,255,16,248,8,255,130,255,16,255,17,252,4,255,130,255,0,255,16,252,132
    DEFB 255,134,255,64,255,136,254,194,255,134,255,0,255,9,126,66,253,133,255,0,246,22,254,130,253,133,255,36,240,144,252,132
    DEFB 252,132,255,255,241,241,248,8,253,133,255,0,251,10,248,8,255,134,255,0,255,12,248,8,127,66,255,17,255,12,240,16
    DEFB 127,66,255,0,251,10,224,32,127,66,255,8,255,15,192,192,127,67,255,7,255,1,0,0,61,37,252,4,255,128,128,128
    DEFB 25,25,252,4,127,64,192,64,1,1,252,4,63,32,192,64,1,1,252,4,63,32,128,128,1,1,252,4,127,64,128,128
    DEFB 3,2,252,4,127,65,0,0,7,4,252,4,254,130,0,0,15,8,252,4,252,132,0,0,7,7,248,248,120,120,0,0
    DEFB 0,0,63,48,252,12,0,0,0,0,127,64,254,2,0,0,0,0,255,128,255,1,0,0,1,1,255,16,255,8,128,128
    DEFB 1,1,255,48,255,12,128,128,1,1,223,87,251,234,128,128,1,1,255,37,255,164,128,128,1,1,255,39,255,228,128,128
    DEFB 1,1,255,0,255,0,128,128,0,0,255,134,255,97,0,0,0,0,253,141,191,177,0,0,0,0,127,74,254,82,0,0
    DEFB 0,0,63,32,252,4,0,0,3,3,255,255,255,255,192,192,7,4,255,0,255,0,248,56,15,12,255,32,255,96,252,4
    DEFB 31,16,255,16,255,192,254,130,31,16,255,8,255,0,255,129,63,32,255,136,255,8,255,65,63,33,255,8,255,0,255,65
    DEFB 127,67,255,17,255,2,255,97,126,66,255,144,255,0,255,97,127,65,111,104,255,0,191,161,63,33,15,9,255,36,191,161
    DEFB 31,16,143,143,255,255,63,33,31,16,223,80,255,0,191,161,31,16,255,48,255,0,255,97,15,8,255,48,255,136,254,66
    DEFB 7,4,223,80,255,0,254,66,3,3,255,240,255,16,254,66,0,0,255,128,255,224,254,194,1,1,255,1,63,32,188,164
    DEFB 3,2,254,2,63,32,152,152,3,2,252,4,63,32,128,128,1,1,252,4,63,32,128,128,1,1,254,2,63,32,128,128
    DEFB 0,0,254,130,63,32,192,64,0,0,127,65,63,32,224,32,0,0,63,33,63,32,240,16,0,0,30,30,31,31,224,224
    DEFB 6,6,6,6,6,71,71,71,71,71,6,71,71,6,6,6,66,66,6,6,66,6,6,6,6,66,6,6,6,6,6,6
    DEFB 6,6,6,71,71,71,71,71,6,71,71,6,6,6,66,66,6,6,66,6,6,6,6,66,6,6,6,6,6,6,6,6
    DEFB 6,71,71,71,71,71,6,71,71,6,6,6,66,66,6,6,66,6,6,6,6,66,6,6,6,6,6,6,6,6,6,71
    DEFB 71,71,71,71,6,6,71,71,6,6,6,66,66,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,71,71,71
    DEFB 71,71,6,71,71,6,6,6,66,66,6,6,6,6,6,66,66,6,6,6,66,66,6,6,6,6,6,71,71,71,71,71
    DEFB 6,71,71,6,6,6,66,66,6,6,6,6,6,66,66,6,6,6,66,66,6,6,6,6,6,71,71,71,71,71,6,71
    DEFB 71,6,6,6,66,66,6,6,6,6,6,66,66,6,6,6,66,66,6,6,6,6,6,71,71,71,71,71,6,6,71,71
    DEFB 6,6,6,66,66,6,6,6,6,6,66,6,6,6,6,66,0,0,127,96,224,96,0,0,1,1,255,128,248,24,0,0
    DEFB 3,2,255,0,252,4,0,0,7,4,255,22,254,130,0,0,7,4,249,25,254,130,0,0,15,8,249,105,255,97,0,0
    DEFB 15,8,240,48,255,193,0,0,15,9,255,223,255,185,0,0,31,16,255,112,255,224,128,128,31,16,255,112,255,224,128,128
    DEFB 15,9,255,223,255,185,128,128,15,8,240,48,255,192,192,64,15,8,249,105,255,96,192,64,7,4,249,25,255,128,192,64
    DEFB 7,4,255,22,255,128,192,64,3,2,255,0,255,7,254,254,1,1,255,128,255,0,255,1,0,0,127,103,255,1,254,206
    DEFB 0,0,63,32,255,254,240,16,0,0,31,24,255,0,224,32,0,0,63,36,255,0,240,144,0,0,63,32,255,0,240,16
    DEFB 0,0,63,48,255,0,224,96,0,0,127,76,255,3,224,32,0,0,255,131,255,248,224,32,0,0,255,224,255,1,192,192
    DEFB 1,1,255,48,255,6,192,64,1,1,255,0,255,0,128,128,1,1,255,128,255,2,128,128,3,2,255,96,255,57,0,0
    DEFB 15,12,255,31,254,194,0,0,31,19,255,0,255,13,0,0,31,16,255,0,255,1,0,0,31,24,255,0,254,6,0,0
    DEFB 63,38,255,0,255,27,160,160,31,26,255,82,255,74,240,80,47,41,255,37,255,36,252,172,255,210,255,146,255,82,255,75
    DEFB 255,73,255,41,255,37,255,36,182,182,214,214,218,218,219,219,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,2,0,0
    DEFB 0,0,128,128,7,5,0,0,1,1,192,64,2,2,0,0,0,0,225,161,130,130,0,0,0,0,79,78,215,85,0,0
    DEFB 8,8,31,16,250,42,0,0,28,20,63,33,252,4,16,16,8,8,63,40,252,4,56,40,0,0,127,112,254,46,16,16
    DEFB 0,0,255,145,255,9,0,0,3,3,255,24,255,12,192,192,111,109,255,72,255,48,246,182,255,146,255,9,255,16,255,137
    DEFB 255,144,255,8,255,20,254,10,111,111,247,247,235,235,244,244,0,0,7,6,254,6,0,0,0,0,31,24,255,1,128,128
    DEFB 0,0,63,32,255,0,192,64,0,0,127,65,255,104,224,32,0,0,127,65,159,152,224,32,0,0,255,134,159,150,240,16
    DEFB 0,0,255,131,15,12,240,16,0,0,255,157,255,251,240,144,1,1,255,7,255,14,248,8,1,1,255,7,255,14,248,8
    DEFB 1,1,255,157,255,251,240,144,3,2,255,3,15,12,240,16,3,2,255,6,159,150,240,16,3,2,255,1,159,152,224,32
    DEFB 3,2,255,1,255,104,224,32,127,127,255,224,255,0,192,64,255,128,255,0,255,1,128,128,127,115,255,128,254,230,0,0
    DEFB 15,8,255,127,252,4,0,0,7,4,255,0,248,24,0,0,15,9,255,0,252,36,0,0,15,8,255,0,252,4,0,0
    DEFB 7,6,255,0,252,12,0,0,7,4,255,192,254,50,0,0,7,4,255,31,255,193,0,0,3,3,255,128,255,7,0,0
    DEFB 3,2,255,96,255,12,128,128,1,1,255,0,255,0,128,128,1,1,255,64,255,1,128,128,0,0,255,156,255,6,192,64
    DEFB 0,0,127,67,255,248,240,48,0,0,255,176,255,0,248,200,0,0,255,128,255,0,248,8,0,0,127,96,255,0,248,24
    DEFB 5,5,255,216,255,0,252,100,15,10,255,82,255,74,248,88,63,53,255,36,255,164,244,148,255,210,255,74,255,73,255,75
    DEFB 255,36,255,164,255,148,255,146,219,219,91,91,107,107,109,109,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,64,64,0,0,0,0
    DEFB 0,0,224,160,1,1,0,0,0,0,64,64,3,2,128,128,0,0,65,65,135,133,0,0,0,0,235,170,242,114,0,0
    DEFB 0,0,95,84,248,8,16,16,8,8,63,32,252,132,56,40,28,20,63,32,252,20,16,16,8,8,127,116,254,14,0,0
    DEFB 0,0,255,144,255,137,0,0,3,3,255,48,255,24,192,192,111,109,255,12,255,18,246,182,255,145,255,8,255,144,255,73
    DEFB 127,80,255,40,255,16,255,9,47,47,215,215,239,239,246,246,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67
    DEFB 67,67,67,67,6,6,6,6,6,6,6,6,6,6,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67,67,67
    DEFB 67,67,6,6,6,6,6,6,6,6,6,6,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67,67,67,67,67
    DEFB 6,6,6,6,6,6,6,6,6,6,66,66,66,66,66,67,67,66,66,67,67,67,67,67,67,67,67,67,67,67,6,6
    DEFB 6,6,6,6,6,6,6,6,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67,67,67,67,67,6,6,6,6
    DEFB 6,6,6,6,6,6,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67,67,67,67,67,6,6,6,6,6,6
    DEFB 6,6,6,6,66,66,66,66,66,67,66,66,67,67,67,67,67,67,67,67,67,67,67,67,6,6,6,6,6,6,6,6
    DEFB 6,6,66,66,66,66,66,67,67,66,66,67,67,67,67,67,67,67,67,67,67,67,6,6,6,6,6,6,6,6,6,6
    DEFB 0,0,15,12,240,48,128,128,0,0,31,16,251,11,192,64,0,0,31,18,255,12,192,64,0,0,29,21,255,136,192,64
    DEFB 0,0,31,18,255,12,224,32,0,0,15,8,243,18,224,32,0,0,7,6,249,121,224,32,0,0,15,8,252,4,192,192
    DEFB 0,0,31,17,254,2,0,0,128,128,31,18,255,1,0,0,255,127,255,242,255,33,0,0,255,0,255,0,255,32,128,128
    DEFB 255,0,255,1,255,32,128,128,255,207,255,249,255,65,0,0,254,134,63,33,255,1,224,224,255,129,127,64,255,131,248,24
    DEFB 255,0,255,128,255,252,252,4,255,32,255,34,255,8,252,4,255,0,255,36,255,8,254,2,255,132,255,36,255,8,254,2
    DEFB 127,124,255,32,255,8,255,1,7,4,255,8,255,8,255,17,3,2,255,0,255,1,255,17,3,2,255,0,255,0,255,9
    DEFB 3,2,255,36,255,144,255,9,3,2,255,36,255,144,255,9,3,2,255,22,255,208,254,26,3,2,249,25,47,40,244,20
    DEFB 7,4,252,4,15,8,248,136,15,8,255,67,15,8,252,196,31,16,191,176,143,136,190,162,63,33,15,12,207,72,159,145
    DEFB 126,66,3,2,207,72,143,137,124,68,3,2,207,72,143,137,120,72,7,4,143,136,159,145,120,72,7,4,143,136,158,146
    DEFB 248,136,15,8,143,136,190,162,248,136,15,9,31,16,190,162,248,8,31,17,31,16,254,194,240,240,14,14,15,15,60,60
    DEFB 0,0,15,12,240,48,128,128,0,0,31,16,251,11,192,64,0,0,31,18,255,12,192,64,0,0,29,21,255,136,192,64
    DEFB 0,0,31,18,255,12,224,32,0,0,15,8,243,18,224,32,0,0,7,6,249,121,224,32,0,0,15,8,252,4,192,192
    DEFB 0,0,31,17,254,2,0,0,128,128,31,18,255,1,0,0,255,127,255,242,255,33,0,0,255,0,255,0,255,32,128,128
    DEFB 255,0,255,1,255,32,128,128,255,207,255,249,255,65,0,0,254,134,63,33,255,1,224,224,255,129,127,64,255,131,248,24
    DEFB 255,0,255,128,255,252,252,4,255,32,255,34,255,8,252,4,255,0,255,36,255,8,254,2,255,132,255,36,255,8,254,2
    DEFB 127,124,255,32,255,8,255,1,7,4,255,8,255,8,255,17,3,2,255,0,255,1,255,17,3,2,255,0,255,0,255,9
    DEFB 3,2,255,36,255,144,255,9,3,2,255,36,255,144,255,9,3,2,255,22,255,208,254,26,3,2,249,25,47,40,244,20
    DEFB 3,2,252,4,15,8,240,16,3,2,254,2,15,8,224,32,1,1,255,17,31,16,192,64,1,1,255,24,191,160,224,32
    DEFB 0,0,255,140,191,162,224,32,0,0,255,136,159,145,240,16,1,1,255,17,15,8,248,136,3,2,254,34,7,4,248,72
    DEFB 7,4,252,68,3,2,252,68,7,4,252,68,3,2,252,100,15,8,248,72,7,4,252,68,7,7,176,176,3,3,184,184
    DEFB 1,1,15,12,240,48,0,0,3,2,223,208,248,8,0,0,3,2,255,48,248,72,0,0,3,2,255,17,184,168,0,0
    DEFB 7,4,255,48,248,72,0,0,7,4,207,72,240,16,0,0,7,4,159,158,224,96,0,0,3,3,63,32,240,16,0,0
    DEFB 0,0,127,64,248,136,0,0,0,0,255,128,248,72,1,1,0,0,255,132,255,79,255,254,1,1,255,4,255,0,255,0
    DEFB 1,1,255,4,255,128,255,0,0,0,255,130,255,159,255,243,7,7,255,128,252,132,127,97,31,24,255,193,254,2,255,129
    DEFB 63,32,255,63,255,1,255,0,63,32,255,16,255,68,255,4,127,64,255,16,255,36,255,0,127,64,255,16,255,36,255,33
    DEFB 255,128,255,16,255,4,254,62,255,136,255,16,255,16,224,32,255,136,255,128,255,0,192,64,255,144,255,0,255,0,192,64
    DEFB 255,144,255,9,255,36,192,64,255,144,255,9,255,36,192,64,127,88,255,11,255,104,192,64,47,40,244,20,159,152,192,64
    DEFB 31,17,240,16,63,32,224,32,63,35,240,16,255,194,240,16,125,69,241,17,253,13,248,8,249,137,243,18,240,48,252,132
    DEFB 241,145,243,18,192,64,126,66,241,145,243,18,192,64,62,34,249,137,241,17,224,32,30,18,121,73,241,17,224,32,30,18
    DEFB 125,69,241,17,240,16,31,17,125,69,248,8,240,144,31,17,127,67,248,8,248,136,31,16,60,60,240,240,112,112,15,15
    DEFB 1,1,15,12,240,48,0,0,3,2,223,208,248,8,0,0,3,2,255,48,248,72,0,0,3,2,255,17,184,168,0,0
    DEFB 7,4,255,48,248,72,0,0,7,4,207,72,240,16,0,0,7,4,159,158,224,96,0,0,3,3,63,32,240,16,0,0
    DEFB 0,0,127,64,248,136,0,0,0,0,255,128,248,72,1,1,0,0,255,132,255,79,255,254,1,1,255,4,255,0,255,0
    DEFB 1,1,255,4,255,128,255,0,0,0,255,130,255,159,255,243,7,7,255,128,252,132,127,97,31,24,255,193,254,2,255,129
    DEFB 63,32,255,63,255,1,255,0,63,32,255,16,255,68,255,4,127,64,255,16,255,36,255,0,127,64,255,16,255,36,255,33
    DEFB 255,128,255,16,255,4,254,62,255,136,255,16,255,16,224,32,255,136,255,128,255,0,192,64,255,144,255,0,255,0,192,64
    DEFB 255,144,255,9,255,36,192,64,255,144,255,9,255,36,192,64,127,88,255,11,255,104,192,64,47,40,244,20,159,152,192,64
    DEFB 15,8,240,16,63,32,192,64,7,4,240,16,127,64,192,64,3,2,248,8,255,136,128,128,7,4,253,5,255,24,128,128
    DEFB 7,4,253,69,255,49,0,0,15,8,249,137,255,17,0,0,31,17,240,16,255,136,128,128,31,18,224,32,127,68,192,64
    DEFB 63,34,192,64,63,34,224,32,63,38,192,64,63,34,224,32,63,34,224,32,31,18,240,16,29,29,192,192,13,13,224,224
    DEFB 71,71,71,66,66,71,69,69,69,69,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,71,71
    DEFB 71,66,66,71,69,69,69,69,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,71,71,71,66
    DEFB 66,71,69,69,69,69,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,71,71,71,71,66,71
    DEFB 71,69,69,69,6,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,66,71,71,71,71,69,69,69
    DEFB 71,71,6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,66,71,71,71,71,69,69,69,71,71
    DEFB 6,66,66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,66,71,71,71,71,69,69,69,71,71,6,66
    DEFB 66,6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,6,66,66,71,71,71,69,69,69,69,71,6,6,66,66
    DEFB 6,6,6,66,66,6,6,6,6,6,6,6,6,6,6,6,28,20,63,63,252,252,56,40,30,18,255,192,255,3,120,72
    DEFB 31,17,255,0,255,0,248,136,15,8,255,0,255,0,240,16,7,4,255,0,255,0,236,44,7,4,255,96,255,6,254,50
    DEFB 7,4,255,176,255,13,255,33,7,4,255,96,255,6,255,40,7,4,255,6,255,96,255,2,3,2,255,0,255,0,255,80
    DEFB 3,2,255,254,255,127,255,66,3,2,255,85,255,170,255,97,1,1,255,0,255,0,191,169,31,31,255,255,255,255,255,225
    DEFB 63,32,255,0,255,0,254,50,127,64,255,0,255,0,254,50,255,132,255,0,255,0,254,50,255,132,255,96,255,6,254,50
    DEFB 255,140,255,0,255,0,255,33,255,8,255,0,255,0,255,33,255,8,255,0,255,0,255,51,255,8,255,0,255,0,255,16
    DEFB 255,8,255,1,255,128,255,16,255,8,255,0,255,0,255,16,255,140,255,0,255,0,255,49,255,134,255,0,255,0,255,97
    DEFB 127,71,255,255,255,255,254,226,127,76,255,0,255,0,254,50,55,52,255,0,255,0,236,44,7,4,255,1,255,128,224,32
    DEFB 7,4,254,2,127,64,224,32,7,4,252,28,63,56,224,32,7,4,240,16,15,8,224,32,7,4,240,16,15,8,224,32
    DEFB 7,4,240,16,15,8,224,32,15,8,240,16,15,8,240,16,31,16,240,16,15,8,248,8,31,16,240,16,15,8,248,8
    DEFB 63,32,240,16,15,8,252,4,31,31,224,224,7,7,248,248,28,20,63,63,252,252,56,40,30,18,255,192,255,3,120,72
    DEFB 31,17,255,0,255,0,248,136,15,8,255,0,255,0,240,16,7,4,255,0,255,0,224,32,7,4,255,96,255,6,224,32
    DEFB 7,4,255,176,255,13,224,32,7,4,255,96,255,6,224,32,7,4,255,6,255,96,224,32,3,2,255,0,255,0,192,64
    DEFB 3,2,255,254,255,127,192,64,3,2,255,85,255,170,192,64,1,1,255,0,255,0,128,128,31,31,255,255,255,255,192,192
    DEFB 63,32,255,0,255,0,240,48,127,64,255,0,255,0,248,8,255,132,255,0,255,0,252,4,255,132,255,96,255,6,254,34
    DEFB 255,140,255,0,255,0,255,33,255,8,255,0,255,0,254,50,255,8,255,0,255,0,254,50,255,8,255,0,255,0,254,50
    DEFB 255,8,255,1,255,128,255,33,255,8,255,0,255,0,255,41,255,140,255,0,255,0,255,33,255,134,255,0,255,0,255,66
    DEFB 127,71,255,255,255,255,255,208,127,76,255,0,255,0,255,2,55,52,255,0,255,0,255,40,7,4,255,1,255,128,255,33
    DEFB 7,4,254,2,127,64,254,50,7,4,252,28,63,56,236,44,7,4,240,16,15,8,224,32,7,4,240,16,15,8,224,32
    DEFB 7,4,240,16,15,8,224,32,15,8,240,16,15,8,240,16,31,16,240,16,15,8,248,8,31,16,240,16,15,8,248,8
    DEFB 63,32,240,16,15,8,252,4,31,31,224,224,7,7,248,248,68,68,68,68,68,68,68,68,6,6,68,68,68,6,6,68
    DEFB 66,66,6,6,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,6,6,68,68,68,6,6,68,66,66
    DEFB 6,6,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,6,6,68,68,68,6,6,68,66,66,6,6
    DEFB 68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,68,6,68,68,68,68,6,68,68,66,66,6,68,68
    DEFB 68,68,68,68,68,68,68,68,68,68,68,68,68,6,68,68,68,68,6,68,68,68,68,6,66,66,68,68,68,68,68,68
    DEFB 68,68,68,68,68,68,68,68,68,68,68,6,68,68,68,68,6,68,68,68,68,6,66,66,68,68,68,68,68,68,68,68
    DEFB 68,68,68,68,68,68,68,68,68,6,68,68,68,68,6,68,68,68,68,6,66,66,68,68,68,68,68,68,68,68,68,68
    DEFB 68,68,68,68,68,68,68,6,6,68,68,68,6,6,68,68,68,6,6,66,66,68,68,68,68,68,68,68,68,68,68,68
    DEFB 3,3,252,84,79,76,252,4,255,176,254,2,255,128,255,1,127,64,255,1,255,144,255,0,255,0,255,0,255,16,255,0
    DEFB 255,145,255,0,255,96,255,129,255,32,254,130,223,209,126,66,30,18,60,36,30,18,60,36,62,34,124,68,28,28,56,56
    DEFB 3,3,252,84,79,76,252,4,255,176,254,2,255,128,255,1,127,64,255,1,255,144,255,0,255,0,255,0,255,16,255,0
    DEFB 255,145,255,0,255,96,255,129,255,32,254,130,223,209,124,68,63,37,252,164,62,38,120,72,124,68,60,36,56,56,24,24
    DEFB 40,40,0,0,124,84,0,0,254,130,3,3,255,145,7,4,255,1,15,9,255,1,254,242,255,112,255,1,255,144,255,1
    DEFB 111,104,255,1,7,4,255,1,7,4,255,33,15,8,223,209,15,9,223,84,31,19,255,102,29,21,251,42,60,36,255,166
    DEFB 40,40,0,0,124,84,0,0,254,130,3,3,255,145,7,4,255,1,15,9,255,1,254,242,255,112,255,1,255,144,255,1
    DEFB 111,104,255,1,7,4,255,1,7,4,255,33,7,4,254,98,3,2,252,76,3,2,252,68,7,4,188,164,7,5,56,40
    DEFB 15,12,192,192,63,48,236,44,255,192,255,51,255,8,255,44,255,136,255,19,127,64,252,52,63,48,232,40,15,12,192,192
    DEFB 24,24,0,0,63,39,0,0,255,200,192,192,255,1,224,32,255,224,240,48,31,16,252,12,15,8,255,3,7,4,255,56
    DEFB 3,2,199,199,7,4,128,128,25,25,224,32,63,39,240,16,255,201,240,16,255,1,248,8,255,224,248,8,31,16,252,4
    DEFB 15,8,254,2,7,7,254,2,0,0,255,225,0,0,30,30,228,164,39,37,255,27,255,216,255,136,255,17,255,129,255,129
    DEFB 127,66,254,66,127,64,254,2,63,36,252,36,31,22,248,104,11,10,208,80,4,4,32,32,15,11,240,208,31,24,248,24
    DEFB 127,96,254,6,255,130,255,65,255,0,255,0,255,12,255,48,247,53,239,172,195,66,195,66,253,133,254,134,0,0,255,2
    DEFB 255,1,2,2,255,1,255,0,135,133,255,17,255,0,143,137,239,41,255,0,207,73,231,37,255,0,222,82,195,67,255,63
    DEFB 254,178,129,129,250,26,254,250,1,1,255,5,252,68,1,1,255,5,248,72,57,57,255,0,248,72,124,68,255,128,240,144
    DEFB 255,131,255,255,254,222,255,130,255,1,255,1,255,2,255,1,254,206,255,18,255,2,248,8,255,18,255,4,248,8,255,18
    DEFB 255,6,248,8,255,19,255,3,240,16,254,18,253,133,224,224,255,19,255,254,192,64,255,18,255,0,192,64,255,18,255,16
    DEFB 224,32,255,18,255,16,192,64,255,35,255,24,192,64,255,34,255,24,192,64,255,38,247,20,192,64,253,37,231,228,192,64
    DEFB 255,102,243,19,192,192,187,170,247,20,224,32,23,20,247,20,240,16,7,4,255,12,248,8,120,120,120,120,0,0,253,133
    DEFB 254,134,0,0,255,2,255,1,2,2,255,1,255,0,135,133,255,17,255,0,143,137,239,41,255,0,207,73,231,37,255,0
    DEFB 222,82,195,67,255,63,254,178,129,129,250,26,254,250,1,1,255,5,252,68,1,1,255,5,248,72,57,57,255,0,248,72
    DEFB 124,68,255,128,240,144,255,131,255,255,254,222,255,130,255,1,255,1,255,2,255,1,254,206,255,18,255,2,248,8,255,18
    DEFB 255,4,248,8,255,18,255,6,248,8,255,19,255,3,240,16,254,18,253,133,224,224,255,19,255,254,192,64,255,18,255,0
    DEFB 192,64,255,18,255,24,224,32,255,32,231,36,224,32,255,32,227,34,240,16,255,36,195,66,240,16,255,36,193,65,240,16
    DEFB 255,103,192,192,240,240,191,172,225,33,248,8,23,20,224,32,254,134,7,4,240,16,255,129,253,133,254,134,0,0,255,2
    DEFB 255,1,2,2,255,1,255,0,135,133,255,17,255,0,143,137,239,41,255,0,207,73,231,37,255,0,222,82,195,67,255,63
    DEFB 254,178,129,129,250,26,254,250,1,1,255,5,252,68,1,1,255,5,248,72,57,57,255,0,248,72,124,68,255,128,240,144
    DEFB 255,131,255,255,254,222,255,130,255,1,255,1,255,2,255,1,254,206,255,18,255,2,248,8,255,18,255,4,248,8,255,18
    DEFB 255,6,248,8,255,19,255,3,240,16,254,18,253,133,224,224,255,19,255,254,192,64,255,18,255,0,192,64,255,19,255,0
    DEFB 192,64,255,19,255,8,192,64,255,19,255,8,128,128,255,51,255,9,0,0,254,34,255,136,128,128,252,100,255,140,192,64
    DEFB 252,196,123,122,192,64,120,72,253,133,128,128,112,80,254,134,0,0,32,32,255,129,0,0,120,120,120,120,0,0,253,133
    DEFB 254,134,0,0,255,2,255,1,2,2,255,1,255,0,135,133,255,17,255,0,143,137,239,41,255,0,207,73,231,37,255,0
    DEFB 222,82,195,67,255,63,254,178,129,129,250,26,254,250,1,1,255,5,252,68,1,1,255,5,248,72,57,57,255,0,248,72
    DEFB 124,68,255,128,240,144,255,131,255,255,254,222,255,130,255,1,255,1,255,2,255,1,254,206,255,18,255,2,248,8,255,18
    DEFB 255,4,248,8,255,18,255,6,248,8,255,19,255,3,240,16,254,18,253,133,224,224,255,19,255,254,192,64,255,18,255,0
    DEFB 192,64,255,18,255,24,224,32,255,32,231,36,224,32,255,32,227,34,240,16,255,36,227,34,240,16,255,39,193,193,240,16
    DEFB 255,102,224,32,240,240,191,172,225,33,248,8,19,18,240,16,254,134,1,1,240,16,255,129,253,133,254,134,0,0,255,2
    DEFB 255,1,2,2,255,1,255,0,135,133,255,17,255,0,143,137,239,41,255,0,207,73,231,37,255,0,222,82,195,67,255,63
    DEFB 254,178,129,129,250,26,254,250,1,1,255,5,252,68,1,1,255,5,248,72,57,57,255,0,248,72,124,68,255,128,240,144
    DEFB 255,131,255,255,254,222,255,130,255,1,255,1,255,2,255,1,254,206,255,18,255,2,248,8,255,18,255,4,248,8,255,18
    DEFB 255,6,248,8,255,19,255,3,240,16,254,18,253,133,224,224,255,19,255,254,192,64,255,18,255,0,192,64,255,19,255,0
    DEFB 192,64,255,19,255,32,224,32,255,19,255,16,224,32,255,51,255,24,224,32,255,35,247,22,224,32,253,101,243,18,192,64
    DEFB 252,196,243,242,224,32,121,73,249,9,192,192,113,81,252,12,0,0,33,33,254,2,0,0,1,1,255,129,128,128,3,2
    DEFB 255,0,192,64,7,4,255,0,224,32,15,8,255,60,240,16,15,8,195,195,240,16,31,17,231,231,248,136,31,17,255,24
    DEFB 248,136,31,17,255,153,248,136,31,17,102,102,248,136,31,16,129,129,248,8,15,8,231,102,240,16,15,12,255,24,240,48
    DEFB 31,16,255,0,248,8,63,36,255,0,252,36,127,68,255,0,254,34,255,132,255,0,255,33,255,132,255,0,255,33,255,132
    DEFB 255,0,255,33,255,6,255,0,255,96,255,18,255,0,255,72,255,82,255,0,255,74,255,90,255,0,255,90,167,166,255,0
    DEFB 229,101,15,9,255,2,224,32,31,17,255,2,224,32,31,18,255,2,240,16,63,34,255,3,240,16,63,34,255,17,248,8
    DEFB 61,37,255,25,248,136,61,37,239,41,124,68,57,41,238,42,60,36,16,16,228,164,28,20,1,1,255,129,128,128,3,2
    DEFB 255,0,192,64,7,4,255,0,224,32,15,8,255,60,240,16,15,8,195,195,240,16,31,17,231,231,248,136,31,17,255,24
    DEFB 248,136,31,17,255,153,248,136,31,17,102,102,248,136,31,16,129,129,248,8,15,8,231,102,240,16,15,12,255,24,240,48
    DEFB 31,16,255,0,248,8,63,36,255,0,252,36,127,68,255,0,254,34,255,132,255,0,255,33,255,132,255,0,255,33,255,132
    DEFB 255,0,255,33,255,6,255,0,255,96,255,18,255,0,255,72,255,82,255,0,255,74,255,90,255,0,255,90,167,166,255,0
    DEFB 229,101,7,4,255,64,240,144,7,4,255,64,248,136,15,8,255,64,248,72,15,8,255,192,252,68,31,16,255,136,252,68
    DEFB 31,17,255,152,188,164,62,34,247,148,188,164,60,36,119,84,156,148,56,40,39,37,8,8,253,133,254,134,0,0,0,0
    DEFB 255,2,255,1,0,0,0,0,255,1,255,0,128,128,0,0,255,17,255,0,128,128,0,0,239,41,255,0,192,64,0,0
    DEFB 231,37,255,0,192,64,0,0,195,67,255,63,128,128,0,0,129,129,250,26,128,128,0,0,1,1,255,5,192,64,0,0
    DEFB 1,1,255,5,192,64,0,0,57,57,255,0,192,64,0,0,124,68,255,128,130,130,0,0,255,131,255,255,7,5,0,0
    DEFB 255,130,255,1,223,217,254,254,255,2,255,0,255,34,255,1,255,18,255,0,255,0,255,0,255,18,255,0,255,34,255,1
    DEFB 255,18,255,3,223,217,254,254,255,19,254,2,7,5,0,0,254,18,252,132,2,2,0,0,255,19,255,255,128,128,0,0
    DEFB 255,18,255,0,192,64,0,0,255,18,255,16,224,32,0,0,255,18,255,16,192,64,0,0,255,34,255,24,224,32,0,0
    DEFB 255,36,231,36,224,32,0,0,255,36,227,34,240,16,0,0,255,100,193,65,240,16,0,0,191,175,128,128,240,240,0,0
    DEFB 31,16,129,129,248,8,0,0,63,33,1,1,254,6,0,0,63,32,129,129,255,1,0,0,0,0,0,0,0,0,0,0
    DEFB 0,33,115,33,51,63,54,63,0,8,152,8,152,248,208,240,102,255,255,255,126,60,24,0,102,153,129,129,66,36,24,0
    DEFB 16,56,124,0,124,84,16,0,24,60,24,152,220,220,237,255,255,0,217,217,0,255,127,0,3,7,3,71,239,239,239,255
    DEFB 255,0,219,219,0,255,255,0,0,128,0,136,220,220,222,255,255,0,118,118,0,255,255,0,96,240,96,97,231,231,207,255
    DEFB 255,0,207,207,0,255,254,0,1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7
    DEFB 112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,0,0,4,4,6,7,15,15
    DEFB 128,192,192,224,240,240,184,24,14,14,6,7,0,31,15,7,88,216,240,224,0,248,240,224,0,0,0,1,6,31,15,7
    DEFB 0,0,0,128,176,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,60,102,110,126,118,102,60,0
    DEFB 24,56,24,24,24,24,60,0,60,102,6,28,48,98,126,0,60,102,6,28,6,102,60,0,12,28,60,108,126,12,30,0
    DEFB 126,96,124,6,6,102,60,0,28,48,96,124,102,102,60,0,126,70,12,24,24,48,48,0,60,102,102,60,102,102,60,0
    DEFB 60,102,102,62,6,12,56,0,60,100,96,60,6,70,60,0,214,214,214,214,214,254,108,0,120,48,48,48,48,48,120,0
    DEFB 126,98,96,120,96,96,240,0,254,154,24,24,24,24,60,0,60,102,192,252,192,102,60,0,204,102,118,126,110,102,227,0
    DEFB 60,102,195,195,195,102,60,0,224,96,108,118,102,102,246,0,62,98,192,206,198,102,60,0,60,102,14,126,204,206,118,0
    DEFB 248,108,102,108,120,108,230,0,108,254,214,214,214,214,198,0,198,102,60,24,24,48,96,0,204,102,102,102,102,102,59,0
    DEFB 240,96,96,96,96,98,254,0,248,108,108,124,102,102,252,0,112,24,60,102,198,102,60,0,60,102,192,192,192,102,60,0
    DEFB 248,108,102,108,120,96,240,0,60,102,110,126,118,102,60,0,230,108,120,112,120,108,231,0,198,102,102,108,60,56,16,0
    DEFB 198,108,56,56,108,198,198,0,60,102,195,195,219,110,59,0,0,15,31,63,127,111,127,0,0,240,248,248,248,240,192,0
    DEFB 4,12,12,0,127,127,127,0,0,0,0,0,248,250,250,28,63,127,111,111,111,127,64,63,252,252,124,124,252,248,4,252
    DEFB 3,7,3,15,24,24,15,0,0,128,0,192,96,96,192,0,31,63,119,111,127,127,63,31,128,192,224,246,251,246,192,0
    DEFB 48,46,41,42,42,43,44,63,0,0,192,96,192,0,0,0,120,252,251,247,247,251,252,120,0,0,0,255,255,0,0,0
    DEFB 31,122,226,131,1,0,0,0,192,240,24,8,128,192,112,48,3,5,7,59,93,125,58,0,128,192,192,184,116,248,184,0
    DEFB 3,6,12,152,112,48,80,128,60,126,219,219,219,219,153,0,16,84,56,254,56,84,16,0,60,102,90,102,126,90,153,0
    DEFB 60,102,219,223,219,102,60,0,16,16,124,56,108,68,0,0,126,219,153,231,126,90,126,0,255,0,255,0,0,0,0,0
    DEFB 255,255,0,126,126,60,0,0,16,32,16,136,84,128,5,130,1,0,1,0,0,168,0,0,0,128,0,136,84,0,80,32
    DEFB 64,128,64,32,5,160,65,32,85,0,81,136,0,170,85,0,85,0,81,138,0,170,85,0,85,0,84,34,0,170,85,0
    DEFB 85,0,69,138,0,170,84,0,24,60,126,255,24,24,24,0,24,24,24,255,126,60,24,0,16,48,127,255,127,48,16,0
    DEFB 8,12,254,255,254,12,8,0,16,16,84,56,254,56,84,16,24,24,0,251,24,24,24,0,48,48,48,48,48,0,48,0
    DEFB 0,0,0,0,0,48,48,0,60,102,6,28,24,0,24,0,0,0,0,0,48,48,96,0,0,48,48,0,48,48,0,0
    DEFB 48,48,96,0,0,0,0,0,0,70,70,66,66,7,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70
    DEFB 7,7,7,7,5,5,5,5,5,5,5,5,5,5,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,6,6,6,6,6,6,71,71,6,6,67,67,69,69,66,66,70,70,69,69,71,71,70,70,71,70,69,67,70,70,67
    DEFB 7,7,65,65,65,65,65,65,65,65,71,71,71,71,71,6,6,6,6,6,6,6,3,18,10,11,3,0,0,1,40,2
    DEFB 15,13,5,8,1,0,0,0,0,1,0,0,0,0,0,0,0,0,2,2,0,2,3,3,3,1,2,1,3,3,3,3
    DEFB 3,3,3,3,3,3,1,2,3,3,3,3,3,3,255,9,255,2,3,1,0,1,40,28,15,0,0,0,0,0,0,6
    DEFB 1,0,0,0,0,0,0,0,0,3,4,1,3,1,1,1,1,1,1,1,3,3,3,3,3,3,3,3,3,3,1,1
    DEFB 3,3,3,3,3,3,255,255,1,3,3,2,0,1,40,0,0,5,4,15,2,0,47,0,1,1,0,0,0,0,0,0
    DEFB 0,3,2,3,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,255,0
    DEFB 2,4,3,4,0,1,40,27,15,13,23,8,0,0,0,0,2,1,0,0,0,0,0,0,0,4,2,1,2,1,1,1
    DEFB 1,1,1,1,3,3,3,3,3,3,3,3,3,3,1,1,3,3,3,3,3,3,43,11,3,5,3,5,0,1,48,7
    DEFB 16,0,0,0,0,0,0,0,3,0,0,0,0,0,0,0,0,2,2,2,2,2,1,1,1,2,2,2,4,0,0,0
    DEFB 0,0,0,0,0,0,2,2,0,0,0,0,0,0,255,12,4,6,3,6,0,1,40,3,15,13,15,8,4,0,0,0
    DEFB 3,0,0,0,0,0,0,0,0,2,2,2,2,3,1,1,1,1,1,2,2,2,2,2,2,2,2,2,2,2,2,2
    DEFB 2,2,2,2,2,2,255,255,5,7,3,7,0,1,40,0,0,0,0,0,0,0,0,0,3,0,1,72,48,128,0,0
    DEFB 0,2,2,2,2,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,3,2,2,2,2,2,2,255,14
    DEFB 6,8,3,8,0,1,40,28,15,0,0,0,0,0,0,0,3,0,0,0,0,0,0,0,0,2,1,1,2,3,1,1
    DEFB 1,1,1,1,2,2,2,2,2,2,2,2,2,2,1,1,2,2,2,2,2,2,255,15,7,255,3,9,0,1,40,3
    DEFB 15,11,27,8,45,0,0,0,3,0,2,168,56,0,0,0,0,1,1,1,1,4,1,1,1,1,1,1,2,2,2,2
    DEFB 2,2,2,2,2,2,1,1,2,2,2,2,2,2,1,16,15,10,1,0,0,0,8,2,15,0,0,0,0,0,0,0
    DEFB 3,0,0,0,0,0,0,0,0,3,0,3,3,2,2,2,2,2,2,1,3,3,3,3,3,3,3,3,3,3,3,1
    DEFB 3,3,3,3,3,3,255,255,9,0,3,10,0,1,40,2,15,13,20,8,2,0,0,0,3,1,0,0,0,0,1,160
    DEFB 120,3,2,4,3,2,2,2,2,2,2,3,3,3,3,3,3,3,3,3,3,3,3,2,3,3,3,3,3,3,4,255
    DEFB 0,12,3,11,0,1,40,27,15,13,20,8,3,0,0,0,4,1,0,0,0,0,0,0,0,0,0,2,0,2,3,3
    DEFB 3,2,2,2,0,0,0,0,0,0,0,0,0,0,2,2,0,0,0,0,0,0,5,20,11,255,3,12,0,1,40,3
    DEFB 15,0,0,0,0,0,0,0,5,1,0,0,0,0,0,0,0,0,0,2,0,0,1,1,1,1,1,2,0,0,0,0
    DEFB 0,0,0,0,0,0,2,2,0,0,0,0,0,0,255,21,255,14,3,13,0,1,40,2,15,13,17,8,5,0,0,0
    DEFB 6,2,0,0,0,0,0,0,0,1,3,3,1,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3
    DEFB 1,1,1,1,1,1,7,255,13,15,3,14,0,1,40,0,0,0,0,0,0,0,0,0,8,0,0,0,0,0,0,0
    DEFB 0,3,3,3,3,0,2,2,2,3,3,3,0,0,0,0,0,0,0,0,0,0,3,3,0,0,0,0,0,0,8,23
    DEFB 14,9,1,1,0,0,8,27,15,13,13,8,6,0,0,0,8,0,0,0,0,0,0,0,0,3,3,3,3,0,2,2
    DEFB 2,1,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,9,255,255,17,1,2,0,0,8,2
    DEFB 15,13,17,8,7,0,0,0,8,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3,0,3,0,0,0,0
    DEFB 0,0,0,0,0,0,3,4,0,0,0,0,0,0,255,25,16,18,1,3,0,0,40,27,15,13,19,8,8,0,0,0
    DEFB 9,1,0,0,0,0,0,0,0,3,2,2,3,2,2,2,2,1,2,1,3,3,3,3,3,3,3,3,3,3,3,2
    DEFB 3,3,3,3,3,3,0,255,17,19,1,4,0,0,8,2,15,13,23,8,9,0,0,0,10,1,0,0,0,0,0,0
    DEFB 0,0,2,0,0,2,0,0,0,2,2,2,0,0,0,0,0,0,0,0,0,0,3,2,0,0,0,0,0,0,255,27
    DEFB 18,255,1,5,0,0,40,28,15,0,0,0,0,0,0,0,11,0,0,0,0,0,0,0,0,2,2,2,2,2,2,2
    DEFB 2,2,2,2,2,2,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,12,255,255,21,1,6,0,0,8,2
    DEFB 15,13,15,8,10,0,0,0,11,0,0,0,0,0,0,0,0,0,0,0,0,3,3,3,3,3,3,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,13,29,20,22,1,7,0,0,8,3,15,0,0,0,0,0,48,0
    DEFB 11,1,0,0,0,0,0,0,0,2,0,2,2,0,4,1,1,3,3,3,2,2,2,2,2,2,2,2,2,2,2,0
    DEFB 2,2,2,2,2,2,255,255,21,23,1,9,0,0,40,0,0,0,0,0,0,0,0,0,12,0,0,0,0,0,0,0
    DEFB 0,2,3,3,2,3,2,2,2,3,3,3,2,2,2,2,2,2,2,2,2,2,2,3,2,2,2,2,2,2,15,31
    DEFB 22,255,1,10,0,0,8,28,15,0,0,0,0,0,0,0,12,3,0,0,0,0,0,0,0,0,0,0,0,0,2,2
    DEFB 2,1,4,1,2,2,2,2,2,2,2,2,2,2,0,0,2,2,2,2,2,2,255,255,31,25,1,11,0,0,40,3
    DEFB 15,13,6,8,12,0,0,0,15,1,0,0,0,0,0,0,0,3,2,2,3,2,2,2,2,2,2,3,3,3,3,3
    DEFB 3,3,3,3,3,3,3,3,3,3,3,3,3,3,17,255,24,255,1,12,0,0,8,28,15,1,15,15,37,25,0,0
    DEFB 16,1,0,0,0,0,0,0,0,0,0,0,0,2,2,2,2,2,2,4,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,255,255,255,27,1,13,0,0,40,2,15,10,14,15,7,0,30,0,17,1,0,0,0,0,0,0
    DEFB 0,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,19,255
    DEFB 26,28,1,15,0,0,8,0,0,13,5,15,11,0,0,0,18,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0,0,0,255,255,27,255,1,16,0,0,40,28
    DEFB 15,0,0,0,0,0,0,0,19,1,0,0,0,0,0,0,0,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
    DEFB 2,2,2,2,2,2,4,2,2,2,2,2,2,2,21,255,255,30,1,17,0,0,8,2,15,0,0,0,0,0,0,5
    DEFB 20,1,0,0,0,0,0,0,0,0,0,0,0,0,0,4,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,255,255,29,255,1,18,0,0,40,2,15,2,15,15,38,31,0,5,21,0,0,0,0,0,0,0
    DEFB 0,2,2,2,2,2,2,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,23,255
    DEFB 255,24,1,19,0,0,8,2,15,13,20,15,13,0,0,0,21,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,4,0,3,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0,0,0,255,40,39,33,1,0,6,2,40,2
    DEFB 15,13,25,8,14,0,0,0,22,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,1,2
    DEFB 1,4,2,2,1,3,2,2,1,1,1,2,2,2,255,255,32,34,1,1,6,2,40,27,15,6,13,15,3,19,0,22
    DEFB 23,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,4,2,2
    DEFB 2,2,2,2,2,2,255,42,33,255,1,2,6,2,40,28,15,7,13,15,4,20,0,38,23,0,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,1,1,1,1,2,1,1,1,2,1,1,1,1,1,1,1,1,255,43
    DEFB 255,255,1,3,6,2,40,2,15,0,0,0,0,0,0,0,23,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,4,255,44,255,37,1,4,6,2,40,2
    DEFB 15,13,25,15,15,0,0,0,23,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,1,1,1
    DEFB 1,3,1,3,1,3,1,1,1,1,1,1,1,1,255,255,36,38,1,5,6,2,40,27,15,0,0,0,0,0,0,0
    DEFB 24,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,3,3,2,3,2,4,3,3,2,2
    DEFB 2,3,3,3,2,2,255,46,37,39,1,6,6,2,40,3,15,0,0,0,0,0,0,0,25,0,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,2,3,1,2,3,1,2,1,3,2,2,2,1,1,1,2,2,255,255
    DEFB 38,32,1,7,6,2,40,28,15,0,0,0,0,0,0,0,25,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,2,3,2,3,3,2,2,2,3,2,2,2,2,2,2,2,2,32,48,255,41,1,8,6,2,40,0
    DEFB 0,13,13,15,16,0,0,0,25,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,0,3,0
    DEFB 1,0,0,0,1,0,3,3,1,1,1,0,3,3,255,255,40,42,1,9,6,2,40,0,0,0,0,0,0,0,0,0
    DEFB 25,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,3,4,2,2,2,2,2,2,2,3,3
    DEFB 2,2,2,2,3,3,34,255,41,43,1,10,6,2,40,27,15,0,0,0,0,0,0,0,26,0,3,48,120,176,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,3,2,3,2,2,3,3,2,2,3,3,3,2,2,3,3,3,35,4
    DEFB 42,44,1,11,6,2,40,3,15,0,0,0,0,0,50,0,26,1,4,208,48,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,3,2,3,3,2,3,3,3,2,1,1,3,3,3,3,4,0,36,52,43,45,1,13,6,2,40,2
    DEFB 15,0,0,0,0,0,0,0,27,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,4,2,3
    DEFB 1,3,3,0,3,3,2,2,1,3,3,3,2,2,255,255,44,46,1,14,6,2,40,0,0,13,25,8,17,0,0,0
    DEFB 28,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,2,3,2,3,4,2,3,3,2,2
    DEFB 2,3,3,3,2,2,38,54,45,47,1,15,6,2,40,28,15,13,10,15,18,0,0,0,29,2,0,0,0,0,2,192
    DEFB 120,4,4,4,4,4,4,4,4,4,4,4,4,2,1,3,2,0,2,0,1,0,2,2,2,1,1,4,2,2,255,255
    DEFB 46,255,1,16,6,2,40,3,15,0,0,0,0,0,0,0,31,2,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,2,2,4,2,2,2,2,2,2,2,2,2,2,2,2,2,2,40,255,55,49,4,0,0,3,40,28
    DEFB 15,0,0,0,0,0,0,0,33,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,0,2
    DEFB 3,0,2,0,2,0,2,2,3,2,2,2,2,2,255,57,48,50,4,1,0,3,40,3,15,9,15,15,6,0,0,0
    DEFB 34,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,3,2,2,3,2,2,2,2,2,3,3
    DEFB 3,2,2,2,3,3,255,255,49,51,4,2,0,3,40,0,0,13,13,8,20,0,0,0,34,1,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,3,2,2,4,2,3,3,2,2,3,3,3,2,2,2,3,3,255,59
    DEFB 50,52,4,3,0,3,40,0,0,0,0,0,0,0,0,0,35,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,3,2,3,2,2,3,3,2,2,3,3,1,2,2,3,3,3,44,60,51,255,4,4,0,3,40,28
    DEFB 15,13,19,15,21,0,0,0,35,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,0,0,0
    DEFB 2,2,0,0,2,2,0,0,2,2,2,0,0,0,255,255,255,54,4,5,0,3,40,2,15,0,0,0,0,0,0,0
    DEFB 36,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,3,3,3
    DEFB 3,3,3,3,3,3,46,255,53,55,4,6,0,3,40,27,15,13,25,8,19,0,0,0,36,0,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,0,3,0,3,3,0,0,3,3,0,0,0,3,3,0,0,0,255,63
    DEFB 54,48,4,7,0,3,40,2,15,3,15,15,39,28,0,0,36,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,2,3,2,3,3,2,2,4,3,2,2,3,1,1,2,2,2,255,255,63,255,4,8,0,3,40,2
    DEFB 15,4,15,11,40,0,15,0,37,2,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,2,2
    DEFB 2,2,2,2,2,2,2,2,2,2,4,2,2,2,49,255,255,255,4,10,0,3,40,2,15,0,0,0,0,0,0,0
    DEFB 39,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,255,255,255,59,4,11,0,3,40,2,15,8,9,15,5,0,29,0,39,0,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,51,255
    DEFB 58,60,4,13,0,3,40,0,0,12,2,15,46,0,0,0,39,0,2,52,120,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,4,0,0,0,0,0,52,255,59,61,4,14,0,3,40,28
    DEFB 15,0,0,0,0,0,0,0,39,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,0,0,0
    DEFB 0,0,0,0,0,0,0,0,2,0,0,0,0,0,255,255,60,62,4,15,0,3,40,2,15,13,15,15,22,0,0,0
    DEFB 39,0,0,0,0,0,0,0,0,4,4,4,4,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2
    DEFB 2,2,2,2,2,2,255,255,61,255,4,16,0,3,40,27,15,0,0,0,0,0,0,54,39,1,0,0,0,0,0,0
    DEFB 0,4,4,4,4,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,55,255
    DEFB 255,56,4,17,0,3,40,2,15,13,25,8,23,0,49,0,40,1,0,0,0,0,0,0,0,4,4,4,4,4,4,4
    DEFB 4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,0,4,3,0,0,0,144,80,32,32,0,0,2,7,64,112
    DEFB 16,32,5,2,2,43,48,80,32,32,0,4,3,7,160,120,16,16,0,7,4,7,112,80,32,32,3,11,2,255,96,80
    DEFB 32,32,1,13,2,8,112,80,32,32,2,15,2,9,48,80,32,32,1,17,1,8,48,80,32,32,0,18,3,7,176,128
    DEFB 32,32,1,21,1,8,112,80,32,32,1,22,1,8,80,144,32,16,5,23,2,44,176,80,32,32,3,25,3,255,48,80
    DEFB 32,32,3,28,3,255,112,80,32,32,3,31,3,255,80,80,32,32,2,34,2,9,112,80,32,32,1,36,2,8,224,112
    DEFB 16,32,3,38,1,255,112,128,32,32,1,39,1,8,112,80,32,32,2,40,4,9,112,80,32,32,1,44,2,8,112,80
    DEFB 32,32,1,46,1,8,112,80,32,32,3,47,4,255,48,80,32,32,2,51,2,9,112,80,32,32,3,53,3,255,112,80
    DEFB 32,32,0,56,4,7,208,48,32,16,5,60,2,46,144,80,32,32,0,62,3,7,112,80,32,32,3,65,3,255,192,120
    DEFB 16,16,0,68,2,7,128,80,32,32,3,70,2,255,80,80,32,32,0,72,3,7,144,80,32,32,1,75,2,8,48,80
    DEFB 32,32,1,77,1,8,144,80,32,32,0,78,2,7,112,80,32,32,1,80,1,8,112,80,32,32,1,81,2,8,112,80
    DEFB 32,32,4,83,2,255,48,80,32,32,1,85,1,8,96,80,32,32,1,86,1,8,240,48,16,32,5,87,2,45,22,0
    DEFB 0,0,0,0,1,0,0,0,0,0,0,0,2,0,52,0,0,47,0,10,3,25,0,0,0,0,0,0,4,0,2,0
    DEFB 8,8,14,64,5,49,14,0,0,0,0,0,6,0,0,0,0,41,0,0,7,0,47,0,0,0,0,0,8,0,51,0
    DEFB 0,52,0,9,9,49,54,0,0,51,52,8,10,55,0,0,0,0,0,0,11,0,0,0,36,36,0,64,12,16,0,0
    DEFB 0,0,0,0,0,16,0,0,34,34,0,1,13,52,0,0,0,0,0,0,14,0,1,0,0,0,0,132,15,54,0,0
    DEFB 0,0,0,0,16,32,0,0,0,0,0,0,17,0,4,0,10,10,16,64,18,49,16,0,0,0,0,0,19,0,0,0
    DEFB 0,0,0,0,20,0,0,0,0,0,0,0,21,0,0,0,0,0,0,0,22,0,45,0,0,48,0,0,23,56,0,0
    DEFB 0,0,0,0,24,0,25,0,0,0,0,0,0,21,0,0,23,23,0,0,0,21,0,0,0,23,0,6,0,24,25,0
    DEFB 0,0,0,0,0,22,23,0,24,24,0,0,0,22,0,0,0,23,0,6,0,24,25,0,0,0,0,0,0,23,24,0
    DEFB 0,25,0,64,25,31,0,0,0,23,0,6,0,24,1,0,0,0,0,129,26,26,0,0,0,0,0,0,16,32,25,0
    DEFB 0,0,0,0,27,0,0,0,0,0,0,0,28,0,0,0,30,30,0,0,0,15,0,0,0,0,0,0,29,0,3,0
    DEFB 9,9,15,65,30,26,15,1,0,0,0,129,31,26,15,0,0,0,0,0,32,26,0,0,0,0,0,0,33,26,31,0
    DEFB 0,0,0,0,34,0,0,0,0,0,0,0,35,0,0,0,0,42,0,0,36,0,28,0,0,0,0,0,0,18,0,0
    DEFB 26,26,0,0,0,18,26,0,27,0,0,0,0,18,0,0,0,26,0,6,37,24,1,0,0,0,0,133,38,31,0,0
    DEFB 0,0,0,0,16,32,28,0,0,0,0,0,0,20,27,0,0,28,0,64,39,20,0,0,0,26,0,6,40,24,6,0
    DEFB 12,12,0,66,41,49,12,54,0,0,0,11,42,52,12,0,0,0,0,0,43,0,0,0,0,0,0,0,44,0,53,0
    DEFB 0,50,0,10,45,47,0,0,0,0,0,0,46,0,7,0,13,13,0,67,47,49,13,0,0,0,0,0,48,0,0,0
    DEFB 0,0,0,0,49,0,28,0,0,0,0,0,0,19,26,0,0,27,0,0,0,19,0,0,0,0,0,0,40,24,50,0
    DEFB 0,0,0,0,50,0,0,0,0,53,0,9,51,49,29,0,0,0,0,0,0,16,0,0,0,29,0,0,52,25,5,0
    DEFB 11,11,17,64,53,49,17,0,0,0,0,0,54,0,0,0,0,0,0,0,55,0,0,0,35,35,0,1,56,52,0,0
    DEFB 0,0,0,0,57,0,0,0,0,0,0,7,58,52,28,0,0,0,0,0,59,0,0,0,0,43,0,0,60,0,0,0
    DEFB 0,0,0,0,61,0,28,0,0,0,0,0,62,0,0,0,0,0,0,0,63,0,15,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,53,0,0,0,0,0,0,64,0,0,0,0,0,0,0,65,0,46,0,0,49,0,0,66,45,0,0
    DEFB 0,0,0,0,67,0,89,0,42,46,43,0,56,52,49,42,48,40,44,0,39,48,53,53,0,89,89,89,0,42,46,43
    DEFB 0,39,43,38,42,0,42,45,39,43,49,0,89,89,89,89,89,0,42,46,43,0,53,45,44,47,0,39,48,53,53,0
    DEFB 89,89,89,89,89,89,0,42,46,43,0,38,50,40,42,46,51,0,89,89,89,89,89,89,89,0,42,46,43,0,54,48
    DEFB 49,54,40,56,48,44,0,89,89,89,89,89,89,89,0,42,46,43,0,59,43,44,44,43,53,38,0,89,89,89,89,89
    DEFB 89,0,42,46,43,0,43,48,38,42,0,39,48,53,53,0,89,89,89,89,0,42,46,43,0,43,48,38,42,0,42,45
    DEFB 39,43,49,0,89,89,89,89,89,89,0,42,46,43,0,57,45,38,42,43,49,44,0,89,89,89,89,89,0,42,46,43
    DEFB 0,45,53,55,0,45,49,56,46,48,49,55,0,89,89,89,0,42,46,43,0,50,48,38,45,44,38,0,51,48,49,55
    DEFB 0,89,89,89,89,0,42,46,43,0,42,40,53,42,0,51,48,49,55,0,89,89,89,89,89,0,42,46,43,0,39,43
    DEFB 53,53,0,51,48,49,55,0,89,89,89,89,89,0,47,48,53,53,45,39,38,0,47,49,43,43,44,0,89,89,89,89
    DEFB 89,89,0,42,46,43,0,54,49,43,48,56,46,0,89,89,89,89,89,0,42,46,43,0,54,49,48,50,54,53,43,0
    DEFB 55,40,42,56,46,0,89,89,0,42,46,43,0,46,45,53,53,45,39,0,45,48,59,0,89,89,89,0,42,46,43,0
    DEFB 45,52,42,43,49,0,54,48,40,53,43,51,0,89,89,89,89,0,42,46,43,0,56,49,45,38,38,39,48,51,38,0
    DEFB 89,89,89,89,0,42,46,43,0,47,49,43,43,44,0,53,48,44,43,0,89,89,89,0,42,46,43,0,54,45,48,49
    DEFB 38,0,39,48,53,53,45,39,0,89,89,89,89,0,42,46,43,0,39,45,53,41,0,49,52,44,0,89,89,89,89,89
    DEFB 89,89,89,0,42,46,43,0,50,43,49,43,0,89,89,89,89,89,89,89,0,38,42,48,44,55,40,44,47,0,38,42
    DEFB 45,44,43,38,0,89,89,89,89,0,42,46,43,0,55,43,43,57,0,39,45,45,55,0,89,89,89,89,89,89,0,42
    DEFB 46,43,0,54,48,49,49,45,39,0,89,89,89,89,89,89,0,42,46,43,0,42,46,45,49,44,0,47,48,42,43,0
    DEFB 89,89,89,89,89,0,42,46,43,0,45,53,55,0,49,45,48,55,0,89,89,89,89,0,42,46,43,0,49,52,40,44
    DEFB 43,55,0,56,46,48,57,43,53,0,89,89,89,0,42,46,43,0,47,49,48,60,43,51,48,49,55,0,89,89,89,89
    DEFB 0,42,46,43,0,45,57,43,44,0,47,49,48,60,43,38,0,89,89,89,0,42,46,43,0,39,40,42,56,46,0,38
    DEFB 42,45,44,43,0,89,89,89,89,89,0,42,46,43,0,56,46,48,57,43,53,0,89,89,89,89,89,89,89,89,0,42
    DEFB 46,43,0,53,40,54,49,48,49,51,0,89,89,89,89,89,89,89,89,0,42,46,43,0,38,45,53,48,49,0,89,89
    DEFB 89,89,89,89,89,0,42,46,43,0,46,40,47,46,0,38,43,48,42,0,89,89,89,89,89,89,0,42,46,43,0,48
    DEFB 49,50,45,52,49,51,0,89,89,89,89,89,89,89,0,42,46,43,0,47,48,53,53,43,49,51,0,89,89,89,89,89
    DEFB 89,89,0,42,46,43,0,44,52,49,38,43,49,51,0,89,89,89,89,89,0,42,46,43,0,54,43,55,56,46,48,50
    DEFB 54,43,49,0,89,89,89,89,89,89,0,42,46,43,0,54,52,42,42,43,49,51,0,89,89,89,89,89,89,0,42,46
    DEFB 43,0,59,40,42,56,46,43,44,38,0,89,89,89,89,0,42,46,43,0,55,48,49,59,0,57,48,38,38,48,47,43
    DEFB 0,89,89,89,0,42,46,43,0,47,49,43,48,42,0,46,48,53,53,0,89,89,89,0,42,46,43,0,41,43,48,38
    DEFB 42,40,44,47,0,46,48,53,53,0,89,89,0,42,46,43,0,42,49,45,57,46,51,0,46,48,53,53,0,89,89,89
    DEFB 0,42,46,43,0,47,52,48,49,55,0,49,45,45,50,0,89,89,89,89,89,0,42,46,43,0,56,53,45,40,38,42
    DEFB 43,49,0,89,89,89,89,89,0,42,46,43,0,39,40,44,43,0,56,43,53,53,48,49,0,89,89,89,0,42,46,43
    DEFB 0,56,45,53,55,0,53,48,49,55,43,49,0,89,89,89,89,89,0,42,46,43,0,55,52,44,47,43,45,44,0,89
    DEFB 89,89,89,89,0,42,46,43,0,52,44,55,43,49,56,49,45,41,42,0,89,89,89,89,89,89,89,0,42,46,43,0
    DEFB 56,49,51,57,42,0,89,89,89,89,89,89,89,89,0,42,46,43,0,45,38,38,52,48,49,51,0,89,89,89,89,89
    DEFB 0,42,46,43,0,45,53,55,0,56,40,38,42,43,49,44,0,89,89,89,89,0,42,46,43,0,42,49,43,48,38,52
    DEFB 49,51,0,89,89,89,89,0,42,46,43,0,59,40,44,47,38,0,54,48,49,49,45,39,0,89,89,89,0,42,46,43
    DEFB 0,49,45,45,42,0,56,43,53,53,48,49,0,89,89,89,89,0,42,46,43,0,45,52,54,53,40,43,42,42,43,0
    DEFB 89,89,89,89,89,0,42,46,43,0,54,45,44,43,0,57,40,42,0,89,89,89,89,89,89,89,89,0,42,46,43,0
    DEFB 38,52,50,57,0,89,89,89,89,89,89,89,89,0,42,46,43,0,53,45,39,0,42,45,50,54,38,0,89,89,89,89
    DEFB 0,42,46,43,0,54,53,48,56,59,0,39,48,42,43,49,0,89,89,0,42,46,43,0,41,45,49,47,45,42,42,43
    DEFB 44,0,39,48,51,0,0,0,0,0,0,38,39,40,41,42,0,41,43,43,42,0,0,0,0,0,0,0,44,45,42,46
    DEFB 40,44,47,0,46,48,49,50,38,0,51,45,52,0,0,0,48,53,53,0,43,53,38,43,0,40,38,0,54,53,40,44
    DEFB 55,0,0,0,0,0,42,52,49,44,43,55,0,48,54,45,52,42,0,0,0,0,0,0,0,0,0,0,0,49,45,45
    DEFB 42,43,55,0,0,0,0,0,0,0,0,42,46,43,0,56,49,45,39,44,0,40,38,0,39,46,45,53,43,0,0,0
    DEFB 57,49,43,38,38,0,58,0,42,45,0,47,45,0,45,44,0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0
    DEFB 42,48,53,59,0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0,49,43,48,55,0,0,0,0,0,57,49,43
    DEFB 38,38,0,58,0,42,45,0,57,49,48,51,0,0,0,0,0,0,38,43,43,0,42,46,43,0,38,50,40,42,46,0
    DEFB 0,0,0,0,54,43,48,42,0,42,46,43,0,38,45,49,56,43,49,43,49,0,0,0,46,40,49,43,0,42,46,43
    DEFB 0,53,45,56,59,57,40,56,59,0,0,45,57,43,44,0,42,46,43,0,53,45,44,47,0,39,48,53,53,0,0,0
    DEFB 0,42,48,59,43,0,42,46,43,0,38,40,53,60,43,49,0,0,0,0,54,48,56,59,0,42,45,0,42,46,43,0
    DEFB 38,50,40,42,46,0,0,0,0,0,41,43,42,56,46,0,42,46,43,0,48,61,43,0,0,0,0,0,0,48,61,43
    DEFB 0,42,45,0,39,45,53,41,0,49,52,44,0,0,0,0,53,48,51,0,41,40,60,43,0,42,45,0,49,43,38,42
    DEFB 0,0,0,0,42,48,59,43,0,42,46,43,0,62,52,48,49,42,43,49,0,0,0,0,49,43,48,55,0,39,40,42
    DEFB 56,46,0,38,42,45,44,43,0,0,0,46,40,42,0,43,48,38,42,0,39,43,38,42,0,44,45,45,44,0,0,54
    DEFB 48,56,59,0,42,45,0,42,46,43,0,54,48,49,49,45,39,0,0,0,0,42,45,0,42,46,43,0,54,48,49,54
    DEFB 40,56,48,44,0,0,0,0,46,48,49,57,0,42,45,0,50,40,44,38,42,49,43,53,0,0,0,0,0,46,48,50
    DEFB 0,42,45,0,42,46,43,0,56,45,45,59,0,0,0,0,49,40,44,47,0,42,45,0,42,46,43,0,47,46,45,38
    DEFB 42,0,0,0,48,38,59,0,42,46,43,0,57,49,40,38,45,44,43,49,0,0,0,0,49,40,44,47,0,56,46,48
    DEFB 57,43,53,0,54,43,53,53,0,0,0,0,49,40,44,47,0,42,49,45,57,46,51,0,54,43,53,53,0,0,0,0
    DEFB 49,40,44,47,0,47,48,53,53,43,49,51,0,54,43,53,53,0,0,0,0,42,45,0,42,46,43,0,42,49,43,48
    DEFB 38,52,49,51,0,0,0,0,54,43,48,42,0,42,46,43,0,38,45,49,56,43,49,43,49,0,0,0,0,42,48,59
    DEFB 43,0,42,46,43,0,56,48,44,55,53,43,0,0,0,0,56,48,44,55,53,43,0,42,45,0,54,49,40,47,40,55
    DEFB 0,0,0,0,54,45,45,59,0,42,45,0,39,40,38,43,0,50,48,44,0,0,0,0,0,41,43,42,56,46,0,42
    DEFB 46,43,0,57,40,56,59,0,0,0,0,0,55,40,47,0,42,46,49,45,52,47,46,0,49,45,56,59,38,0,0,39
    DEFB 48,53,59,0,40,44,42,45,0,42,46,43,0,41,40,49,43,0,0,0,0,0,48,38,59,0,38,40,49,0,54,49
    DEFB 48,44,0,0,0,0,0,0,54,49,48,44,0,42,45,0,42,46,43,0,46,48,53,53,0,0,0,41,48,56,43,0
    DEFB 42,46,43,0,55,43,48,55,0,59,40,44,47,0,0,0,0,42,48,59,43,0,42,46,43,0,42,46,49,45,44,43
    DEFB 0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0,45,57,43,44,0,0,0,0,0,57,49,43,38,38,0,58
    DEFB 0,42,45,0,56,46,45,57,0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0,55,40,47,0,0,0,0,0
    DEFB 57,49,43,38,38,0,58,0,42,45,0,41,40,47,46,42,0,0,0,0,0,0,0,0,0,57,48,52,38,43,55,0
    DEFB 0,0,0,0,0,0,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89,89
    DEFB 89,89,89,89,89,89,0,3,3,3,4,0,5,5,5,0,0,0,0,0,90,91,92,93,0,0,0,0,0,0,0,28
    DEFB 28,33,28,29,28,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,94,95,96,97,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,8,9,3,90,0,16,0,0,0,0,9,12,7,188,2,64
    DEFB 0,0,0,0,12,13,7,244,1,0,0,125,0,0,8,11,255,189,0,0,0,0,0,5,8,11,255,141,0,0,0,0
    DEFB 0,6,16,11,1,94,0,0,0,0,0,0,44,139,7,152,8,6,0,64,14,0,8,11,255,121,1,0,0,0,0,9
    DEFB 8,11,255,252,0,0,0,0,0,10,8,11,255,224,0,0,0,0,0,11,16,11,1,189,0,0,0,0,0,0,32,11
    DEFB 255,44,1,32,0,16,0,0,5,8,1,240,0,248,255,15,0,0,5,7,1,164,1,10,0,0,0,0,11,142,1,144
    DEFB 1,40,0,0,5,0,24,12,1,62,0,0,0,2,0,0,12,137,1,76,4,216,255,0,26,0,90,14,7,54,2,0
    DEFB 0,0,0,0,90,14,7,168,1,0,0,0,0,0,90,14,7,27,1,0,0,0,0,0,40,13,3,220,5,0,0,5
    DEFB 0,0,40,13,3,106,4,0,0,4,0,0,40,13,3,243,2,0,0,3,0,0,22,12,3,176,4,30,0,75,0,0
    DEFB 36,141,3,64,6,246,255,200,18,0,7,10,255,121,1,0,0,0,0,27,7,10,255,61,1,0,0,0,0,28,7,11
    DEFB 255,252,0,0,0,0,0,29,7,11,255,189,0,0,0,0,0,30,48,12,3,126,0,0,0,0,0,0,80,143,7,40
    DEFB 10,14,0,75,31,0,44,9,7,220,5,8,0,0,0,0,15,140,1,188,2,232,255,0,9,0,20,11,3,60,0,3
    DEFB 0,3,0,0,26,11,3,200,0,0,0,30,0,0,30,12,3,220,5,216,255,10,0,0,14,14,1,110,0,251,255,2
    DEFB 0,0,16,141,255,150,0,40,0,0,4,39,28,141,1,8,7,20,0,0,28,0,10,10,255,248,1,0,0,0,0,41
    DEFB 10,10,255,121,1,0,0,0,0,42,36,11,3,252,0,0,0,0,0,0,11,10,1,170,0,247,255,0,0,0,17,11
    DEFB 255,40,10,136,255,22,0,0,26,143,1,240,10,40,0,0,30,0,18,14,3,132,3,90,0,50,0,0,50,143,255,244
    DEFB 1,40,0,35,16,48,90,143,7,140,10,8,0,0,31,0,10,11,255,27,1,0,0,0,0,50,10,11,255,212,0,0
    DEFB 0,0,0,51,36,12,3,141,0,0,0,0,0,0,26,9,255,244,1,246,255,40,0,0,15,142,1,44,1,20,0,0
    DEFB 3,0,44,140,255,170,0,4,0,22,9,0,14,12,1,70,0,0,0,6,0,0,30,143,1,120,5,226,255,50,12,0
    DEFB 30,139,255,184,11,4,0,50,31,0,9,139,255,40,10,60,0,0,28,0,0,41,2,27,0,18,47,28,0,52,47,29
    DEFB 0,47,47,30,0,2,2,30,0,14,14,27,0,45,48,31,0,48,48,32,0,31,31,33,0,38,38,34,0,42,25,35
    DEFB 0,25,25,36,0,37,37,37,0,22,22,38,7,13,13,39,6,12,12,40,5,11,11,41,0,43,28,42,0,26,28,43
    DEFB 0,27,28,44,0,28,28,45,0,39,39,46,0,19,19,47,0,3,3,47,0,15,15,48,4,10,10,49,0,46,49,50
    DEFB 0,49,49,51,0,40,40,52,0,53,50,53,0,50,50,54,0,33,33,55,0,44,44,55
    SECTION code_compiler
    ret
__endasm;
}
/* END GENERATED ART */

/* --- the stage ----------------------------------------------------------
 *
 * Everything is composed in `stage`, a linear copy of the 32x20 play area, and
 * only finished cells are copied to the screen, straight after an interrupt.
 * Nothing is ever erased in view, so nothing flickers.
 *
 * Several shapes here look laboured on purpose: -SO3 miscompiles pointers that
 * come back from calls and struct-array walks, so addresses are macros and the
 * cast lives in plain variables.
 */
#define PLAY_ROWS 20
#define STAGE(cx, cy) (stage + ((uint16_t)(cy) << 8) + (cx))
#define SCR(cx, cy) ((uint8_t *)(0x4000u | ((uint16_t)((cy) & 0x18) << 8) | (uint8_t)(((cy) & 7) << 5) | (cx)))
#define CELL(cx, cy) (((uint16_t)(cy) << 5) + (cx))

/*
 * The big buffers are at fixed addresses the linker knows nothing about.
 *
 * Below the program, always in reach, in the slower memory the screen shares:
 *   0x6000 clean        the room with nobody in it, laid out like the stage
 *   0x7400 clean_attr   its colours, and then what each cell is underfoot;
 *   0x7680 state        z_tile counts on the second being 0x280 past the first
 *   0x7900 flag         what has happened, then the lines, rules and speech in hand
 *   0x7a00 sounds       and then the goals
 *   0x7d00 here         the facts of the room he is in
 *   0x7db0 saved        his progress, which outlives a game
 *   0x7e00 flame_lit    which braziers are burning
 *   0x7e80 queue        cells waiting to be shown
 *
 * Above it, in bank 0, out of reach while another bank is in:
 *   0xc000 stage        the room as it is about to be shown
 *   0xd400 shr, shl     shift tables, 4 pages each, by 0, 2, 4, 6 pixels
 *   0xdc00 stage_attr, queued
 *   0xe100 sprites      and 0xf080 mirrored, facing the other way
 */
#define clean      ((uint8_t *)0x6000)
#define clean_attr ((uint8_t *)0x7400)
#define state      ((uint8_t *)0x7680)
#define flag       ((uint8_t *)0x7900)     /* what has happened: F_ names, one byte each */
#define title      ((uint8_t *)0x7940)
#define here       ((uint8_t *)0x7d00)     /* the facts of the room he is in: ROOM_ names */
#define spots      ((uint8_t *)0x7958)     /* and the things in it that answer, eight bytes each */
#define rule       ((uint8_t *)0x7970)
#define speech     ((uint8_t *)0x7980)
#define goals      (sounds + SOUND_TABLE_BYTES)     /* what to do next: needs, done, or done, which way */
#define saved      ((uint8_t *)0x7db0)
#define flame_lit  ((uint8_t *)0x7e00)
#define queue_x    ((uint8_t *)0x7e80)
#define queue_y    ((uint8_t *)0x7f00)
#define stage      ((uint8_t *)0xc000)
#define shr_tab    ((uint8_t *)0xd400)
#define shl_tab    ((uint8_t *)0xd800)
#define stage_attr ((uint8_t *)0xdc00)
#define queued     ((uint8_t *)0xde80)
#define sprites    ((uint8_t *)0xe100)
#define mirrored   ((uint8_t *)0xf080)

/* Bank n at 0xC000, the 48K ROM below. `home` is the one to go back to: 0, for the
 * stage, while the program is drawing, and CODE_BANK while the rest of it runs. */
#define page(n) z80_outp(0x7ffd, 0x10 | (n))
static uint8_t home;
#define CLEAN(cx, cy) (clean + ((uint16_t)(cy) << 8) + (cx))

/* What a cell is underfoot. */
#define FLOOR 0     /* marks here vanish under a walker */
#define KEEP  1     /* a way through that keeps its picture; creatures stay out */
#define SOLID 2
#define PRIZE 3     /* open to all, and keeps its picture */
#define QUEUE_MAX 128
uint8_t queue_len;

static void build_tables(void) {
    uint8_t s, b = 0;
    do {
        for (s = 0; s < 4; s++) {
            shr_tab[((uint16_t)s << 8) + b] = b >> (s << 1);
            shl_tab[((uint16_t)s << 8) + b] = s ? (uint8_t)(b << (8 - (s << 1))) : 0;
        }
    } while (++b);
}

/* The other facing of `rows` rows of a sprite: bytes in reverse, bits in reverse. */
static void mirror_rows(uint16_t at, uint16_t rows, uint8_t wide) {
    uint8_t x, m, a, b, k;
    uint16_t from, to;
    for (; rows; rows--) {
        for (x = 0; x < wide; x++) {
            from = at + (x << 1); to = at + ((uint8_t)(wide - 1 - x) << 1);
            for (m = 0; m < 2; m++) {            /* the cut, then the ink */
                a = sprites[from + m]; b = 0;
                for (k = 8; k; k--) { b = (uint8_t)(b << 1) | (a & 1); a >>= 1; }
                mirrored[to + m] = b;
            }
        }
        at += wide << 1;
    }
}

/* The loops that decide the frame rate, by hand. Arguments go through
 * globals so none of this depends on how the compiler passes them. */
const uint8_t *z_src;
uint8_t *z_dst;
uint8_t z_shift, z_wide, z_high;
const uint8_t *z_chars, *z_attrs;       /* the cells of the region being laid out */

/* eight bytes of character into the clean room */
static void z_char(void) __naked {
__asm
    ld   de,(_z_src)
    ld   hl,(_z_dst)
    ld   bc,32
    REPT 8
    ld   a,(de)
    ld   (hl),a
    inc  de
    add  hl,bc
    ENDR
    ret
__endasm;
}

/* A whole tile into the clean room, for changing rooms: four cells' pictures,
 * colours, and (0x280 further on) what they are underfoot. */
uint8_t *z_at;
uint8_t z_high_bits, z_states;
static void z_tile(void) __naked {
__asm
    call z_tile_cell
    ld   hl,_z_dst
    inc  (hl)
    ld   hl,(_z_at)
    inc  hl
    ld   (_z_at),hl
    call z_tile_cell
    ld   hl,_z_dst
    dec  (hl)
    inc  hl
    inc  (hl)
    ld   hl,(_z_at)
    ld   de,31
    add  hl,de
    ld   (_z_at),hl
    call z_tile_cell
    ld   hl,_z_dst
    inc  (hl)
    ld   hl,(_z_at)
    inc  hl
    ld   (_z_at),hl
z_tile_cell:
    ld   hl,(_z_src)
    ld   e,(hl)
    inc  hl
    ld   (_z_src),hl
    ld   hl,_z_high_bits
    ld   a,(hl)
    and  3
    ld   d,a                    ; de = which cell
    srl  (hl)
    srl  (hl)
    ld   hl,(_z_attrs)
    add  hl,de
    ld   a,(hl)
    ld   hl,(_z_at)
    ld   (hl),a
    ld   bc,0x0280
    add  hl,bc
    ld   a,(_z_states)
    ld   c,a
    and  3
    ld   (hl),a
    srl  c
    srl  c
    ld   a,c
    ld   (_z_states),a
    ex   de,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    ld   de,(_z_chars)
    add  hl,de
    ld   de,(_z_dst)
    REPT 8
    ld   a,(hl)
    ld   (de),a
    inc  hl
    ld   a,e
    add  a,32
    ld   e,a
    ENDR
    ret
__endasm;
}

/* one cell from the clean room to the stage */
static void z_copy(void) __naked {
__asm
    ld   hl,(_z_src)
    ld   de,(_z_dst)
    ld   bc,31
    ld   a,8
z_copy_row:
    ex   af,af
    ld   a,(hl)
    ld   (de),a
    add  hl,bc
    inc  hl
    ld   a,e
    add  a,32
    ld   e,a
    jr   nc,z_copy_same
    inc  d
z_copy_same:
    ex   af,af
    dec  a
    jr   nz,z_copy_row
    ret
__endasm;
}

/* Every cell of a box: put back as the room has it, or trodden on.
 *
 * Rows of a cell are 32 apart and cells start on a page, so an address's low
 * byte is the same in the stage and the clean room and never carries. */
uint8_t box_x0, box_x1, box_y0, box_y1;
uint8_t z_hold, z_row;
const uint8_t *z_tint;
static void z_box(void) __naked {        /* as the room has it, a run at a time as in z_show */
__asm
    ld   a,(_box_x1)
    ld   hl,_box_x0
    sub  (hl)
    cpl
    add  a,8
    add  a,a
    ld   (z_box_skip+1),a
    ld   (z_box_attr+1),a
    ld   a,(_box_y0)
z_box_row:
    push af
    ld   c,a
    add  a,0x60
    ld   h,a                    ; hl = the clean room
    add  a,0x60
    ld   d,a                    ; de = the stage, whose low byte is the same
    ld   a,c
    rrca
    rrca
    rrca
    ld   iyl,a
    ld   bc,0x00ff
    ld   a,(_box_x0)
    ld   b,a
z_box_line:
    ld   l,a
    ld   e,a
z_box_skip:
    jr   z_box_skip
    REPT 8
    ldi
    ENDR
    ld   c,0xff
    add  a,32
    jr   nc,z_box_line
    ld   a,iyl                  ; and its colours: 0x7400 to 0xdc00
    ld   h,a
    and  0xe0
    or   b
    ld   l,a
    ld   e,a
    ld   a,h
    and  3
    add  a,0x74
    ld   h,a
    add  a,0x68
    ld   d,a
z_box_attr:
    jr   z_box_attr
    REPT 8
    ldi
    ENDR
    pop  af
    ld   hl,_box_y1
    cp   (hl)
    ret  z
    inc  a
    jr   z_box_row
__endasm;
}

uint8_t z_stone;                                 /* set if any of it was not floor */
static void z_tread(void) __naked {      /* or with a figure standing on it, in his colours */
__asm
    ld   a,(_box_y0)
    ld   b,a
z_tread_row:
    ld   a,(_box_x0)
    ld   c,a
    exx
    ld   hl,(_z_tint)           ; his colours go by in the other set
    exx
    ld   l,b
    ld   h,0
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    ld   de,0x7680
    add  hl,de
    push hl
    pop  iy                     ; iy = the first cell of the row
z_tread_cell:
    ld   a,iyh
    ld   h,a
    ld   a,iyl
    or   c
    ld   l,a                    ; rows are 32 apart, so never a carry
    ld   a,(hl)                 ; what is underfoot: 0 is floor
    or   a
    jp   nz,z_tread_stone
    ld   de,0x6580              ; on to stage_attr
    add  hl,de
    exx
    ld   a,(hl)
    inc  hl
    exx
    ld   (hl),a
    ld   a,h
    sub  0x68
    ld   h,a
    ld   a,(hl)                 ; its own colour: 0 is bare black, and black already
    or   a
    jr   z,z_tread_next
    ld   a,b
    add  a,0xc0
    ld   h,a
    ld   l,c                    ; hl = the stage
    xor  a
    ld   (hl),a
    set  5,l
    ld   (hl),a
    set  6,l
    ld   (hl),a
    res  5,l
    ld   (hl),a
    set  7,l
    ld   (hl),a
    set  5,l
    ld   (hl),a
    res  6,l
    ld   (hl),a
    res  5,l
    ld   (hl),a
z_tread_next:
    ld   a,(_box_x1)
    cp   c
    jr   z,z_tread_row_done
    inc  c
    jp   z_tread_cell
z_tread_row_done:
    ld   a,(_box_y1)
    cp   b
    ret  z
    inc  b
    ld   a,(_z_hold)            ; the first row may show less than half a cell
    ld   e,a
    ld   d,0
    ld   hl,(_z_tint)
    add  hl,de
    ld   (_z_tint),hl
    ld   a,(_z_row)
    ld   (_z_hold),a
    jp   z_tread_row

z_tread_stone:                  ; painted stone keeps its own colour behind the figure
    ld   (_z_stone),a
    ld   de,0xfd80              ; back to that, in the clean room
    add  hl,de
    exx
    ld   a,(hl)
    inc  hl
    exx
    ld   e,a                    ; his
    ld   a,(hl)
    and  0x38
    jr   z,z_tread_put          ; on black he is as he is
    cp   0x38
    jr   z,z_tread_put          ; so too on white,
    ld   a,(hl)
    and  7
    jr   z,z_tread_put          ; and in the leaves
    ld   a,(hl)
    and  0x78
    ld   d,a
    ld   a,e
    and  7
    or   d
    ld   e,a
    rrca
    rrca
    rrca
    xor  e
    and  7
    jr   nz,z_tread_put
    ld   a,e                    ; red on red would be nobody at all
    or   7
    ld   e,a
z_tread_put:
    ld   a,h
    add  a,0x68
    ld   h,a
    ld   (hl),e
    jp   z_tread_next
__endasm;
}

/* Everything queued, from the stage to the screen. */
static void flush(void) __naked {
__asm
    ld   a,(_queue_len)
    or   a
    ret  z
    ld   b,a
    xor  a
    ld   (_queue_len),a
z_flush_cell:
    push bc
    ld   l,b
    dec  l
    ld   h,0x7f
    ld   b,(hl)                 ; cy
    dec  h
    set  7,l
    ld   c,(hl)                 ; cx
    ld   l,b
    ld   h,0
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    ld   a,l
    or   c
    ld   l,a
    ld   e,a                    ; the low byte does for the screen as well
    ld   a,h
    add  a,0xdc
    ld   h,a
    ld   a,(hl)                 ; its colour
    ex   af,af
    push de
    ld   de,0x0280
    add  hl,de
    ld   (hl),0                 ; no longer queued
    pop  de
    ld   a,b
    rrca
    rrca
    rrca
    and  3
    or   0x58
    ld   d,a
    ex   af,af
    ld   (de),a
    ld   a,b
    and  0x18
    or   0x40
    ld   d,a
    ld   a,b
    add  a,0xc0
    ld   h,a
    ld   l,c
    ld   c,32
    REPT 8
    ld   a,(hl)
    ld   (de),a
    inc  d
    ld   a,l
    add  a,c
    ld   l,a
    ENDR
    pop  bc
    djnz z_flush_cell
    ret
__endasm;
}

/* A box of cells, at most eight across, from the stage to the screen: a run at a time, which is
 * three times as quick as the queue. Rows of the stage are 32 apart and those of the screen 256. */
static void z_show(void) __naked {
__asm
    ld   a,(_box_x1)
    ld   hl,_box_x0
    sub  (hl)
    cpl
    add  a,8                    ; 7 less how many more than one
    add  a,a
    ld   (z_show_skip+1),a      ; so many ldis to jump over, at two bytes each
    ld   (z_show_attr+1),a
    ld   a,(_box_y0)
z_show_row:
    push af
    ld   c,a
    add  a,0xc0
    ld   h,a
    ld   a,(_box_x0)
    ld   l,a                    ; hl = the stage
    ld   a,c
    and  0x18
    or   0x40
    ld   b,a                    ; b = high byte on the screen
    ld   a,c
    rrca
    rrca
    rrca
    ld   d,a
    and  0xe0
    or   l
    ld   iyl,a                  ; the low byte there, and among the colours
    ld   a,d
    and  3
    ld   iyh,a
    ld   c,0xff                 ; so that ldi leaves b alone
    ld   a,l
z_show_line:
    ld   l,a
    ld   d,b
    ld   e,iyl
z_show_skip:
    jr   z_show_skip
    REPT 8
    ldi
    ENDR
    inc  b
    add  a,32
    jr   nc,z_show_line
    ld   a,iyl
    ld   e,a
    ld   l,a
    ld   a,iyh
    add  a,0x58
    ld   d,a
    add  a,0x84                 ; 0xdc00 less 0x5800
    ld   h,a
z_show_attr:
    jr   z_show_attr
    REPT 8
    ldi
    ENDR
    pop  af
    ld   hl,_box_y1
    cp   (hl)
    ret  z
    inc  a
    jr   z_show_row
__endasm;
}

/* A figure onto the stage: its cut goes on, and its edge comes off again. Every byte of
 * the drawing lands across two; those with nothing in them are most of the outside
 * columns, and are passed over. One loop for each width, since this is most of the work. */
uint8_t z_stride, z_spare[40], z_fresh;       /* on bare black there is nothing to cut him out of */
uint8_t *z_edge;
static void z_draw(void) __naked {
__asm
    push ix
    ld   a,(_z_shift)
    add  a,0xd4
    ld   b,a                    ; shr_tab page
    add  a,4
    ld   c,a                    ; shl_tab page
    ld   de,(_z_dst)
    ld   a,(_z_high)
    ld   iyl,a
    ld   hl,_z_wide
    ld   a,(_z_shift)
    or   a
    ld   a,(hl)
    jr   nz,z_draw_across
    cp   3
    jp   z,z_plain_3            ; square on the cells, every byte is one byte
    jp   nc,z_plain_4
    jp   z_plain_2
z_draw_across:
    ld   l,a
    ld   a,(_z_fresh)
    or   a
    ld   a,l
    jr   z,z_draw_over
    cp   3
    jp   z,z_fresh_3
    jp   nc,z_fresh_4
z_draw_over:
    cp   3
    jp   nc,z_draw_wide
    jp   z_draw_2
z_draw_wide:
    jp   nz,z_draw_4
    ld   a,(_z_stride)          ; nearly everyone: whole, three across, and two rows at a go
    cp   6
    jp   nz,z_draw_3
    ld   a,iyl
    rrca
    jp   c,z_draw_3
    jp   z_twin_3
z_fresh_3:
    ld   a,b
    ld   (z_fresh_3_0r+1),a
    ld   (z_fresh_3_1r+1),a
    ld   (z_fresh_3_2r+1),a
    ld   a,c
    ld   (z_fresh_3_0l+1),a
    ld   (z_fresh_3_1l+1),a
    ld   (z_fresh_3_2l+1),a
    ld   a,(_z_stride)
    ld   (z_fresh_3_on+1),a
    ld   ix,(_z_src)
z_fresh_3_row:
    ld   a,(ix+0)
    xor  (ix+1)            ; his ink
    inc  de
    jr   z,z_fresh_3_0
    ld   l,a
z_fresh_3_0l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_3_0r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_3_0:
    ld   a,(ix+2)
    xor  (ix+3)            ; his ink
    inc  de
    jr   z,z_fresh_3_1
    ld   l,a
z_fresh_3_1l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_3_1r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_3_1:
    ld   a,(ix+4)
    xor  (ix+5)            ; his ink
    inc  de
    jr   z,z_fresh_3_2
    ld   l,a
z_fresh_3_2l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_3_2r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_3_2:
    ld   a,e
    add  a,29
    ld   e,a
    jr   nc,z_fresh_3_on
    inc  d
z_fresh_3_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_fresh_3_row
    pop  ix
    ret
z_fresh_4:
    ld   a,b
    ld   (z_fresh_4_0r+1),a
    ld   (z_fresh_4_1r+1),a
    ld   (z_fresh_4_2r+1),a
    ld   (z_fresh_4_3r+1),a
    ld   a,c
    ld   (z_fresh_4_0l+1),a
    ld   (z_fresh_4_1l+1),a
    ld   (z_fresh_4_2l+1),a
    ld   (z_fresh_4_3l+1),a
    ld   a,(_z_stride)
    ld   (z_fresh_4_on+1),a
    ld   ix,(_z_src)
z_fresh_4_row:
    ld   a,(ix+0)
    xor  (ix+1)            ; his ink
    inc  de
    jr   z,z_fresh_4_0
    ld   l,a
z_fresh_4_0l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_4_0r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_4_0:
    ld   a,(ix+2)
    xor  (ix+3)            ; his ink
    inc  de
    jr   z,z_fresh_4_1
    ld   l,a
z_fresh_4_1l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_4_1r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_4_1:
    ld   a,(ix+4)
    xor  (ix+5)            ; his ink
    inc  de
    jr   z,z_fresh_4_2
    ld   l,a
z_fresh_4_2l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_4_2r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_4_2:
    ld   a,(ix+6)
    xor  (ix+7)            ; his ink
    inc  de
    jr   z,z_fresh_4_3
    ld   l,a
z_fresh_4_3l:
    ld   h,0
    ld   a,(hl)
    ld   (de),a
    dec  de
z_fresh_4_3r:
    ld   h,0
    ld   a,(de)
    or   (hl)
    ld   (de),a
    inc  de
z_fresh_4_3:
    ld   a,e
    add  a,28
    ld   e,a
    jr   nc,z_fresh_4_on
    inc  d
z_fresh_4_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_fresh_4_row
    pop  ix
    ret
z_plain_2:
    ld   a,(_z_stride)
    ld   (z_plain_2_on+1),a
    ld   ix,(_z_src)
z_plain_2_row:
    ld   a,(ix+0)
    or   a
    jr   z,z_plain_2_0
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+1)
    ld   (de),a
z_plain_2_0:
    inc  de
    ld   a,(ix+2)
    or   a
    jr   z,z_plain_2_1
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+3)
    ld   (de),a
z_plain_2_1:
    inc  de
    ld   a,e
    add  a,30
    ld   e,a
    jr   nc,z_plain_2_on
    inc  d
z_plain_2_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_plain_2_row
    pop  ix
    ret
z_draw_2:
    ld   a,b
    ld   (z_draw_2_0r+1),a
    ld   (z_draw_2_1r+1),a
    ld   a,c
    ld   (z_draw_2_0l+1),a
    ld   (z_draw_2_1l+1),a
    ld   a,(_z_stride)
    ld   (z_draw_2_on+1),a
    ld   ix,(_z_src)
z_draw_2_row:
    ld   a,(ix+0)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_2_0s
    ld   c,a
    ld   b,(ix+1)            ; and his edge
z_draw_2_0r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_2_0l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_2_0:
    ld   a,(ix+2)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_2_1s
    ld   c,a
    ld   b,(ix+3)            ; and his edge
z_draw_2_1r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_2_1l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_2_1:
    ld   a,e
    add  a,30
    ld   e,a
    jr   nc,z_draw_2_on
    inc  d
z_draw_2_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_draw_2_row
    pop  ix
    ret
z_draw_2_0s:
    inc  de
    jp   z_draw_2_0
z_draw_2_1s:
    inc  de
    jp   z_draw_2_1
z_plain_3:
    ld   a,(_z_stride)
    ld   (z_plain_3_on+1),a
    ld   ix,(_z_src)
z_plain_3_row:
    ld   a,(ix+0)
    or   a
    jr   z,z_plain_3_0
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+1)
    ld   (de),a
z_plain_3_0:
    inc  de
    ld   a,(ix+2)
    or   a
    jr   z,z_plain_3_1
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+3)
    ld   (de),a
z_plain_3_1:
    inc  de
    ld   a,(ix+4)
    or   a
    jr   z,z_plain_3_2
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+5)
    ld   (de),a
z_plain_3_2:
    inc  de
    ld   a,e
    add  a,29
    ld   e,a
    jr   nc,z_plain_3_on
    inc  d
z_plain_3_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_plain_3_row
    pop  ix
    ret
z_twin_3:
    ld   a,b
    ld   (z_twin_3_0r+1),a
    ld   (z_next_3_0r+1),a
    ld   (z_twin_3_1r+1),a
    ld   (z_next_3_1r+1),a
    ld   (z_twin_3_2r+1),a
    ld   (z_next_3_2r+1),a
    ld   a,c
    ld   (z_twin_3_0l+1),a
    ld   (z_next_3_0l+1),a
    ld   (z_twin_3_1l+1),a
    ld   (z_next_3_1l+1),a
    ld   (z_twin_3_2l+1),a
    ld   (z_next_3_2l+1),a
    ld   ix,(_z_src)
z_twin_3_row:
    ld   a,(ix+0)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_twin_3_0s
    ld   c,a
    ld   b,(ix+1)            ; and his edge
z_twin_3_0r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_twin_3_0l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_twin_3_0:
    ld   a,(ix+2)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_twin_3_1s
    ld   c,a
    ld   b,(ix+3)            ; and his edge
z_twin_3_1r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_twin_3_1l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_twin_3_1:
    ld   a,(ix+4)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_twin_3_2s
    ld   c,a
    ld   b,(ix+5)            ; and his edge
z_twin_3_2r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_twin_3_2l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_twin_3_2:
    ld   a,e
    add  a,29
    ld   e,a
    jr   nc,z_twin_3_mid
    inc  d
z_twin_3_mid:
    ld   a,(ix+6)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_next_3_0s
    ld   c,a
    ld   b,(ix+7)            ; and his edge
z_next_3_0r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_next_3_0l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_next_3_0:
    ld   a,(ix+8)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_next_3_1s
    ld   c,a
    ld   b,(ix+9)            ; and his edge
z_next_3_1r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_next_3_1l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_next_3_1:
    ld   a,(ix+10)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_next_3_2s
    ld   c,a
    ld   b,(ix+11)            ; and his edge
z_next_3_2r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_next_3_2l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_next_3_2:
    ld   a,e
    add  a,29
    ld   e,a
    jr   nc,z_twin_3_on
    inc  d
z_twin_3_on:
    ld   bc,12
    add  ix,bc
    dec  iyl
    dec  iyl
    jp   nz,z_twin_3_row
    pop  ix
    ret
z_twin_3_0s:
    inc  de
    jp   z_twin_3_0
z_twin_3_1s:
    inc  de
    jp   z_twin_3_1
z_twin_3_2s:
    inc  de
    jp   z_twin_3_2
z_next_3_0s:
    inc  de
    jp   z_next_3_0
z_next_3_1s:
    inc  de
    jp   z_next_3_1
z_next_3_2s:
    inc  de
    jp   z_next_3_2
z_draw_3:
    ld   a,b
    ld   (z_draw_3_0r+1),a
    ld   (z_draw_3_1r+1),a
    ld   (z_draw_3_2r+1),a
    ld   a,c
    ld   (z_draw_3_0l+1),a
    ld   (z_draw_3_1l+1),a
    ld   (z_draw_3_2l+1),a
    ld   a,(_z_stride)
    ld   (z_draw_3_on+1),a
    ld   ix,(_z_src)
z_draw_3_row:
    ld   a,(ix+0)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_3_0s
    ld   c,a
    ld   b,(ix+1)            ; and his edge
z_draw_3_0r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_3_0l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_3_0:
    ld   a,(ix+2)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_3_1s
    ld   c,a
    ld   b,(ix+3)            ; and his edge
z_draw_3_1r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_3_1l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_3_1:
    ld   a,(ix+4)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_3_2s
    ld   c,a
    ld   b,(ix+5)            ; and his edge
z_draw_3_2r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_3_2l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_3_2:
    ld   a,e
    add  a,29
    ld   e,a
    jr   nc,z_draw_3_on
    inc  d
z_draw_3_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_draw_3_row
    pop  ix
    ret
z_draw_3_0s:
    inc  de
    jp   z_draw_3_0
z_draw_3_1s:
    inc  de
    jp   z_draw_3_1
z_draw_3_2s:
    inc  de
    jp   z_draw_3_2
z_plain_4:
    ld   a,(_z_stride)
    ld   (z_plain_4_on+1),a
    ld   ix,(_z_src)
z_plain_4_row:
    ld   a,(ix+0)
    or   a
    jr   z,z_plain_4_0
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+1)
    ld   (de),a
z_plain_4_0:
    inc  de
    ld   a,(ix+2)
    or   a
    jr   z,z_plain_4_1
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+3)
    ld   (de),a
z_plain_4_1:
    inc  de
    ld   a,(ix+4)
    or   a
    jr   z,z_plain_4_2
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+5)
    ld   (de),a
z_plain_4_2:
    inc  de
    ld   a,(ix+6)
    or   a
    jr   z,z_plain_4_3
    ld   c,a
    ld   a,(de)
    or   c
    xor  (ix+7)
    ld   (de),a
z_plain_4_3:
    inc  de
    ld   a,e
    add  a,28
    ld   e,a
    jr   nc,z_plain_4_on
    inc  d
z_plain_4_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_plain_4_row
    pop  ix
    ret
z_draw_4:
    ld   a,b
    ld   (z_draw_4_0r+1),a
    ld   (z_draw_4_1r+1),a
    ld   (z_draw_4_2r+1),a
    ld   (z_draw_4_3r+1),a
    ld   a,c
    ld   (z_draw_4_0l+1),a
    ld   (z_draw_4_1l+1),a
    ld   (z_draw_4_2l+1),a
    ld   (z_draw_4_3l+1),a
    ld   a,(_z_stride)
    ld   (z_draw_4_on+1),a
    ld   ix,(_z_src)
z_draw_4_row:
    ld   a,(ix+0)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_4_0s
    ld   c,a
    ld   b,(ix+1)            ; and his edge
z_draw_4_0r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_4_0l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_4_0:
    ld   a,(ix+2)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_4_1s
    ld   c,a
    ld   b,(ix+3)            ; and his edge
z_draw_4_1r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_4_1l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_4_1:
    ld   a,(ix+4)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_4_2s
    ld   c,a
    ld   b,(ix+5)            ; and his edge
z_draw_4_2r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_4_2l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_4_2:
    ld   a,(ix+6)            ; cut: nothing here, nothing to do
    or   a
    jp   z,z_draw_4_3s
    ld   c,a
    ld   b,(ix+7)            ; and his edge
z_draw_4_3r:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
    inc  de
z_draw_4_3l:
    ld   h,0
    ld   l,c
    ld   a,(de)
    or   (hl)
    ld   l,b
    xor  (hl)
    ld   (de),a
z_draw_4_3:
    ld   a,e
    add  a,28
    ld   e,a
    jr   nc,z_draw_4_on
    inc  d
z_draw_4_on:
    ld   bc,0
    add  ix,bc
    dec  iyl
    jp   nz,z_draw_4_row
    pop  ix
    ret
z_draw_4_0s:
    inc  de
    jp   z_draw_4_0
z_draw_4_1s:
    inc  de
    jp   z_draw_4_1
z_draw_4_2s:
    inc  de
    jp   z_draw_4_2
z_draw_4_3s:
    inc  de
    jp   z_draw_4_3
__endasm;
}
/* The column next to the edge he hangs over, which is the far side of the next row, kept while he is drawn. */
static void z_save(void) __naked {
__asm
    ld   hl,(_z_edge)
    ld   de,_z_spare
    ld   a,(_z_high)
    ld   b,a
z_save_row:
    ld   a,(hl)
    ld   (de),a
    inc  de
    ld   a,l
    add  a,32
    ld   l,a
    jr   nc,z_save_on
    inc  h
z_save_on:
    djnz z_save_row
    ret
__endasm;
}
static void z_unsave(void) __naked {
__asm
    ld   hl,(_z_edge)
    ld   de,_z_spare
    ld   a,(_z_high)
    ld   b,a
z_unsave_row:
    ld   a,(de)
    ld   (hl),a
    inc  de
    ld   a,l
    add  a,32
    ld   l,a
    jr   nc,z_unsave_on
    inc  h
z_unsave_on:
    djnz z_unsave_row
    ret
__endasm;
}

static void queue_cell(uint8_t cx, uint8_t cy) {
    uint16_t c = CELL(cx, cy);
    if (queued[c] || queue_len >= QUEUE_MAX) return;
    queued[c] = 1;
    queue_x[queue_len] = cx;
    queue_y[queue_len] = cy;
    queue_len++;
}

/* Put a cell of the stage back to how the room has it. */
uint8_t at[36];                                  /* where everybody is: see `stands` */
#define STIR 32
#define NOWHERE 255
static void stage_cell(uint8_t cx, uint8_t cy) {
    uint16_t c = CELL(cx, cy);
    if (at[STIR] == NOWHERE) { at[STIR] = at[STIR + 1] = cx; at[STIR + 2] = at[STIR + 3] = cy; }
    if (cx < at[STIR]) at[STIR] = cx;
    if (cx > at[STIR + 1]) at[STIR + 1] = cx;
    if (cy < at[STIR + 2]) at[STIR + 2] = cy;
    if (cy > at[STIR + 3]) at[STIR + 3] = cy;
    page(0);
    z_src = CLEAN(cx, cy);
    z_dst = STAGE(cx, cy);
    z_copy();
    stage_attr[c] = clean_attr[c];
    queue_cell(cx, cy);
    page(home);
}

/* Redraw a cell of the room itself. */
static void clean_char(uint8_t cx, uint8_t cy, uint16_t ch) {
    z_src = CHAR_BITS + (ch << 3);
    z_dst = CLEAN(cx, cy);
    z_char();
    clean_attr[CELL(cx, cy)] = CHAR_ATTR[ch];
}

/* The rectangle of cells a sprite touches, clipped to the stage. */
/* The cells each figure is in, and four on, those it was in a step ago: left, right, top,
 * bottom. 0 is the hero, 1 the creature, 2 the stalker or a bolt, 3 a friend. Nobody is
 * a box that starts to the right of everything. Last, whatever of the room itself has
 * changed under them (see stage_cell). */
#define HIM 0
#define FOE 4
#define HOOD 8
#define PAL 12
#define WAS 16
/* who, x, y, how wide in bytes, how high */
static void stands(uint8_t who, int16_t x, uint8_t y, uint8_t wide, uint8_t high) __naked {
    who; x; y; wide; high;
__asm
    ld   hl,2
    add  hl,sp
    ld   e,(hl)
    ld   d,0
    push hl
    ld   hl,_at
    add  hl,de
    ex   de,hl                  ; de = his box
    pop  hl
    inc  hl
    ld   c,(hl)
    inc  hl
    ld   b,(hl)                 ; bc = x
    inc  hl
    push hl
    ld   a,c
    rrca
    rrca
    rrca
    and  31
    bit  7,b
    jr   z,stands_in
    or   0xe0                   ; off the left: -1 or -2
stands_in:
    ld   b,a
    bit  7,a
    jr   z,stands_left
    xor  a
stands_left:
    ld   (de),a
    inc  de
    inc  hl
    ld   a,c
    and  7
    ld   a,b
    jr   nz,stands_across
    dec  a
stands_across:
    add  a,(hl)
    cp   32
    jr   c,stands_right
    ld   a,31
stands_right:
    ld   (de),a
    inc  de
    inc  hl
    ld   c,(hl)                 ; high
    pop  hl
    ld   b,(hl)                 ; y
    ld   a,b
    rrca
    rrca
    rrca
    and  31
    ld   (de),a
    inc  de
    ld   a,b
    add  a,c
    dec  a
    rrca
    rrca
    rrca
    and  31
    cp   20
    jr   c,stands_foot
    ld   a,19                   ; the last row there is
stands_foot:
    ld   (de),a
    ret
__endasm;
}
static void use_box(uint8_t who) __naked {
    who;
__asm
    ld   hl,2
    add  hl,sp
    ld   e,(hl)
    ld   d,0
    ld   hl,_at
    add  hl,de
    ld   a,(hl)
    ld   (_box_x0),a
    inc  hl
    ld   a,(hl)
    ld   (_box_x1),a
    inc  hl
    ld   a,(hl)
    ld   (_box_y0),a
    inc  hl
    ld   a,(hl)
    ld   (_box_y1),a
    ret
__endasm;
}

/* Is there nobody else in any of his cells? Looks at z_many boxes from z_from on, his own left out,
 * now and a step ago. The answer is z_alone. */
uint8_t z_who, z_alone, z_from, z_many;
static void alone(void) __naked {
__asm
    xor  a
    ld   (_z_alone),a
    ld   a,(_z_who)
    ld   c,a
    ld   e,a
    ld   d,0
    ld   hl,_at
    add  hl,de
    push hl
    pop  iy                     ; iy = his box
    ld   a,(_z_from)
    ld   e,a
    ld   hl,_at
    add  hl,de
    ld   d,a                    ; d = which box this is
    ld   a,(_z_many)
    ld   b,a
z_alone_next:
    push hl
    ld   a,d
    sub  c
    jr   z,z_alone_clear        ; himself
    cp   16
    jr   z,z_alone_clear        ; and a step ago
    ld   a,(iy+1)
    cp   (hl)
    jr   c,z_alone_clear        ; they start past his right
    inc  hl
    ld   a,(hl)
    cp   (iy+0)
    jr   c,z_alone_clear        ; or end before his left
    inc  hl
    ld   a,(iy+3)
    cp   (hl)
    jr   c,z_alone_clear
    inc  hl
    ld   a,(hl)
    cp   (iy+2)
    jr   c,z_alone_clear
    pop  hl
    ret
z_alone_clear:
    pop  hl
    inc  hl
    inc  hl
    inc  hl
    inc  hl
    ld   a,d
    add  a,4
    ld   d,a
    djnz z_alone_next
    ld   a,1
    ld   (_z_alone),a
    ret
__endasm;
}

/* Put back what `who` was standing in. */
static void put_back(uint8_t who) {
    if (at[who + WAS] == NOWHERE) return;
    use_box(who + WAS);
    z_box();
}

/* What has changed about `who` onto the screen: where he was and where he is, in one if they are close. */
static void show_him(uint8_t who) __naked {
    who;
__asm
    ld   hl,2
    add  hl,sp
    ld   e,(hl)
    ld   d,0
    ld   iy,_at
    add  iy,de
    ld   a,(iy+16)
    inc  a
    jr   z,show_now             ; he was nowhere
    ld   a,(iy+0)
    inc  a
    jr   z,show_was             ; he is nowhere
    ld   a,(iy+0)
    ld   c,(iy+16)
    cp   c
    jr   c,show_left
    ld   a,c
show_left:
    ld   (_box_x0),a
    ld   d,a
    ld   a,(iy+1)
    ld   c,(iy+17)
    cp   c
    jr   nc,show_right
    ld   a,c
show_right:
    ld   (_box_x1),a
    sub  d
    cp   8
    jr   nc,show_both
    ld   a,(iy+2)
    ld   c,(iy+18)
    cp   c
    jr   c,show_top
    ld   a,c
show_top:
    ld   (_box_y0),a
    ld   d,a
    ld   a,(iy+3)
    ld   c,(iy+19)
    cp   c
    jr   nc,show_foot
    ld   a,c
show_foot:
    ld   (_box_y1),a
    sub  d
    cp   8
    jp   c,_z_show
show_both:
    push iy
    call show_was
    pop  iy
show_now:
    ld   a,(iy+0)
    inc  a
    ret  z
    ld   a,(iy+0)
    ld   (_box_x0),a
    ld   a,(iy+1)
    ld   (_box_x1),a
    ld   a,(iy+2)
    ld   (_box_y0),a
    ld   a,(iy+3)
    ld   (_box_y1),a
    jp   _z_show
show_was:
    ld   a,(iy+16)
    ld   (_box_x0),a
    ld   a,(iy+17)
    ld   (_box_x1),a
    ld   a,(iy+18)
    ld   (_box_y0),a
    ld   a,(iy+19)
    ld   (_box_y1),a
    jp   _z_show
__endasm;
}

/* Underfoot the floor goes black; stone keeps its shape and takes the ink. A figure has
 * a colour for each part of him, and a cell takes that of the part over its middle:
 * `tint` is those colours as laid out for where he stands (see worn), five rows of them. */
uint8_t bare[4];
static void tread(uint8_t who, int16_t x, uint8_t y, uint8_t wide, const uint8_t *tint) {
    use_box(who);
    if (x < 0) { tint++; if (x < -8) tint++; }       /* his first column or two are off the edge */
    z_tint = tint;
    z_stone = 0;
    z_row = wide + 1;
    z_hold = (y & 7) > 4 ? 0 : z_row;
    z_tread();
    bare[who >> 2] = !z_stone;
}
/* Is he on bare floor, with none of those already drawn in his way? In the order play() draws them. */
static void begin(uint8_t who) {
    z_fresh = bare[who >> 2];
    if (!z_fresh || who == FOE) return;
    z_who = who; z_from = FOE; z_many = 3;
    alone();
    z_fresh = z_alone;
}

/* The colours for a figure at x, in one of the TINT_ tables: `each` is how many to a place. */
static const uint8_t *worn(const uint8_t *tint, uint8_t x, uint8_t turned, uint8_t each) {
    x = (x >> 1) & 3;
    if (turned) x += 4;
    return tint + (uint8_t)(x * each);
}

static void draw(int16_t x, uint8_t y, uint8_t wide, uint8_t high, const uint8_t *src) {
    int16_t right;
    z_stride = wide << 1;
    if (x < -8) { x += 8; src += 2; wide--; }        /* a column of him wholly off the edge */
    right = x + ((int16_t)wide << 3);
    if (right > 264) { wide--; right -= 8; }
    if (x < 0 && y == 0) { y = 1; high--; src += z_stride; }      /* there is no row before the first to borrow from */
    z_src = src; z_shift = ((uint8_t)x >> 1) & 3; z_wide = wide; z_high = high;
    z_edge = stage + ((uint16_t)y << 5);
    z_dst = z_edge + (x >> 3);
    if (x < 0) z_edge--;
    else if (right > 256) z_edge += 32;
    else { z_draw(); return; }
    z_save();
    z_draw();
    z_unsave();
}

/* --- the cast -----------------------------------------------------------
 * Feet collide and heads do not: the box that meets walls is 16 by 16, and whoever
 * goes on two legs is drawn 24 wide and 32 high round it, with his head up the wall.
 * hero_y is eight above that box, from when he was smaller; the rest keep the box itself.
 */
/* His speed: this many two-pixel paces in every step, and one more with a swift flame. Each
 * is taken on its own, so he still stops square against a wall and turns into any lane. */
#define HERO_PACES 2
#define START_X  104
#define START_Y  112
/* Creatures, in the exporter's order; from the crow on they fly. */
#define BOAR  0
#define HOUND 1
#define WOLF  2
#define GUARD 3
#define BONES 4
#define MAGE  5
#define CROW  6
#define BAT   7
#define KING  8
/* And the great ones, whom nothing hurts. Each keeps to its beat, and he goes when it is not there. */
#define GIANT 9
#define WORM  10
#define RIDER 11
#define OGRE  12    /* only stands in the way; there is one who can beat him */

#define LEFT  1
#define RIGHT 2
#define UP    4
#define DOWN  8
#define FIRE  16    /* 0: speak, read, pray, use */
#define SWORD 32    /* space */
#define PAUSE 64    /* P */

uint8_t hero_x, hero_y, hero_left, hero_step, swing, hurt, hearts, most, lives;
uint8_t keys, fire_held;                 /* which of the two buttons were down last step */
uint8_t room_id, entry_x, entry_y;      /* entry: where he came in, and comes back */
uint8_t pieces;                         /* a bit for each quarter of the crown held */
uint8_t gate_open, gate_wait, gate_row; /* the portcullis, and how far it has risen */

/* The one creature in the room. x and y are its 16x16 box, as his feet are. */
uint8_t foe_kind, foe_x, foe_y, foe_dir, foe_left, foe_step, foe_stun, foe_knock;
uint8_t foe_gone;                       /* not in the room: 255 for good, else steps until another comes */
uint8_t grace;                          /* steps after arriving in which nothing can hurt */
uint8_t talked, redrawn, king_fell;      /* things play() has to tidy up after */
uint8_t spot;                           /* the one he stands by: 255 none, 254 look again */
uint8_t goal;                           /* what he is being told to do next */
uint8_t king_does, king_left, king_hp, king_safe;      /* the first two serve the great ones too */
uint8_t fresh;                          /* a new game, not one gone on with */
uint8_t crossed, won;                   /* he has changed rooms; he has the crown on */
static uint8_t struck, told_iron;
uint8_t told_king, told_mage;
uint16_t score, seed, loops, late;

/* What a flame has done to him, and for how many more steps. */
#define SWIFT  1
#define WARD   2
#define BLIND  3    /* everyone but him */
#define TURNED 4
#define ROOTED 5
uint8_t boon, boon_left, flash;
uint8_t told_flame, tell;             /* the powers he has had explained, a bit each; what to say next */

/* The stalker. It keeps no map: it comes, hunts, follows him through doors, and
 * loses interest. Walls do not stop it and nor does the sword. */
#define AWAY    0
#define FOLLOWS 1   /* he has left the room it was in */
#define HERE    2
uint8_t stalk, stalk_x, stalk_y, stalk_left, stalk_rise, stalk_step;
uint16_t stalk_wait, stalk_hunt;
/* Whoever is with him, or waiting to be asked. He walks where he himself walked, seven steps behind. */
#define WREN 1
#define BRAN 2
#define WAITS   0
#define COMES   1
#define GOES    2   /* to do what he was brought for */
#define WORKS   3
#define LEAVES  4
uint8_t pal, pal_x, pal_y, pal_left, pal_step, pal_does, pal_time, to_x, to_y;      /* y is his feet, as a creature's is */
uint8_t trail_x[8], trail_y[8], trail_at;
uint8_t job, job_say, job_sound;        /* the flag that goes up when it is done, and what is said and heard */
uint8_t foe_purse;                      /* gold he will drop when he is hit */
uint8_t tune_here, tune_left;    /* the tune of where he is, and the one the stalker cut into */

/* Fetch something from another bank, most often the one everything shares. */
#define far_copy(to, from, n) bank_copy(SHARED_BANK, to, from, n)
static void bank_copy(uint8_t bank, uint8_t *to, const uint8_t *from, uint16_t n) {
    page(bank);
    memcpy(to, from, n);
    page(home);
}

/* --- rooms -------------------------------------------------------------- */
#define FAR_TABLE(n) (*(const uint8_t * const *)(0xc000 + (uint8_t)((n) + ROOM_HEAD) * 2))
static const uint8_t *far_cell, *far_high, *far_state, *far_map;

/* Lay the tiles of a room out as cells: picture, colour and what is solid. The
 * region's bank is in for all of it, so nothing here may touch the stage. */
static void build_room(void) {
    uint8_t i, t, cx, cy;
    i = ROOM_INDEX;
    if (ROOM_SHUT && flag[ROOM_SHUT]) i++;       /* the same room, opened */
    page(ROOM_BANK);
    z_chars = FAR_TABLE(0); z_attrs = FAR_TABLE(1);
    far_cell = FAR_TABLE(2); far_high = FAR_TABLE(3); far_state = FAR_TABLE(4);
    far_map = FAR_TABLE(5) + (uint16_t)i * 160;
    for (i = 0; i < 160; i++) {
        t = far_map[i];
        cx = (i & 15) << 1; cy = (i >> 4) << 1;
        z_src = far_cell + ((uint16_t)t << 2);
        z_high_bits = far_high[t];
        z_states = far_state[t];
        z_dst = CLEAN(cx, cy);
        z_at = clean_attr + CELL(cx, cy);
        z_tile();
    }
    page(home);
}


/* Show the room as it now stands. Dark first, then the picture, then the light: a flick, not a wipe. */
static void flick(void) {
    uint8_t cy, i;
    page(0);
    queue_len = 0;
    memset(ATTRS, 0, 32 * PLAY_ROWS);
    memset(queued, 0, 32 * PLAY_ROWS);
    memcpy(stage, clean, 256 * PLAY_ROWS);
    memcpy(stage_attr, clean_attr, 32 * PLAY_ROWS);
    for (cy = 0; cy < PLAY_ROWS; cy++) {
        z_src = STAGE(0, cy);
        z_dst = SCR(0, cy);
        for (i = 8; i; i--) { memcpy(z_dst, z_src, 32); z_src += 32; z_dst += 256; }
    }
    page(home);
}
/* What has been changed on the stage, shown at once instead of with the next step. */
static void show_now(void) { page(0); flush(); page(home); }
/* Put back the top of the room, a row at a time, after a speech over it. */
static void unsay(void) {
    uint8_t cx, cy;
    page(0);
    for (cy = 0; cy < 6; cy++) { for (cx = 0; cx < 32; cx++) queue_cell(cx, cy); intrinsic_halt(); flush(); }
    page(home);
}

/* Tables for the creatures, flames and spells, kept in the main part: after a table or a
 * string the compiler goes back to it unasked, which is what still_far_code() undoes. */
static const uint8_t FLAME_ROLL[8] = { SWIFT, SWIFT, WARD, WARD, BLIND, TURNED, TURNED, ROOTED };
static const uint8_t BOON_STEPS[6] = { 0, 200, 200, 175, 125, 45 };
static const uint8_t BOON_INK[6] = { 7, 5, 6, 7, 3, 4 };
static const uint8_t ROSTER[16] = {
    BOAR, WOLF, CROW, BOAR,     /* the grounds */
    CROW, BOAR, WOLF, GUARD,    /* the walls */
    HOUND, GUARD, BAT, MAGE,    /* the castle */
    BAT, BONES, HOUND, BONES,   /* below it */
};
static const uint8_t *const FOE_TINT[8] = { TINT_BOAR, TINT_HOUND, TINT_WOLF, TINT_GUARD, TINT_BONES, TINT_MAGE, TINT_CROW, TINT_BAT };
static const uint8_t FOE_HIGH[8] = { 16, 16, 16, 32, 32, 32, 10, 9 };
static const uint8_t FOE_DROP[8] = { 0, 0, 0, 0, 0, 0, 3, 3 };      /* top of the drawing, below that of his box */
static const uint16_t FOE_ART[16] = {
    BOAR_A, BOAR_B, HOUND_A, HOUND_B, HOUND_A, HOUND_B, GUARD_A, GUARD_B, BONES_A, BONES_B, MAGE_A, MAGE_B, CROW_A, CROW_B, BAT_A, BAT_B,
};
static const uint8_t SPELL_INK[5] = { 2 | BRIGHT, 5 | BRIGHT, 3 | BRIGHT, 4 | BRIGHT, 7 | BRIGHT };

/* --- everything else ----------------------------------------------------
 * The program is in two parts. What draws, and the music, are always in reach.
 * All the rest, from here to `play`, lives in CODE_BANK after the rooms there,
 * and runs with that bank in; afar() is the way in. It may call anything above,
 * but must leave the stage and the sprites, which it cannot see, to them.
 */
static void afar(void (*what)(void)) { home = CODE_BANK; page(CODE_BANK); what(); home = 0; page(0); }
static void begin_far_code(void) __naked { __asm__("\tSECTION\tBANK_6\n"); }


/* The panel is outside the stage: it changes rarely and nothing walks on it. */
static void panel_char(uint8_t cx, uint8_t cy, uint8_t ch) {
    const uint8_t *src = CHAR_BITS + ((uint16_t)ch << 3);
    uint8_t *dst = SCR(cx, cy);
    uint8_t i;
    for (i = 8; i; i--) { *dst = *src++; dst += 256; }
    ATTRS[CELL(cx, cy)] = CHAR_ATTR[ch];
}

static uint8_t rnd(void) {
    seed ^= seed << 7; seed ^= seed >> 9; seed ^= seed << 8;
    return (uint8_t)seed;
}
static uint8_t apart(uint8_t a, uint8_t b) { return a > b ? a - b : b - a; }

/* 5 6 7 8 are left down up right; the emulator sends them for the arrows. */
static uint8_t read_keys(void) {
    uint8_t a = (uint8_t)~z80_inp(0xf7fe), b = (uint8_t)~z80_inp(0xeffe), k = 0;
    if (a & 0x10) k |= LEFT;
    if (b & 0x10) k |= DOWN;
    if (b & 0x08) k |= UP;
    if (b & 0x04) k |= RIGHT;
    if (b & 0x01) k |= FIRE;
    if (!(z80_inp(0x7ffe) & 1)) k |= SWORD;
    if (!(z80_inp(0xdffe) & 1)) k |= PAUSE;
    return k;
}

/* Is a 16x16 box at x,y standing in stone? `creature` keeps out of doorways too. */
static uint8_t blocked(uint8_t x, uint8_t y, uint8_t creature) __naked {
    x; y; creature;
__asm
    ld   hl,2
    add  hl,sp
    ld   e,(hl)                 ; x
    inc  hl
    ld   d,(hl)                 ; y
    inc  hl
    ld   c,(hl)
    ld   a,e
    cp   241
    jr   nc,blocked_no
    and  7
    ld   a,2                    ; cells across, and down
    jr   z,blocked_wide
    inc  a
blocked_wide:
    ld   iyh,a
    ld   a,d
    and  7
    ld   a,2
    jr   z,blocked_high
    inc  a
blocked_high:
    ld   iyl,a
    ld   a,d
    and  0xf8
    ld   l,a
    ld   h,0
    add  hl,hl
    add  hl,hl
    ld   a,e
    rrca
    rrca
    rrca
    and  31
    or   l
    ld   l,a
    ld   de,0x7680              ; state
    add  hl,de
blocked_row:
    ld   d,h
    ld   e,l
    ld   b,iyh
blocked_cell:
    ld   a,(hl)
    or   a
    jr   z,blocked_on
    cp   2                      ; SOLID
    jr   z,blocked_yes
    cp   1                      ; KEEP: him, but no creature
    jr   nz,blocked_on
    ld   a,c
    or   a
    jr   nz,blocked_yes
blocked_on:
    inc  hl
    djnz blocked_cell
    ld   hl,32
    add  hl,de
    dec  iyl
    jr   nz,blocked_row
blocked_no:
    ld   l,0
    ret
blocked_yes:
    ld   l,1
    ret
__endasm;
}

static void show_hearts(void) {
    uint8_t i;
    for (i = 0; i < most; i++) panel_char(1 + i, 21, i < hearts ? CH_HEART : CH_HEART_OUT);
    for (i = 0; i < 3; i++) panel_char(6 + i, 21, i < lives ? CH_HELM : 0);
}
static void show_score(void) {
    uint16_t v = score;
    uint8_t i, d;
    for (i = 6; i; i--) { d = v % 10; v /= 10; panel_char(24 + i, 21, DIGIT_CHARS[d]); }
}
static void show_crown(void) {
    uint8_t i;
    for (i = 0; i < 4; i++) {
        if (!(pieces & (1 << i))) continue;
        panel_char(14 + i, 21, CROWN_CHARS[i << 1]);
        panel_char(14 + i, 22, CROWN_CHARS[(i << 1) + 1]);
    }
}

/* The name of the room, let into the panel's top edge; and the bottom line. */
static void show_title(uint8_t row) {
    uint8_t i;
    for (i = 0; i < COLUMNS; i++) panel_char(6 + i, row, title[i]);
}
/* The gods think better of him. */
static void please(void) { if (flag[F_FAVOUR] < 5) flag[F_FAVOUR]++; }

static void line(uint8_t n, uint8_t row) { far_copy(title, FAR_NAMES + (uint16_t)n * COLUMNS, COLUMNS); show_title(row); }
static void say(uint8_t n) { line(ROOM_COUNT + n, 23); }

/* What to do next is the first goal that waits for nothing and is not done. The
 * arrows for the way there go up whatever the line between them is saying. */
static void find_goal(void) {
    const uint8_t *g = goals;
    uint8_t c;
    for (goal = 0; !flag[g[0]] || flag[g[1]] || flag[g[2]]; goal++) g += 4;
    c = CH_ARROW + here[g[3]];
    panel_char(5, 23, c); panel_char(26, 23, c);
}

/* --- progress ------------------------------------------------------------
 * Kept at every door and whenever anything is gained, in `saved`, which a new
 * game does not clear. It is also drawn, black on black, in the bottom corners
 * of the screen: that is how the web page gets hold of it (lib/barrowkeepSave.ts),
 * and the page puts it back into the snapshot the next time.
 */
#define SAVE_BYTES 80
#define SAVE_FLAGS 14
static void show_saved(void) {
    uint8_t i, c, y;
    const uint8_t *from = saved;
    uint8_t *to;
    for (i = 0; i < 10; i++) {
        c = i < 5 ? i : i + 22;
        to = SCR(c, 23);
        for (y = 0; y < 8; y++) { *to = *from; from++; to += 256; }
    }
}
static uint8_t save_sum(void) {
    uint8_t i, n = 0;
    for (i = 0; i < SAVE_BYTES; i++) if (i != 13) n += saved[i];
    return n ^ 0xa5;
}
static uint8_t can_go_on(void) {
    return saved[0] == 'B' && saved[1] == 'K' && saved[2] == SAVE_SIGN_LO && saved[3] == SAVE_SIGN_HI && saved[9] && saved[13] == save_sum();
}
static void write_down(void) {
    saved[0] = 'B'; saved[1] = 'K';
    saved[2] = SAVE_SIGN_LO; saved[3] = SAVE_SIGN_HI;
    saved[4] = room_id; saved[5] = entry_x; saved[6] = entry_y;
    saved[7] = hearts; saved[8] = most; saved[9] = lives;
    saved[10] = (uint8_t)score; saved[11] = score >> 8;
    saved[12] = king_hp;
    memcpy(saved + SAVE_FLAGS, flag, 64);
}
static void seal(void) { saved[13] = save_sum(); show_saved(); }
static void keep(void) { write_down(); seal(); }

/* So much more gold, or less, beside the crown; and whether it will pay for anything. */
static void gain_gold(int8_t n) {
    uint8_t g = flag[F_GOLD] + n, tens = 0;
    if (g > 99) g = 99;
    flag[F_GOLD] = g;
    flag[F_RICH] = g >= PRICE;
    while (g > 9) { g -= 10; tens++; }
    panel_char(19, 21, CH_COIN);
    panel_char(20, 21, DIGIT_CHARS[tens]);
    panel_char(21, 21, DIGIT_CHARS[g]);
}
/* Below the hearts: what he carries, the favour he has with the gods, and his powers. */
static void show_bag(void) {
    uint8_t i, k = 1, c;
    for (i = 0; i < ITEM_COUNT; i++) {
        c = ITEM_FLAG[i];
        if (!flag[c]) continue;
        c = ITEM_SPENT[i];
        if (flag[c] || k > 11) continue;
        c = 2 + (i << 1);
        panel_char(k, 22, PRIZE_CHARS[c]); k++;
        panel_char(k, 22, PRIZE_CHARS[c + 1]); k++;
    }
    for (; k < 13; k++) panel_char(k, 22, 0);
    gain_gold(0);
    for (i = 0; i < 5; i++) panel_char(19 + i, 22, i < flag[F_FAVOUR] ? CH_FAVOUR : 0);
    for (i = 0; i < 4; i++) panel_char(26 + i, 22, flag[F_BLADE + i] ? BADGES[i] : 0);
    spot = 254;                                  /* something has happened: is there something else to do? */
    keep();
}

/* Someone speaks, over the wall at the top of the room, and the world waits for 0. */
static void talk(uint8_t n) {
    uint8_t cx, cy, k = 0;
    n--;
    if (n < SPEECH_BREAK) bank_copy(SPEECH_BANK, speech, FAR_SPEECH + (uint16_t)n * (SPEECH_WIDE * SPEECH_HIGH), SPEECH_WIDE * SPEECH_HIGH);
    else { n -= SPEECH_BREAK; bank_copy(SPEECH_BANK_2, speech, FAR_SPEECH_2 + (uint16_t)n * (SPEECH_WIDE * SPEECH_HIGH), SPEECH_WIDE * SPEECH_HIGH); }
    for (cx = 0; cx < 32; cx++) { panel_char(cx, 0, CH_RULE); panel_char(cx, 5, CH_RULE); }
    for (cy = 1; cy < 5; cy++) {
        panel_char(0, cy, 0); panel_char(31, cy, 0);
        for (cx = 1; cx < 31; cx++) { panel_char(cx, cy, speech[k]); k++; }
        if (sfx_left == 0) sfx_request = SFX_TALK;   /* a mutter to each line */
        intrinsic_halt();
    }
    say(SAY_ON);
    while (read_keys() & (FIRE | SWORD)) intrinsic_halt();
    while (!(read_keys() & (FIRE | SWORD))) intrinsic_halt();
    spot = 254;                                  /* near_spots() puts the line back */
    unsay();
    if (boon) say(boon - 1);
    fire_held = FIRE | SWORD; grace = 25;
    talked = 1;                                  /* the clock ran on: play() starts it afresh */
}

/* The bars of row 4 + r are gone; the spikes are now one row up. */
static void lift_row(uint8_t r, uint8_t show) {
    uint8_t cx, x1 = GATE_X1[r];
    for (cx = GATE_X0[r]; cx <= x1; cx++) { clean_char(cx, 4 + r, 0); if (show) stage_cell(cx, 4 + r); }
    if (r == 0) return;
    r--;
    x1 = GATE_X1[r];
    for (cx = GATE_X0[r]; cx <= x1; cx++) { clean_char(cx, 4 + r, CH_SPIKE); if (show) stage_cell(cx, 4 + r); }
}
static void clear_gateway(void) {
    uint8_t cx, cy;
    for (cy = 4; cy < 8; cy++) for (cx = 12; cx < 20; cx++) state[CELL(cx, cy)] = KEEP;
}

/* The two outdoor quarters of the crown are bits 1 and 2: both open the gate. */
static void work_gate(void) {
    if (room_id != ROOM_BARBICAN_ID || gate_open || (pieces & 3) != 3) return;
    if (gate_wait) { gate_wait--; return; }
    gate_wait = 9;
    if (gate_row == 4) sfx_request = SFX_GATE;
    gate_row--;
    lift_row(gate_row, 1);
    if (gate_row == 0) { gate_open = 1; flag[F_GATE] = 1; clear_gateway(); spot = 254; }
}

/* Two cells of the room are kept while something lies on them to be picked up. */
static uint8_t under[18], laid;
static uint8_t purse_bit(void) { uint8_t n = ROOM_PRIZE_FLAG & 7, b = 1; for (; n; n--) b <<= 1; return b; }
static uint8_t prize_here(void) {
    uint8_t n;
    if (ROOM_PRIZE == GOLD_PRIZE) { n = F_PURSE1 + (ROOM_PRIZE_FLAG >> 3); return !(flag[n] & purse_bit()); }
    return ROOM_PRIZE && !flag[ROOM_PRIZE_FLAG] && (ROOM_PRIZE_WHEN == 0 || flag[ROOM_PRIZE_WHEN]);
}
static void lay_prize(uint8_t show) {
    uint8_t cx = ROOM_PRIZE_CX, cy = ROOM_PRIZE_CY, i, y, n = 0, c = 0;
    const uint8_t *from;
    if (ROOM_PRIZE > 4) c = (ROOM_PRIZE - 4) << 1;       /* the crown's quarters look alike */
    for (i = 0; i < 2; i++) {
        from = CLEAN(cx + i, cy);
        for (y = 0; y < 8; y++) { under[n] = from[(uint16_t)y << 5]; n++; }
        under[n] = clean_attr[CELL(cx + i, cy)]; n++;
        clean_char(cx + i, cy, PRIZE_CHARS[c + i]);
        state[CELL(cx + i, cy)] = PRIZE;
        if (show) stage_cell(cx + i, cy);
    }
    laid = 1;
}
static void take_prize(void) {
    uint8_t cx = ROOM_PRIZE_CX, cy = ROOM_PRIZE_CY, feet = hero_y + 8, i, y, n = 0;
    uint8_t *to;
    if (!laid) { if (prize_here()) lay_prize(1); return; }     /* something has just brought it to light */
    if (apart(hero_x, cx << 3) >= 14 || feet > (cy << 3) + 7 || feet + 16 <= (cy << 3)) return;
    laid = 0;
    if (ROOM_PRIZE == GOLD_PRIZE) { i = F_PURSE1 + (ROOM_PRIZE_FLAG >> 3); flag[i] |= purse_bit(); }
    else flag[ROOM_PRIZE_FLAG] = 1;
    for (i = 0; i < 2; i++) {
        to = CLEAN(cx + i, cy);
        for (y = 0; y < 8; y++) { to[(uint16_t)y << 5] = under[n]; n++; }
        clean_attr[CELL(cx + i, cy)] = under[n]; n++;
        state[CELL(cx + i, cy)] = room_id == ROOM_KINGS_ID ? KEEP : FLOOR;
        stage_cell(cx + i, cy);
    }
    if (ROOM_PRIZE == GOLD_PRIZE) {
        score += 50; show_score();
        sfx_request = SFX_COIN;
        gain_gold(PILE);
        keep();
        return;
    }
    score += 500; show_score();
    sfx_request = SFX_TAKE;
    if (ROOM_PRIZE < 5) {
        pieces |= 1 << (ROOM_PRIZE - 1);
        please();
        hearts = most;                           /* and it makes him whole */
        if (pieces == 15 && lives < 3) lives++;
        show_hearts();
        show_crown();
        if (pieces == 15) talk(LINE_CROWN_WHOLE);
    }
    show_bag();
}

/* The heart of the castle: the whole crown, brought before the throne. */
static uint8_t at_heart(void) {
    return flag[F_KING] && room_id == ROOM_HIGHSEAT_ID && hero_y + 8 <= 52 && hero_x >= 108 && hero_x <= 132;
}
static void crown_him(void) {
    uint8_t i, n;
    z80_outp(0xfe, 0);
    for (i = 0; i < 4; i++) {                    /* a quarter at a time, over the empty chair */
        sfx_request = SFX_TAKE;
        clean_char(14 + i, 2, CROWN_CHARS[i << 1]); stage_cell(14 + i, 2);
        clean_char(14 + i, 3, CROWN_CHARS[(i << 1) + 1]); stage_cell(14 + i, 3);
        show_now();
        for (n = 0; n < 30; n++) intrinsic_halt();
    }
    score += 5000; show_score();
    say(SAY_WHOLE);
    song_request = TUNE_TITLE;
    for (n = 0; n < 150; n++) intrinsic_halt();
    while (read_keys() & (FIRE | SWORD)) intrinsic_halt();
    while (!(read_keys() & (FIRE | SWORD))) intrinsic_halt();
}

/* --- shrine-flames ------------------------------------------------------
 * A lit brazier does something to whoever touches it, for good or ill, and is
 * then cold. As he goes from room to room others catch and gutter.
 */

static void lay_flame(const uint8_t *chars, uint8_t n, uint8_t show) {
    uint8_t cx = ROOM_FLAME_CX, cy = ROOM_FLAME_CY, i, x, y;
    for (i = 0; i < n; i++) {
        x = cx + (i & 1); y = cy + (i >> 1);
        clean_char(x, y, chars[i]);
        if (show) stage_cell(x, y);
    }
}
static void work_flame(void) {
    uint8_t cx = ROOM_FLAME_CX, n;
    if (flash) { flash--; if (flash == 0) z80_outp(0xfe, 0); }
    if (boon) { boon_left--; if (boon_left == 0) { boon = 0; spot = 254; } }     /* near_spots() puts the line back */
    if (cx == 0 || !flame_lit[room_id]) return;
    n = loops & 15;
    if (n == 0) lay_flame(FLAME_LIT, 4, 1);
    else if (n == 8) lay_flame(FLAME_ALT, 4, 1);
    if (boon || apart(hero_x, cx << 3) > 18 || apart(hero_y + 8, (ROOM_FLAME_CY + 1) << 3) > 18) return;
    n = rnd() & 7;
    boon = FLAME_ROLL[n];
    boon_left = BOON_STEPS[boon];
    flame_lit[room_id] = 0;
    lay_flame(FLAME_COLD, 6, 1);
    sfx_request = boon < TURNED ? SFX_BOON : SFX_BANE;
    flash = 3; n = BOON_INK[boon]; z80_outp(0xfe, n);
    say(boon - 1);
    n = 1 << boon;
    if (!(told_flame & n)) { told_flame |= n; tell = LINE_SWIFT - SWIFT + boon; }      /* the first of each kind explains itself */
}

/* --- creatures ----------------------------------------------------------
 * Traffic, not hunters. A boar ambles, a hound or wolf runs and rests, a guard
 * walks a long beat, bones shamble after noise, and crow and bat cross
 * everything on the slant. Which one he meets is drawn afresh each time.
 */

/* --- magic --------------------------------------------------------------
 * One bolt at a time, his or a sorcerer's. It has the stalker's place in the
 * drawing, so the two are never about at once. A blade swung in its face sends
 * it back where it came from, and that is how a sorcerer is beaten.
 */
#define EMBER  0    /* burns */
#define RIME   1    /* freezes him where he stands */
#define MIRROR 2    /* turns left to right */
#define HOLLOW 3    /* puts him back at the door */
#define SHINE  4    /* the light in his own sword */
#define THEIRS 1
#define HIS    2
uint8_t bolt, bolt_x, bolt_y, bolt_dir, bolt_spell, foe_spell, foe_cast;

static uint8_t toward(uint8_t x, uint8_t y) {       /* the way he lies from there */
    uint8_t feet = hero_y + 8;
    if (apart(x, hero_x) >= apart(y, feet)) return x > hero_x ? LEFT : RIGHT;
    return y > feet ? UP : DOWN;
}
static void loose(uint8_t whose, uint8_t spell, uint8_t x, uint8_t y, uint8_t dir) {
    bolt = whose; bolt_spell = spell; bolt_x = x; bolt_y = y + 2; bolt_dir = dir;
    sfx_request = spell == SHINE ? SFX_LIGHT : SFX_EMBER + spell;
}

/* --- the Barrow King ----------------------------------------------------
 * He paces after his man, gathers himself, and charges in a straight line until
 * a wall stops him. Only while he reels from that can he be hurt. Once half
 * beaten he throws fire as well. His feet are 32 wide, from foe_x.
 */
#define PACES   0
#define GATHERS 1
#define CHARGES 2
#define REELS   3
static uint8_t king_waits(void) { return room_id == ROOM_HIGHSEAT_ID && pieces == 15 && !flag[F_KING]; }
static void show_king(void) {
    uint8_t i;
    for (i = 0; i < COLUMNS; i++) title[i] = i >= 6 && i < 6 + king_hp ? CH_SKULL : 0;
    show_title(23);
}

/* Somewhere on open floor, well away from where he has just come in. */
static void place_foe(void) {
    uint8_t n, x, y, feet = hero_y + 8;
    foe_purse = 2;
    foe_step = 0; foe_stun = 0; foe_gone = 0; foe_left = 1; foe_cast = 40; bolt = 0;
    if (king_waits()) {
        foe_kind = KING; foe_x = 112; foe_y = 64;
        king_does = PACES; king_left = 60; king_safe = 0;
        show_king();
        return;
    }
    if (ROOM_GUARD && (KING + ROOM_GUARD != OGRE || !flag[F_OGRE])) {
        foe_kind = KING + ROOM_GUARD; foe_x = ROOM_GUARD_X; foe_y = ROOM_GUARD_Y;
        king_does = 0; king_left = 25; foe_left = foe_kind != RIDER;
        return;
    }
    n = rnd();
    foe_spell = (n >> 2) & 3;
    foe_kind = ROSTER[(uint8_t)(ROOM_REGION << 2) + (n & 3)];
    n = ROOM_FOE;
    if (n) {                                     /* someone lives here, until he is beaten */
        x = (n & 15) - 1; y = n >> 4;
        if (!flag[x == MAGE ? F_EMBER + y : F_REST]) { foe_kind = x; foe_spell = y; }
    }
    foe_dir = foe_kind < CROW ? LEFT : LEFT | UP;
    for (n = 40; n; n--) {
        x = rnd() & 0xf0;
        y = rnd() & 0x70;
        y += 48;
        if (y > 144 || (uint16_t)apart(x, hero_x) + apart(y, feet) < 80) continue;
        if (foe_kind < CROW && blocked(x, y, 1)) continue;
        foe_x = x; foe_y = y;
        return;
    }
    foe_kind = CROW; foe_dir = LEFT | UP;        /* nowhere to stand: something with wings */
    foe_x = hero_x < 128 ? 240 : 0; foe_y = 96;
}

static uint8_t move_foe(uint8_t dir, uint8_t by) {
    uint8_t nx = foe_x, ny = foe_y;
    if (dir & LEFT)  { if (nx < by) return 0; nx -= by; }
    if (dir & RIGHT) { if (nx > (uint8_t)(240 - by)) return 0; nx += by; }
    if (dir & UP)    { if (ny < (uint8_t)(48 + by)) return 0; ny -= by; }
    if (dir & DOWN)  { if (ny > (uint8_t)(144 - by)) return 0; ny += by; }
    if (foe_kind < CROW && blocked(nx, ny, 1)) return 0;
    foe_x = nx; foe_y = ny;
    return 1;
}

static void walk_king(void) {
    uint8_t feet = hero_y + 8, n = king_does == CHARGES ? 6 : 2, dir = foe_dir;
    if (king_safe) king_safe--;
    foe_step++;
    if (king_does == PACES) {
        if (foe_step % 3 == 0) return;
        dir = (foe_x + 8 < hero_x ? RIGHT : foe_x > hero_x ? LEFT : 0) | (foe_y < feet ? DOWN : foe_y > feet ? UP : 0);
        if (dir & (LEFT | RIGHT)) foe_left = dir & LEFT;
        if (king_hp < 5 && !bolt && (foe_step & 31) == 1) loose(THEIRS, EMBER, foe_x + 8, foe_y, toward(foe_x + 8, foe_y));
    }
    king_left--;
    if (king_left == 0) {
        king_does++;
        if (king_does == GATHERS) { king_left = 24; foe_dir = toward(foe_x + 8, foe_y); foe_left = foe_dir != RIGHT; sfx_request = SFX_WIND; }
        else if (king_does == CHARGES) king_left = 255;
        else { king_does = PACES; n = rnd(); king_left = 30 + (n & 31); }
        return;
    }
    if (king_does == GATHERS || king_does == REELS) return;
    n = king_does == CHARGES ? 6 : 2;
    if (((dir & LEFT) && foe_x < 16 + n) || ((dir & RIGHT) && foe_x > 208 - n) || ((dir & UP) && foe_y < 48 + n) || ((dir & DOWN) && foe_y > 128 - n)) {
        if (king_does == CHARGES) { king_does = REELS; king_left = 62; sfx_request = SFX_THUD; flash = 3; z80_outp(0xfe, 7); }
        return;
    }
    if (dir & LEFT) foe_x -= n; else if (dir & RIGHT) foe_x += n;
    if (dir & UP) foe_y -= n; else if (dir & DOWN) foe_y += n;
}

/* A giant tramps down and up, a rider rides out and back, both with a rest at each end;
 * a worm is under the floor, then the ground moves, then it is out. */
#define UNDER 0
#define STIRS 1
#define OUT   2
static void walk_guard(void) {
    uint8_t *at = foe_kind == GIANT ? &foe_y : &foe_x, near = foe_kind == GIANT ? ROOM_GUARD_Y : ROOM_GUARD_X, n, p;
    foe_step++;
    if (foe_kind == OGRE) return;
    if (king_left) { king_left--; if (king_left || foe_kind != WORM) return; }
    if (foe_kind == WORM) {
        king_does++;
        if (king_does == STIRS) { king_left = 16; sfx_request = SFX_RUMBLE; }
        else if (king_does == OUT) { king_left = 40; sfx_request = SFX_STOMP; }
        else { king_does = UNDER; king_left = 30; }
        return;
    }
    n = foe_kind == RIDER && (foe_step & 1) ? 2 : 4;
    p = *at;
    if (king_does == 0) { p += n; if (p >= ROOM_GUARD_TO) { p = ROOM_GUARD_TO; king_does = 1; king_left = 12; } }
    else if (p < near + n) { p = near; king_does = 0; king_left = 12; }
    else p -= n;
    *at = p;
    if (foe_kind == RIDER) foe_left = king_does;
    if (king_left || (foe_step & 15) == 0) sfx_request = SFX_STOMP;
}
/* Is he where it is? */
static uint8_t caught(void) {
    if (foe_gone || foe_kind < GIANT || foe_kind == OGRE || (foe_kind == WORM && king_does != OUT) || boon == WARD || boon == BLIND) return 0;
    return apart(foe_x + 8, hero_x) < 20 && apart(foe_y, hero_y + 8) < 18;
}

/* --- company -------------------------------------------------------------
 * Wren opens locks for gold and Bran fights for the asking. One of them at a
 * time comes with him, over the ground he has just walked, so he is never in
 * a wall. Neither will go near a great one, nor before the throne: he is not
 * there for that room, and is again in the next. The stalker keeps away from two.
 */
static void fill_trail(void) {
    uint8_t i;
    for (i = 0; i < 8; i++) { trail_x[i] = hero_x; trail_y[i] = hero_y + 8; }
}
/* He has been put somewhere else, and his friend with him. */
static void bring_pal(void) {
    if (pal == 0 || pal_does != COMES) return;
    fill_trail(); pal_x = hero_x; pal_y = hero_y + 8;
}
static uint8_t nearer(uint8_t from, uint8_t to) {      /* at a run, no more */
    if (from < to) return to - from > 6 ? from + 6 : to;
    return from - to > 6 ? from - 6 : to;
}
static void find_pal(void) {
    job = 0; pal_step = 0; pal_left = 1;
    fill_trail();
    pal = flag[F_WITH_WREN] ? WREN : flag[F_WITH_BRAN] ? BRAN : 0;
    if (pal) {
        if (!foe_gone && foe_kind >= KING && foe_kind != OGRE) pal = 0;
        pal_does = COMES; pal_x = hero_x; pal_y = hero_y + 8;
        return;
    }
    if (ROOM_FRIEND == 0) return;
    pal = ROOM_FRIEND; pal_does = WAITS;
    pal_x = ROOM_FRIEND_X; pal_y = ROOM_FRIEND_Y;
}
static void job_done(void) {
    flag[job] = 1;
    flag[F_WITH_WREN] = 0; flag[F_WITH_BRAN] = 0;
    sfx_request = job_sound;
    if (job == F_OGRE) { foe_gone = 255; score += 1000; show_score(); }
    job = 0; pal_does = LEAVES; pal_left = 0;
    show_bag();
    talk(job_say);
    enter_room(); redrawn = 1;
}
static void walk_pal(void) {
    uint8_t x = pal_x, y = pal_y, n;
    if (pal == 0) return;
    if (pal_does == WAITS) { pal_left = hero_x < pal_x; return; }
    if (pal_does == COMES) {
        n = trail_at & 7;
        if (trail_x[n] != hero_x || trail_y[n] != hero_y + 8) {
            trail_at++;
            n = trail_at & 7; trail_x[n] = hero_x; trail_y[n] = hero_y + 8;
            n = (n + 1) & 7; x = nearer(x, trail_x[n]); y = nearer(y, trail_y[n]);
        }
        if (pal == BRAN && !foe_gone && foe_kind < CROW && foe_kind != MAGE && !foe_stun && apart(foe_x, x) < 14 && apart(foe_y, y) < 14) {
            foe_stun = 34; foe_knock = foe_x < x ? LEFT : RIGHT;      /* he clears the road as he goes */
            sfx_request = SFX_HIT;
        }
    } else if (pal_does == GOES) {
        n = 0;
        if (x + 3 < to_x) x += 4; else if (x > to_x + 3) x -= 4; else n++;
        if (y + 3 < to_y) y += 4; else if (y > to_y + 3) y -= 4; else n++;
        if (n == 2) { pal_does = WORKS; pal_time = 60; pal_left = to_x > spots[spot]; }
    } else if (pal_does == WORKS) {
        pal_time--;
        pal_step = pal_time << 1;
        if ((pal_time & 15) == 8) sfx_request = pal == BRAN ? SFX_CLANG : SFX_COIN;
        if (pal_time == 0) job_done();
        return;
    } else {                                     /* along the lane and away */
        if (x > 232) { pal = 0; return; }
        x += 4;
    }
    if (x != pal_x || y != pal_y) {
        pal_step += 2;
        if (x < pal_x) pal_left = 1; else if (x > pal_x) pal_left = 0;
        pal_x = x; pal_y = y;
    }
}

static void walk_foe(void) {
    uint8_t luck;
    if (foe_gone) {
        if (foe_gone != 255) { foe_gone--; if (foe_gone == 0) place_foe(); }
        return;
    }
    if (foe_kind >= KING) { if (boon != BLIND) { if (foe_kind == KING) walk_king(); else walk_guard(); } return; }
    if (foe_stun) {
        foe_stun--;
        if (foe_stun > 24) move_foe(foe_knock, 4);
        return;
    }
    if (boon == BLIND) return;
    foe_step++;
    if (foe_kind >= CROW) {
        if (!move_foe(foe_dir & (LEFT | RIGHT), 2)) foe_dir ^= LEFT | RIGHT;
        if ((foe_step & 1) && !move_foe(foe_dir & (UP | DOWN), 2)) foe_dir ^= UP | DOWN;
        foe_left = foe_dir & LEFT;
        return;
    }
    if (foe_kind == MAGE && !bolt && stalk != HERE) {
        foe_cast--;
        if (foe_cast == 0) {
            luck = rnd();
            foe_cast = 45 + (luck & 31);
            luck = toward(foe_x, foe_y);
            foe_left = luck != RIGHT;
            loose(THEIRS, foe_spell, foe_x, foe_y, luck);
            return;
        }
    }
    if (foe_kind == HOUND || foe_kind == WOLF) { if ((foe_step & 63) > 40) return; }
    else if (foe_step & 1) return;               /* a quarter of the hero's pace */
    luck = rnd();
    if ((luck & (foe_kind == GUARD ? 255 : 63)) == 0 || !move_foe(foe_dir, 2)) {
        luck = rnd();
        foe_dir = 1 << (luck & 3);
        if (foe_kind == GUARD && (luck & 12)) foe_dir = luck & 1 ? LEFT : RIGHT;
        if (foe_kind == BONES && (luck & 4)) foe_dir = luck & 8 ? (hero_x < foe_x ? LEFT : RIGHT) : (hero_y + 8 < foe_y ? UP : DOWN);
        if (foe_dir == LEFT) foe_left = 1;
        if (foe_dir == RIGHT) foe_left = 0;
    }
}

/* --- the stalker -------------------------------------------------------- */
#define HUNT_STEPS 375
static void stalker_goes(void) {
    if (stalk != AWAY) song_request = tune_left == tune_here ? TUNE_RESUME : tune_here;
    stalk = AWAY;
    stalk_wait = rnd();
    stalk_wait = 500 + (stalk_wait << 2);        /* 20 to 60 seconds of peace */
    if (flag[F_VEIL]) stalk_wait <<= 1;
}
static void walk_stalker(void) {
    uint8_t feet = hero_y + 8, n;
    if (stalk != HERE) {
        if (bolt || (stalk_wait == 1 && (pal || (!foe_gone && (foe_kind == MAGE || foe_kind >= KING))))) return;
        stalk_wait--;
        if (stalk_wait) return;
        if (stalk == AWAY) {                     /* from the far side, through the wall */
            stalk_hunt = HUNT_STEPS;
            stalk_x = hero_x < 128 ? 240 : 0;
            stalk_y = rnd() & 0x60;
            stalk_y += 48;
            song_request = TUNE_STALKER;
            tune_left = tune_here;
        } else {                                 /* by the way he came */
            stalk_x = entry_x; stalk_y = entry_y + 8;
        }
        stalk = HERE;
        stalk_rise = 25;                         /* a second to see it by, before it can hurt */
        return;
    }
    stalk_hunt--;
    if (stalk_hunt == 0) { stalker_goes(); return; }
    stalk_step++;
    if (stalk_rise) { stalk_rise--; return; }
    if (boon == BLIND || stalk_step % 3 == 0) return;        /* two thirds of the hero's pace */
    for (n = HERO_PACES; n; n--) {
        if (stalk_x < hero_x) { stalk_x += 2; stalk_left = 0; }
        else if (stalk_x > hero_x) { stalk_x -= 2; stalk_left = 1; }
        if (stalk_y < feet) stalk_y += 2;
        else if (stalk_y > feet) stalk_y -= 2;
    }
}

/* --- coming and going ---------------------------------------------------- */
static void look_up_room(void) {
    far_copy(here, FAR_ROOMS + (uint16_t)room_id * HERE_BYTES, HERE_BYTES);
    if (ROOM_SPOT_COUNT) far_copy(spots, FAR_SPOTS + ((uint16_t)ROOM_SPOTS << 3), ROOM_SPOT_COUNT << 3);
    spot = 254;
}
static void enter_room(void) {
    uint8_t cy, i;
    build_room();
    if (room_id == ROOM_BARBICAN_ID) {
        for (i = 0; i < 2; i++) if (pieces & (1 << i)) {        /* sockets over the arch */
            clean_char(15 + i, 0, CROWN_CHARS[i << 1]);
            clean_char(15 + i, 1, CROWN_CHARS[(i << 1) + 1]);
        }
        if (gate_open) { for (i = 4; i; i--) lift_row(i - 1, 0); clear_gateway(); }
        gate_row = 4; gate_wait = 25;
    }
    laid = 0;
    if (prize_here()) lay_prize(0);
    if (ROOM_FLAME_CX && !flame_lit[room_id]) lay_flame(FLAME_COLD, 6, 0);

    flick();
    line(room_id, 20);
    intrinsic_halt();
    memcpy(ATTRS, clean_attr, 32 * PLAY_ROWS);
    grace = 25;
}

static void draw_panel(void) {
    uint8_t cx, cy;
    far_copy(clean, FAR_PANEL, 128);
    for (cy = 0; cy < 4; cy++) for (cx = 0; cx < 32; cx++) panel_char(cx, PLAY_ROWS + cy, clean[CELL(cx, cy)]);
    show_hearts(); show_score(); show_crown(); show_bag();
}

static uint8_t tune_of_here(void) { return king_waits() ? TUNE_KING : ROOM_REGION < 2 ? TUNE_GROUNDS : TUNE_CASTLE; }

/* Leave by a side: 0 north, 1 south, 2 west, 3 east. Come in at the matching
 * side of the next room, at the nearest open floor to where he left. */
static uint8_t cross_to(uint8_t way) {
    uint8_t to = here[way], x = hero_x, feet = hero_y + 8, d, at;
    if (to == 255) return 0;
    if (stalk == HERE) {                         /* it will take as long to reach the door as it is far from it */
        d = apart(stalk_x, x); at = apart(stalk_y, feet);
        if (at > d) d = at;
        stalk = FOLLOWS;
        stalk_wait = 20 + d - (d >> 2);
    }
    room_id = to & 127;
    look_up_room();
    if (way == 2) x = 240;
    else if (way == 3) x = 0;
    else if (way == 1 || (to & 128)) feet = ROOM_NORTH;
    else feet = 144;
    d = rnd() & 127;                             /* somewhere, a brazier catches or gutters */
    if (d < ROOM_COUNT && d != room_id) flame_lit[d] ^= 1;
    enter_room();
    at = tune_of_here();
    if (at != tune_here) { tune_here = at; if (stalk == AWAY) song_request = at; }
    at = way < 2 ? x : feet;
    for (d = 0; d < 242; d += 2) {
        if (way < 2) {
            if (d <= 240 - at && !blocked(at + d, feet, 0)) { x = at + d; break; }
            if (d <= at && !blocked(at - d, feet, 0)) { x = at - d; break; }
        } else {
            if (d <= 144 - at && !blocked(x, at + d, 0)) { feet = at + d; break; }
            if (d + 8 <= at && !blocked(x, at - d, 0)) { feet = at - d; break; }
        }
    }
    hero_x = x; hero_y = feet - 8;
    entry_x = hero_x; entry_y = hero_y;
    swing = 0;
    place_foe();
    find_pal();
    keep();
    return 1;
}

/* Returns 1 if he has gone through to another room. */
static uint8_t walk_hero(uint8_t k) {
    uint8_t feet = hero_y + 8;
    if (k & LEFT) {
        hero_left = 1;
        if (hero_x == 0) { if (cross_to(2)) return 1; }
        else if (!blocked(hero_x - 2, feet, 0)) hero_x -= 2;
    } else if (k & RIGHT) {
        hero_left = 0;
        if (hero_x == 240) { if (cross_to(3)) return 1; }
        else if (!blocked(hero_x + 2, feet, 0)) hero_x += 2;
    }
    if (k & UP) {
        if (feet <= ROOM_NORTH) { if (cross_to(0)) return 1; }
        else if (!blocked(hero_x, feet - 2, 0)) hero_y -= 2;
    } else if (k & DOWN) {
        if (feet >= 144) { if (cross_to(1)) return 1; }
        else if (!blocked(hero_x, feet + 2, 0)) hero_y += 2;
    }
    if (k & (LEFT | RIGHT | UP | DOWN)) hero_step++; else hero_step = 0;
    return 0;
}

static void harm(void) {
    if (hurt) return;
    hurt = 50;
    hearts--;
    sfx_request = SFX_HURT;
    if (hearts == 0) {
        lives--; hearts = most;
        if (lives) { hero_x = entry_x; hero_y = entry_y; swing = 0; hurt = 0; grace = 50; bring_pal(); }
        stalker_goes();                          /* or it would be stood where he comes back */
    }
    show_hearts();
}

/* Something has struck what is in the room: his blade, or a bolt. */
static void strike(uint8_t dir, uint8_t magic) {
    if (foe_kind > KING) { sfx_request = SFX_CLANG; return; }      /* it does not so much as look round */
    if (foe_kind == KING) {
        if (king_does != REELS || king_safe) { sfx_request = SFX_CLANG; return; }
        king_hp--; king_safe = 14;
        sfx_request = SFX_WOUND;
        score += 100; show_score();
        show_king();
        if (king_hp) return;
        flag[F_KING] = 1; foe_gone = 255; bolt = 0;
        sfx_request = SFX_FALL;
        score += 3000; show_score();
        keep();
        song_request = tune_here = TUNE_CASTLE;
        king_fell = 1;
        return;
    }
    if (foe_kind == BONES) {                     /* iron goes through the dead */
        if (!flag[F_BLADE]) { sfx_request = SFX_PASS; if (!told_iron) { told_iron = 1; talk(LINE_IRON); } return; }
        foe_gone = 255;
        sfx_request = SFX_LAID;
        score += 50; show_score();
        if (ROOM_FOE == BONES + 1 && !flag[F_REST]) {
            foe_gone = 60;                       /* there are more where that came from */
            flag[F_DEAD]++;
            if (flag[F_DEAD] == 5) { flag[F_REST] = 1; foe_gone = 255; please(); show_bag(); sfx_request = SFX_THUNDER; talk(LINE_DEAD_REST); }
        }
        return;
    }
    if (foe_kind == MAGE && magic) {
        foe_gone = 255;
        sfx_request = SFX_BANISH;
        gain_gold(ROOM_FOE == ((foe_spell << 4) | (MAGE + 1)) ? PRICE : PILE);
        score += 200; show_score();
        please();
        if (ROOM_FOE == ((foe_spell << 4) | (MAGE + 1)) && !flag[F_EMBER + foe_spell]) {      /* in his own lair, not passing through */
            flag[F_EMBER + foe_spell] = 1;
            if (foe_spell == HOLLOW && lives < 3) { lives++; show_hearts(); }      /* the others guard something */
        }
        show_bag();
        return;
    }
    foe_stun = 34;
    foe_knock = dir;
    score += 10; show_score();
    sfx_request = SFX_HIT;
    if (foe_kind == GUARD && foe_purse) { gain_gold(foe_purse); foe_purse = 0; sfx_request = SFX_COIN; }
}

static void fly_bolt(void) {
    uint8_t cx, cy, mx = bolt_x, my = bolt_y + 2, w = foe_kind >= KING;      /* my: against a pair of feet */
    if (!bolt) return;
    if (bolt == HIS) {
        if (!foe_gone && foe_stun == 0 && !(foe_kind == WORM && king_does != OUT) && apart(mx, w ? foe_x + 8 : foe_x) < (w ? 20 : 14) && apart(my, foe_y) < 14) { bolt = 0; strike(bolt_dir, 1); return; }
    } else if (apart(my, hero_y + 8) < 14) {
        cx = apart(mx, hero_x);
        if (swing > 6 && cx < 28 && bolt_dir != (hero_left ? LEFT : RIGHT)) {       /* batted back */
            bolt = HIS;
            bolt_dir = toward(foe_x, foe_y);                /* and always at whoever threw it */
            bolt_dir = bolt_dir & (LEFT | RIGHT) ? bolt_dir ^ (LEFT | RIGHT) : bolt_dir ^ (UP | DOWN);
            sfx_request = SFX_DEFLECT;
        } else if (cx < 11) {
            bolt = 0;
            if (hurt || grace || boon == WARD) return;
            if (bolt_spell == EMBER) { harm(); return; }
            sfx_request = SFX_BANE;
            if (bolt_spell == HOLLOW) { hero_x = entry_x; hero_y = entry_y; grace = 25; bring_pal(); return; }
            if (boon) return;
            boon = bolt_spell == RIME ? ROOTED : TURNED;
            boon_left = BOON_STEPS[boon];
            say(boon - 1);
            return;
        }
    }
    if (((bolt_dir & LEFT) && bolt_x < 4) || ((bolt_dir & RIGHT) && bolt_x > 236) || ((bolt_dir & UP) && bolt_y < 52) || ((bolt_dir & DOWN) && bolt_y > 146)) { bolt = 0; return; }
    if (bolt_dir & LEFT) bolt_x -= 4; else if (bolt_dir & RIGHT) bolt_x += 4;
    else if (bolt_dir & UP) bolt_y -= 4; else bolt_y += 4;
    cx = (uint8_t)(bolt_x + 8) >> 3; cy = (uint8_t)(bolt_y + 4) >> 3;
    if (state[CELL(cx, cy)] == SOLID && w == 0) bolt = 0;
}

static void fight(void) {
    uint8_t feet = hero_y + 8, reach, x = foe_x, w = 26;
    if (foe_kind >= KING) { x += 8; w = 34; }
    if (swing == 11) struck = 0;
    if (caught()) {                              /* whatever else protects him, he does not get past: back to the door */
        if (grace == 0) harm();
        hero_x = entry_x; hero_y = entry_y; swing = 0; grace = 25;
        bring_pal();
        return;
    }
    if (swing > 6 && !struck && !foe_gone && foe_stun == 0 && !(foe_kind == WORM && king_does != OUT) && apart(foe_y, feet) < 16) {
        reach = hero_left ? hero_x - x : x - hero_x;
        if ((hero_left ? hero_x >= x : x >= hero_x) && reach < w) { struck = 1; strike(hero_left ? LEFT : RIGHT, 0); }
    }
    if (hurt) { hurt--; return; }
    if (grace) { grace--; return; }
    if (boon == WARD || boon == BLIND) return;
    if (stalk == HERE && stalk_rise == 0 && apart(stalk_x, hero_x) < 12 && apart(stalk_y, feet) < 12) {
        stalker_goes();                          /* it takes what it came for */
        harm();
    } else if (!foe_gone && foe_kind <= KING && foe_stun == 0 && apart(x, hero_x) < (w == 34 ? 20 : 12) && apart(foe_y, feet) < 12 && (foe_kind != KING || king_does != REELS)) harm();
}

/* --- things that answer --------------------------------------------------
 * Up to three to a room: x, y, wide, high, how, first rule, how many rules.
 * Stand by one and 0 speaks to it instead of swinging; or swing at it; or, if
 * it is fire, touch it. The first rule that fits the flags is what happens.
 */
static void act_on(uint8_t a) {
    uint8_t n = a & 15;
    if (a & 128) flag[F_FAVOUR]--;
    if (a & 64) { please(); score += 1000; show_score(); }
    switch (n) {
        case ACT_HEART: most = 5;                /* falls through: and it is full */
        case ACT_HEAL: hearts = most; break;
        case ACT_LIFE: if (lives < 3) lives++; else score += 1000; break;
        case ACT_CROWS: stalker_goes(); stalk_wait = 4500; break;
        case ACT_SHIELD: if (foe_kind < KING) foe_gone = 255; bolt = 0; boon = WARD; boon_left = 250; flash = 8; z80_outp(0xfe, 7); break;
        case ACT_UNSET: flag[rule[3]] = 0; flag[rule[3] + 1] = 0; break;
        case ACT_DRUNK: boon = TURNED; boon_left = 125; break;
        case ACT_MEAL: gain_gold(-PRICE); hearts = most; break;
        case ACT_HIRE: gain_gold(-PRICE);        /* falls through: and he comes */
        case ACT_FRIEND:                         /* one at a time */
            if (ROOM_FRIEND == WREN) flag[F_WITH_BRAN] = 0; else flag[F_WITH_WREN] = 0;
            pal = ROOM_FRIEND; pal_does = COMES;
            fill_trail();
            stalker_goes();                      /* it does not come for two */
            break;
    }
}
static void use_spot(uint8_t s) {
    uint8_t k, n;
    const uint8_t *from;
    k = spots[s + 5]; n = spots[s + 6];
    from = FAR_RULES + ((uint16_t)k << 3);
    for (; n; n--) {
        far_copy(rule, from, 8);
        from += 8;
        if ((rule[0] && !flag[rule[0]]) || (rule[1] && !flag[rule[1]]) || (rule[2] && flag[rule[2]])) continue;
        k = rule[5] & 15;
        if (k == ACT_WORK) {                     /* not yet: his friend goes and does it */
            if (pal == 0 || pal_does != COMES) return;
            job = rule[3]; job_say = rule[6]; job_sound = rule[7];
            to_x = hero_x > spots[s] ? spots[s] + spots[s + 2] : spots[s] - 16;
            to_y = spots[s + 1] + (spots[s + 3] >> 1) - 8;
            pal_does = GOES;
            return;
        }
        if (k != ACT_UNSET) { if (rule[3]) flag[rule[3]] = 1; if (rule[4]) flag[rule[4]] = 1; }
        act_on(rule[5]);
        n = spots[s + 4];
        if (n == HOW_BURN && rule[0] == 0) harm();
        if (rule[7]) sfx_request = rule[7];
        else if (n == HOW_READ) sfx_request = SFX_READ;
        show_bag(); show_hearts();
        if (rule[6]) talk(rule[6]);
        if (ROOM_SHUT && ROOM_SHUT == rule[3] && k != ACT_UNSET) { enter_room(); redrawn = 1; }
        return;
    }
}
/* k is what has just been pressed. Returns 1 if it has been spent on something other than a swing. */
static uint8_t near_spots(uint8_t k) {
    uint8_t i, s, how, pad, now = 255, feet = hero_y + 8;
    for (i = 0; i < ROOM_SPOT_COUNT; i++) {
        s = i << 3;
        how = spots[s + 4];
        if (how == HOW_USE && (job || flag[ROOM_SHUT])) continue;        /* it is seen to */
        if (how == HOW_TALK && ROOM_FRIEND && (pal != ROOM_FRIEND || pal_does != WAITS)) continue;     /* he is not there */
        pad = how == HOW_HIT ? 26 : how == HOW_BURN ? 18 : how == HOW_USE ? 28 : 20;           /* 16 is a touch */
        if (hero_x + pad <= spots[s] || hero_x >= spots[s] + spots[s + 2] + pad - 16) continue;
        if (feet + pad <= spots[s + 1] || feet >= spots[s + 1] + spots[s + 3] + pad - 16) continue;
        if (how == HOW_BURN) { if (!hurt && !grace) use_spot(s); }
        else if (how == HOW_HIT) { if (swing == 11) use_spot(s); }
        else now = s;
    }
    if (now != spot) {                           /* tell him he can, and stop telling him */
        spot = now;
        find_goal();
        if (boon) ;
        else if (now != 255) say(spots[now + 7]);
        else if (foe_kind == KING && !foe_gone) show_king();
        else say(SAY_GOAL + goal);
    }
    if (now == 255 || swing) return 0;
    if (!(k & (spots[now + 4] == HOW_USE ? FIRE | SWORD : FIRE))) return 0;       /* a sword will do to cut an oak */
    use_spot(now);
    return 1;
}

static void at_start(void) {
    room_id = ROOM_CURTAIN_ID;
    entry_x = START_X; entry_y = START_Y;
}
/* From the beginning, or from where he was. */
static void new_game(void) {
    uint8_t i;
    hearts = most = 4; lives = 3; pieces = 0; score = 0; king_hp = 8;
    boon = 0; flash = 0; bolt = 0; king_fell = 0; told_iron = 0; told_king = 0; told_mage = 0; told_flame = 0; tell = 0; talked = 0; redrawn = 0;
    memset(flag, 0, 64);
    flag[F_ALWAYS] = 1; flag[F_FAVOUR] = 1;
    at_start();
    if (!fresh) {
        room_id = saved[4]; entry_x = saved[5]; entry_y = saved[6];
        hearts = saved[7]; most = saved[8]; lives = saved[9];
        score = saved[10] | ((uint16_t)saved[11] << 8);
        king_hp = saved[12];
        memcpy(flag, saved + SAVE_FLAGS, 64);
        for (i = 0; i < 4; i++) if (flag[F_QUARTER1 + i]) pieces |= 1 << i;
        if (!flag[F_NEWER]) {                    /* begun before there was gold, or an oak, or an ogre: nothing may shut him in */
            flag[F_TREE] = 1; flag[F_ROCKS] = 1; flag[F_GOLD] = PRICE;
            if (flag[F_SILVER]) { flag[F_STRONG] = 1; flag[F_PAID] = 1; }
            if (flag[F_KING] || room_id == ROOM_HIGHSEAT_ID) flag[F_OGRE] = 1;
        }
    }
    flag[F_NEWER] = 1;
    gate_open = flag[F_GATE];
    loops = 0; late = 0; won = 0; fire_held = FIRE | SWORD;
    for (i = 0; i < ROOM_COUNT; i++) flame_lit[i] = (rnd() >> 3) & 1;
    stalk = AWAY; stalker_goes();
    hero_left = 0; hero_step = 0; swing = 0; hurt = 0;
    draw_panel();                                /* first: it borrows the clean room */
    look_up_room();
    enter_room();
    if (blocked(entry_x, entry_y + 8, 0)) { at_start(); look_up_room(); enter_room(); }     /* the room has been rebuilt since */
    hero_x = entry_x; hero_y = entry_y;
    song_request = tune_here = tune_of_here();
    place_foe();
    find_pal();
    if (fresh) talk(LINE_BEGIN);
}
/* Nobody left. What was done stays done: he can go on from the first room with
 * three men and no score. The crown once worn, there is nothing to go on with. */
static void game_over(void) {
    write_down();
    saved[9] = 0;
    if (!won) {
        saved[4] = ROOM_CURTAIN_ID; saved[5] = START_X; saved[6] = START_Y;
        saved[7] = most; saved[9] = 3;
        saved[10] = saved[11] = 0;
    }
    seal();
}

/* P: nothing moves and nothing sounds until it is pressed again. */
static void rest_awhile(void) {
    paused = 1;
    say(SAY_PAUSED);
    while (read_keys() & PAUSE) intrinsic_halt();
    while (!(read_keys() & PAUSE)) intrinsic_halt();
    while (read_keys() & PAUSE) intrinsic_halt();
    paused = 0;
    spot = 254;                                  /* near_spots() puts the line back */
    if (boon) say(boon - 1);
    fire_held = FIRE | SWORD; talked = 1;
}

/* One step of the world: what he does, and what everything else does about it. */
static void step(void) {
    uint8_t k, n, paces;
    crossed = 0;
    k = keys = read_keys();
    if (k & PAUSE) { rest_awhile(); return; }
    if (boon == TURNED) k = (k & (FIRE | SWORD)) | (k & LEFT ? RIGHT : 0) | (k & RIGHT ? LEFT : 0) | (k & UP ? DOWN : 0) | (k & DOWN ? UP : 0);
    else if (boon == ROOTED) k &= FIRE | SWORD;
    if (swing) swing--;
    n = k & (FIRE | SWORD);
    paces = n & (uint8_t)~fire_held;
    fire_held = n;
    if (!near_spots(paces) && (paces & SWORD) && !swing) {
        swing = 12; sfx_request = SFX_SWING;
        if (flag[F_LIGHT] && !bolt && stalk != HERE) loose(HIS, SHINE, hero_x, hero_y + 8, hero_left ? LEFT : RIGHT);
    }
    if (swing < 7) {                              /* planted while the blade is out */
        for (paces = boon == SWIFT ? HERO_PACES + 1 : HERO_PACES; paces; paces--) if (walk_hero(k)) {
            crossed = 1;
            return;
        }
    }
    walk_foe();
    walk_pal();
    walk_stalker();
    fight();
    fly_bolt();
    take_prize();
    work_gate();
    work_flame();
}
/* And once it has been drawn, whatever has to be said about it. */
static void after(void) {
    uint8_t n;
    if (foe_kind == KING && !foe_gone && !told_king) { told_king = 1; talk(LINE_KING_WAKES); }
    if (foe_kind == MAGE && !foe_gone && !told_mage) {
        told_mage = 1;
        if (!flag[F_EMBER] && !flag[F_EMBER + 1] && !flag[F_EMBER + 2] && !flag[F_EMBER + 3]) talk(LINE_MAGE);
    }
    if (tell) { n = tell; tell = 0; talk(n); }
    if (king_fell == 2) { king_fell = 0; talk(LINE_KING_FALLS); }
    if (king_fell) king_fell = 2;            /* a step later, so he is seen to be gone */
    if (at_heart()) { crown_him(); won = 1; }
}
static uint8_t *cell_addr(uint8_t col, uint8_t row) {
    return (uint8_t *)(0x4000u | ((row & 0x18u) << 8) | ((row & 7u) << 5) | col);
}

static void put_char(uint8_t col, uint8_t row, char ch) {
    const uint8_t *glyph = ROM_FONT + ((uint8_t)ch * 8);
    uint8_t *dst = cell_addr(col, row);
    uint8_t i;
    for (i = 0; i < 8; i++) {
        *dst = glyph[i];
        dst += 256;
    }
}

static void put_text(uint8_t col, uint8_t row, const char *s, uint8_t attr) {
    while (*s) {
        put_char(col, row, *s++);
        ATTRS[row * 32 + col] = attr;
        col++;
    }
}

static void clear_screen(void) {
    uint8_t *p = (uint8_t *)0x4000;
    uint16_t i;
    for (i = 0; i < 6144; i++) p[i] = 0;
    for (i = 0; i < 768; i++) ATTRS[i] = 0;   /* black ink on black paper */
}

/* A band of masonry drawn the way the real game will: a lit top course over a
 * face of offset blocks. Cheap here, and it proves attribute banding works. */
static void masonry_band(uint8_t row, uint8_t face_ink) {
    uint8_t col, y;
    uint8_t *p;
    for (col = 0; col < 32; col++) {
        p = cell_addr(col, row);
        for (y = 0; y < 8; y++) { p[y << 8] = (y < 5) ? 0xff : 0x00; }
        ATTRS[row * 32 + col] = INK_WHITE | BRIGHT;

        p = cell_addr(col, row + 1);
        for (y = 0; y < 8; y++) {
            uint8_t course = (y >> 2) & 1;
            p[y << 8] = (y == 3 || y == 7) ? 0x00 : (course ? 0xef : 0xfe);
        }
        ATTRS[(row + 1) * 32 + col] = face_ink;
    }
}

static void title_screen(void) {
    clear_screen();
    masonry_band(2, INK_MAGENTA);
    masonry_band(19, INK_MAGENTA);
    put_text(11, 9, "BARROWKEEP", INK_YELLOW | BRIGHT);
    put_text(6, 12, "THE CROWN LIES IN FOUR", INK_CYAN);
    if (can_go_on()) {
        put_text(8, 14, "PRESS 0 TO GO ON", INK_WHITE);
        put_text(5, 16, "PRESS 1 TO START AGAIN", INK_CYAN);
    } else put_text(8, 14, "PRESS 0 TO ENTER", INK_WHITE);
    put_text(2, 22, "SPACE SWORD  0 TALK  P PAUSE", INK_WHITE);
    show_saved();
}
static void still_far_code(void) __naked { __asm__("\tSECTION\tBANK_6\n"); }

/* The title, until he presses 0. */
static void front_door(void) {
    on_title = 0;
    song_request = TUNE_TITLE;
    title_screen();
    on_title = 1;
    while (read_keys() & (FIRE | SWORD)) intrinsic_halt();
    for (;;) {
        intrinsic_halt();
        fresh = 1;
        if (!(z80_inp(0xf7fe) & 1) && can_go_on()) break;
        if (read_keys() & (FIRE | SWORD)) { fresh = !can_go_on(); break; }
    }
    on_title = 0;
    seed = tick_count | 1;      /* no two games alike: it is when he pressed the key */
}
static void end_far_code(void) __naked { __asm__("\tSECTION\tcode_compiler\n"); }

/* --- the game: draw, wait, and round again ------------------------------- */
uint8_t great_tint[240], foe_in, pal_in;     /* the colours of whichever great one has been fetched; and who is in the two places after the rest */
static const uint8_t * const GREAT[4] = { FAR_GREAT_GIANT, FAR_GREAT_WORM, FAR_GREAT_RIDER, FAR_GREAT_OGRE };
/* From a bank to the stage's, which are never in together: by way of where speeches go. */
static void fetch(uint8_t *to, uint8_t bank, const uint8_t *from, uint16_t n) {
    for (; n; n -= 64) {
        bank_copy(bank, speech, from, 64);
        memcpy(to, speech, 64);
        from += 64; to += 64;
    }
}
/* Someone facing both ways, to the same place among the sprites and the mirrored. */
static void fetch_both(uint16_t at_sprite, uint8_t bank, const uint8_t *from, uint16_t n) {
    fetch(sprites + at_sprite, bank, from, n);
    fetch(mirrored + at_sprite, bank, from + n, n);
}
static void fetch_foe(void) {
    const uint8_t *from;
    if (foe_kind == GUARD) fetch_both(FOE_AT, FIGURE_BANK, FAR_GUARD, GUARD_B - GUARD_A << 1);
    else if (foe_kind == BONES) fetch_both(FOE_AT, FIGURE_BANK, FAR_BONES, BONES_B - BONES_A << 1);
    else if (foe_kind == MAGE) fetch_both(FOE_AT, FIGURE_BANK, FAR_MAGE, MAGE_B - MAGE_A << 1);
    else if (foe_kind == KING) fetch_both(FOE_AT, FIGURE_BANK, FAR_KING, KING_B - KING_A << 1);
    else if (foe_kind > KING) {
        from = GREAT[foe_kind - GIANT];
        fetch(sprites + FOE_AT, SHARED_BANK, from, GREAT_BYTES);
        if (foe_kind == WORM || foe_kind == RIDER) { from += GREAT_BYTES; fetch(mirrored + FOE_AT, SHARED_BANK, from, GREAT_BYTES); }
        far_copy(great_tint, from + GREAT_BYTES, 240);
    } else return;                               /* the beasts are always here */
    foe_in = foe_kind;
    talked = 1;                                  /* part of coming in */
}
uint8_t mage_tint[20], foe_plain[30], hood_plain[20], boon_tint[25];

/* Where somebody 32 high is drawn, given his box: in the top row of a wood his head is off the stage. */
uint8_t top, tall, cut;
static void stood(uint8_t feet) {
    if (feet >= 16) { top = feet - 16; cut = 0; tall = 32; }
    else { top = 0; cut = 16 - feet; tall = 32 - cut; }
}

/* Whoever has not stirred, with nobody near, can be left as he is: half the creatures only
 * move every other step, and it is as long again to draw one as to think for everybody. */
const uint8_t *was_drawn[4], *was_worn[4];
int16_t was_x[4];
uint8_t was_y[4];
static uint8_t as_was(uint8_t who, int16_t x, uint8_t y, const uint8_t *drawn, const uint8_t *tint) {
    uint8_t n = who >> 2, same;
    same = was_x[n] == x && was_y[n] == y && was_drawn[n] == drawn && was_worn[n] == tint;
    was_x[n] = x; was_y[n] = y; was_drawn[n] = drawn; was_worn[n] = tint;
    if (!same || talked || at[who + WAS] == NOWHERE) return 0;
    z_who = who; z_from = 0; z_many = 9;
    alone();
    return z_alone;
}
static void nobody_yet(void) { at[HIM + WAS] = NOWHERE; at[FOE + WAS] = NOWHERE; at[HOOD + WAS] = NOWHERE; at[PAL + WAS] = NOWHERE; }

static void play(void) {
    int16_t hx, fx, sx, px = 0;
    uint8_t hy, hh, hw, fy, fh, fw, fv, sy, sh, sw, sv, py = 0, ph = 0, pv, i, plain, plain_foe, was_plain = 0, was_blue = 0, glow, was_glow = 0;
    uint16_t next, art;
    const uint8_t *hero, *foe, *hood, *friend = 0, *foe_tint, *hood_tint, *hero_tint, *pal_tint = 0;

    foe_in = 0; pal_in = 0;
    afar(new_game);
    nobody_yet();
    next = tick_count + 2;

    while (lives && !won) {
        afar(step);
        if (crossed) {
            nobody_yet();
            talked = 1;                          /* the first step in a room is part of coming in */
            continue;
        }

        /* one reading of each position, so what is drawn is what gets erased */
        fv = !foe_gone; fw = 4;
        fx = foe_x; plain = 0;
        if (foe_in != foe_kind) fetch_foe();
        if (foe_kind > KING) {
            fy = foe_y - 24; fh = GREAT_HIGH;
            art = foe_step & (foe_kind == RIDER ? 4 : 8) ? FOE_AT + GREAT_BYTES / 2 : FOE_AT;
            i = ((uint8_t)fx >> 1) & 3;
            if (foe_kind == WORM) {
                art = FOE_AT;
                if (king_does == UNDER) fv = 0;
                else if (king_does == STIRS) { fy += 24; fh = 16; art += GREAT_BYTES / 2 + 192; }      /* the foot of the drawing */
                else foe_left = foe_step & 8;
            }
            if (!foe_left) i += 4;
            foe_tint = great_tint + (uint8_t)(i * 30);
            if (fh == 16) foe_tint += 15;        /* three rows of five down */
            if (foe_kind == OGRE && pal_does == WORKS && (foe_step & 3) == 0) plain = 7 | BRIGHT;
        } else if (foe_kind == KING) {
            fy = foe_y - 16; fh = 32;
            art = foe_step & 8 ? KING_B : KING_A;
            foe_tint = worn(TINT_KING, fx, !foe_left, 25);
            if (king_does == REELS && (king_left > 20 || (king_left & 2))) plain = 5 | BRIGHT;       /* flickers as he comes to */
            else if (king_does == GATHERS && (king_left & 2)) plain = 7 | BRIGHT;
            if (king_safe & 2) plain = 7 | BRIGHT;
        } else if (foe_kind >= GUARD && foe_kind <= MAGE) {
            fx -= 4; fw = 3;
            stood(foe_y); fy = top; fh = tall;
            if (foe_kind == MAGE) art = foe_cast < 12 || bolt ? MAGE_B : MAGE_A;
            else art = foe_step & 8 ? GUARD_B : GUARD_A;                 /* bones are in the same place */
            art += cut * 6;
            foe_tint = worn(foe_kind == GUARD ? TINT_GUARD : foe_kind == BONES ? TINT_BONES : TINT_MAGE, fx, !foe_left, 20);
            if (foe_kind == MAGE) {              /* his hat is the colour of his spell */
                if (mage_tint[0] != SPELL_INK[foe_spell]) was_drawn[FOE >> 2] = 0;      /* a new one is not as he was */
                memcpy(mage_tint, foe_tint, 20);
                memset(mage_tint, SPELL_INK[foe_spell], 4);
                foe_tint = mage_tint;
            }
            if (cut >= 4) foe_tint += 4;
        } else {
            fw = 2;
            fy = foe_y + FOE_DROP[foe_kind]; fh = FOE_HIGH[foe_kind];
            i = foe_kind << 1;
            if (foe_step & (foe_kind >= CROW ? 4 : 8)) i++;
            art = FOE_ART[i];
            foe_tint = worn(FOE_TINT[foe_kind], fx, !foe_left, 15);
        }
        foe = foe_left ? sprites + art : mirrored + art;
        if (boon == BLIND) plain = 1 | BRIGHT;
        if (plain) { memset(foe_plain, plain, 30); foe_tint = foe_plain; }
        plain_foe = plain;

        if (bolt) {
            sx = bolt_x; sy = bolt_y; sh = 8; sw = 2; sv = 1;
            art = BOLT; plain = SPELL_INK[bolt_spell];
            hood = bolt_dir == LEFT ? sprites + art : mirrored + art;
        } else {
            sx = stalk_x; sx -= 4; sw = 3;
            stood(stalk_y); sy = top; sh = tall;
            sv = stalk == HERE && !(stalk_rise & 2);
            art = stalk_step & 8 ? STALKER_B : STALKER_A;
            art += cut * 6;
            plain = boon == BLIND ? 1 | BRIGHT : 0;
            hood = stalk_left ? sprites + art : mirrored + art;
        }
        hood_tint = worn(TINT_STALKER, sx, !stalk_left, 20);
        if (sw == 3 && cut >= 4) hood_tint += 4;
        if (plain) { memset(hood_plain, plain, 20); hood_tint = hood_plain; }

        pv = pal;
        if (pv) {
            if (pal_in != pal) {
                fetch_both(PAL_AT, FIGURE_BANK, pal == WREN ? FAR_WREN : FAR_BRAN, WREN_B - WREN_A << 1);
                pal_in = pal; talked = 1;
            }
            px = pal_x; px -= 4;
            stood(pal_y); py = top; ph = tall;
            art = pal_step & 8 ? WREN_B : WREN_A;                        /* Bran in the same place */
            art += cut * 6;
            friend = pal_left ? sprites + art : mirrored + art;
            pal_tint = worn(pal == WREN ? TINT_WREN : TINT_BRAN, px, !pal_left, 20);
            if (cut >= 4) pal_tint += 4;
            if (pal_does == WORKS && pal == BRAN && (pal_time & 4)) px += pal_left ? -4 : 4;      /* he lunges */
        }

        hx = hero_x; hx -= 4; hw = 3;
        stood(hero_y + 8); hy = top; hh = tall;
        if (swing > 6) {
            hw = 4;
            art = HERO_SWING;
            if (hero_left) hx -= 8;
        } else if (hero_step == 0) art = HERO_STAND;
        else switch ((hero_step >> 1) & 3) {
            case 0:  art = HERO_WIDE; break;
            case 1:  art = HERO_PASS; break;
            case 2:  art = HERO_WIDE_2; break;
            default: art = HERO_PASS_2; break;
        }
        art += cut * (uint8_t)(hw << 1);
        hero = hero_left ? mirrored + art : sprites + art;
        hero_tint = hw == 4 ? worn(TINT_HERO_SWING, hx, hero_left, 25) : worn(TINT_HERO, hx, hero_left, 20);
        glow = boon && (boon_left > 25 || (boon_left & 2)) ? boon : 0;  /* it flickers as it goes */
        if (glow) {                    /* a power shows from the neck down */
            memcpy(boon_tint, hero_tint, 10);
            memset(boon_tint + (uint8_t)((hw + 1) << 1), BOON_INK[glow] | BRIGHT, 15);
            hero_tint = boon_tint;
        }
        if (cut >= 4) hero_tint += hw + 1;

        /* where everybody is; and who can be left as he is */
        if (redrawn) { redrawn = 0; nobody_yet(); }       /* a fresh room has nobody in it */
        at[HIM] = at[FOE] = at[HOOD] = at[PAL] = NOWHERE;
        if (!(hurt & 2)) stands(HIM, hx, hy, hw, hh);
        if (fv) stands(FOE, fx, fy, fw, fh);
        if (sv) stands(HOOD, sx, sy, sw, sh);
        if (pv) stands(PAL, px, py, 3, ph);
        if (as_was(FOE, fx, fy, foe, foe_tint) && fv && plain_foe == was_plain) fv = 2;
        if (as_was(HOOD, sx, sy, hood, hood_tint) && sv && !bolt && plain == was_blue) sv = 2;
        if (pv && as_was(PAL, px, py, friend, pal_tint)) pv = 2;
        i = at[HIM] == NOWHERE;                  /* 0: to draw. 1: not to be seen. 2: as he was */
        if (as_was(HIM, hx, hy, hero, hero_tint) && !i && glow == was_glow) i = 2;
        was_glow = glow; was_plain = plain_foe; was_blue = plain;
        at[STIR] = NOWHERE;

        /* the whole cast off, then the whole cast on */
        if (i != 2) put_back(HIM);
        if (fv != 2) put_back(FOE);
        if (sv != 2) put_back(HOOD);
        if (pv != 2) put_back(PAL);
        if (fv == 1) tread(FOE, fx, fy, fw, foe_tint);
        if (pv && pv != 2) tread(PAL, px, py, 3, pal_tint);
        if (sv == 1) tread(HOOD, sx, sy, sw, hood_tint);
        if (!i) tread(HIM, hx, hy, hw, hero_tint);
        if (fv == 1) { begin(FOE); draw(fx, fy, fw, fh, foe); }
        if (pv && pv != 2) { begin(PAL); draw(px, py, 3, ph, friend); }
        if (sv == 1) { begin(HOOD); draw(sx, sy, sw, sh, hood); }
        if (!i) { begin(HIM); draw(hx, hy, hw, hh, hero); }

        /* 25 steps a second. `late` counts the ones that missed their frame. */
        if (talked) { talked = 0; next = tick_count + 1; }
        if ((int16_t)(tick_count - next) >= 0) { late++; next = tick_count + 1; }
        while ((int16_t)(tick_count - next) < 0) intrinsic_halt();
        next += 2;
        if (i != 2) show_him(HIM);
        if (fv != 2) show_him(FOE);
        if (sv != 2) show_him(HOOD);
        if (pv != 2) show_him(PAL);
        flush();
        memcpy(at + WAS, at, 16);
        loops++;

        afar(after);
    }
    z80_outp(0xfe, 0);
    afar(game_over);
}

static void game(void) {
    z80_outp(0xfe, 0);              /* black border */
    build_tables();
    far_copy(CHAR_BITS, FAR_CELLS, CELL_COUNT * 9);
    far_copy(sounds, FAR_SOUNDS, SOUND_TABLE_BYTES + GOAL_TABLE_BYTES);
    far_copy(clean, FAR_SPRITES, SPRITE_BYTES);      /* by way of the clean room, which no bank hides */
    memcpy(sprites, clean, SPRITE_BYTES);
    mirror_rows(0, NARROW_ROWS, 2);
    mirror_rows(NARROW_ROWS << 2, TALL_ROWS, 3);
    mirror_rows((NARROW_ROWS << 2) + TALL_ROWS * 6, WIDE_ROWS, 4);
    music_start();
    install_im2();
    intrinsic_ei();

    for (;;) {
        afar(front_door);
        play();
    }
}

int main(void) {
    intrinsic_di();
    __asm__("\tld\tsp,0xc000\n");   /* STACK_TOP: below anything a bank can hide */
    game();
    return 0;
}
