/*
 * BARROWKEEP - milestone 2: one room you can play.
 *
 * The Curtain Wall in the High Keep look, a hero who walks and swings, and a
 * boar that can be shoved away but never killed. The room art is generated from
 * the mockup itself (scripts/barrowkeep-v4/export.mjs), so what boots here is
 * the drawing that was approved, cell for cell.
 *
 * Built for the 48K memory map (see docs/barrowkeep-design.md); it is the
 * snapshot container that makes the machine a 128, not the code.
 */

#include <stdint.h>
#include <z80.h>
#include <intrinsic.h>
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
#define AY_MIXER    7
#define AY_VOL_A    8
#define AY_VOL_B    9
#define AY_VOL_C    10

/* Tone on all three channels, noise on none. A set bit disables. */
#define MIXER_TONE_ONLY 0x38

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
/* PHRASES END */
static const uint8_t * const PHRASES[12] = {
    PH0, PH1, PH2, PH3, PH4, PH5, PH6, PH7, PH8, PH9, PH10, PH11,
};
static const uint8_t PHRASE_BASS[12 * 4] = {
    BD, BD, BG, BD,   BF, BD, BA, BR,   BD, BF, BD, BR,   BF, BG, BD, BR,
    BD, BF, BD, BA,   BD, BF, BG, BD,   BG, BG, BC, BR,   BD, BC, BD, BG,
    BD, BR, BD, BR,   BA, BC, BF, BD,   BD, BA, BD, BR,   BD, BR, BA, BR,
};

#define SONG_END 255
/* The title states the tune; the grounds leave most of it out. */
static const uint8_t SONG_TITLE[] = { 0, 1, 0, 2, 3, 1, 9, 10, 8, SONG_END };
static const uint8_t SONG_GROUNDS[] = {
    5, 8, 0, 2, 11, 6, 9, 11, 3, 10, 8, 7, 1, 5, 11, 4, 2, 6, 8, 9, 10, 11, SONG_END,
};

/* 0 carry on, 1 start the title tune, 2 start the grounds. Set by the main loop. */
volatile uint8_t song_request;
uint8_t phrase, lead_note, lead_vol, bass_vol;      /* exported for the harness */
static const uint8_t *song, *song_at, *lead_at;
static uint8_t unit_frame, unit, lead_left, lead_age, lead_long, bass_age, bass_note;

/* Exported so the headless harness can assert the program is actually running. */
volatile uint16_t tick_count;

static void music_start(void) {
    ay(AY_MIXER, MIXER_TONE_ONLY);
    ay(AY_VOL_A, 0);
    ay(AY_VOL_B, 0);
    ay(AY_VOL_C, 0);
    song_request = 1;
}

/*
 * The main loop never writes the AY itself: a register select it made could be
 * cut in half by the interrupt. It leaves a request here instead.
 */
#define SFX_SWING 1
#define SFX_HIT   2
#define SFX_HURT  3
#define SFX_TAKE  4
static volatile uint8_t sfx_request;
static uint8_t sfx_kind, sfx_left;

static void sfx_tick(void) {
    uint8_t k = sfx_request;
    if (k) { sfx_kind = k; sfx_left = k == SFX_TAKE ? 24 : 9; sfx_request = 0; }
    if (sfx_left == 0) return;
    sfx_left--;
    if (sfx_left == 0) { ay(AY_VOL_C, 0); return; }
    switch (sfx_kind) {
        case SFX_SWING: ay_word(AY_C_FINE, 90 + ((9 - sfx_left) << 4)); ay(AY_VOL_C, 9); break;
        case SFX_HIT:   ay_word(AY_C_FINE, 700 + ((9 - sfx_left) << 6)); ay(AY_VOL_C, 12); break;
        case SFX_HURT:  ay_word(AY_C_FINE, 500 + ((sfx_left & 2) ? 500 : 0)); ay(AY_VOL_C, 12); break;
        default:        ay_word(AY_C_FINE, sfx_left > 16 ? 189 : sfx_left > 8 ? 141 : 94); ay(AY_VOL_C, 11); break;
    }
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
        song = n == 1 ? SONG_TITLE : SONG_GROUNDS;
        song_at = song;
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
    if (++unit_frame == UNIT_FRAMES) unit_frame = 0;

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
    put_text(8, 14, "PRESS 0 TO ENTER", INK_WHITE);
}

/* --- the 50Hz interrupt -------------------------------------------------
 *
 * The ROM's own IM1 handler is unusable here: -clib=sdcc_iy hands IY to the
 * compiler, and the ROM's keyboard scan addresses its system variables through
 * IY, so letting it run scribbles over memory. z88dk therefore starts with
 * interrupts disabled — which is why a bare HALT hangs forever.
 *
 * So the game runs its own IM2. The table is 257 bytes of 0xD1 at 0xD000, so
 * whatever the bus puts on the data lines the vector reads 0xD1D1, where a JP
 * to the handler sits. 0xD000 is clear of the code (which ends below 0x9800)
 * and of the stack (0xFF56, growing down).
 */
#define IM2_TABLE  0xd000
#define IM2_FILL   0xd1
#define IM2_VECTOR 0xd1d1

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

IM2_DEFINE_ISR(frame_isr)
{
    tick_count++;
    music_tick();
    sfx_tick();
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

    __asm__("\tld\ta,0xd0\n\tld\ti,a\n\tim\t2\n");
}

/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */
#define CHAR_COUNT 112
static const uint8_t CHAR_BITS[896] = {
    0,0,0,0,0,0,0,0,127,127,96,127,127,0,255,255,
    240,240,48,240,240,0,255,255,252,0,0,8,4,4,0,0,
    15,31,63,0,55,55,55,0,240,248,252,0,184,184,184,0,
    255,192,192,192,192,128,0,0,255,255,255,127,127,127,127,127,
    255,255,255,252,248,243,231,236,255,255,255,63,31,47,135,215,
    255,255,255,254,254,254,254,254,0,0,0,0,0,0,0,1,
    0,0,5,15,62,127,191,253,31,255,255,255,255,199,120,0,
    248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191,
    0,0,0,0,0,0,0,128,61,61,61,0,127,255,0,119,
    184,184,184,0,254,255,0,188,252,0,0,80,40,4,0,0,
    127,127,127,127,127,126,126,126,236,231,240,251,0,127,225,204,
    199,151,55,119,55,135,252,113,254,254,254,254,254,254,254,254,
    3,7,15,11,28,63,62,63,246,236,208,160,64,64,128,0,
    111,55,11,5,2,2,1,0,192,224,240,208,56,252,124,252,
    119,119,0,125,125,125,0,119,188,188,0,220,220,220,0,188,
    126,126,126,127,127,125,56,16,222,225,127,0,255,252,248,112,
    7,215,215,31,255,127,62,28,254,254,254,254,254,124,56,16,
    61,70,120,250,250,252,252,0,0,0,63,0,127,64,255,0,
    0,0,252,0,254,2,255,0,188,98,30,95,95,63,63,0,
    119,119,0,255,255,0,247,247,188,188,0,255,255,0,222,222,
    252,252,252,252,252,252,252,0,1,1,3,0,7,4,15,0,
    255,0,255,0,255,0,255,0,128,128,192,0,224,32,240,0,
    63,63,63,63,63,63,63,0,255,0,255,0,255,128,128,128,
    247,0,251,251,251,0,255,255,222,0,223,223,223,0,255,255,
    255,0,255,0,254,0,0,0,31,16,63,0,127,64,255,0,
    248,8,252,0,254,2,255,0,0,0,2,74,110,44,56,0,
    225,225,33,225,225,1,225,225,0,0,0,2,4,0,0,255,
    31,27,27,27,27,27,31,225,24,24,24,126,24,24,24,24,
    53,94,107,29,6,58,47,1,232,188,214,120,32,244,94,128,
    1,1,1,1,1,1,1,1,6,11,13,3,0,0,0,0,
    160,208,112,128,0,0,0,0,1,3,3,7,15,15,29,24,
    0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,
    112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,
    192,192,224,240,0,248,252,0,0,16,16,16,16,16,0,0,
    135,135,128,135,135,128,135,135,0,0,0,0,0,0,0,252,
    248,216,216,218,220,216,248,135,255,255,0,126,126,60,0,0,
    102,255,255,255,126,60,24,0,102,153,129,129,66,36,24,0,
    16,56,124,0,124,84,16,0,24,60,24,152,220,220,237,255,
    1,0,1,0,0,168,0,0,0,128,0,136,84,0,80,32,
    64,128,64,32,5,160,65,32,60,102,110,126,118,102,60,0,
    126,96,124,6,6,102,60,0,24,56,24,24,24,24,60,0,
    255,0,217,217,0,255,127,0,85,0,81,138,0,170,85,0,
    85,0,84,34,0,170,85,0,85,0,69,138,0,170,84,0,
    254,154,24,24,24,24,60,0,224,96,108,118,102,102,246,0,
    60,102,192,252,192,102,60,0,60,102,192,192,192,102,60,0,
    204,102,102,102,102,102,59,0,248,108,102,108,120,108,230,0,
    60,102,14,126,204,206,118,0,120,48,48,48,48,48,120,0,
    204,102,118,126,110,102,227,0,214,214,214,214,214,254,108,0,
    240,96,96,96,96,98,254,0,0,33,115,33,51,63,54,63,
    0,8,152,8,152,248,208,240,3,7,3,71,239,239,239,255,
    255,0,219,219,0,255,255,0,0,128,0,136,220,220,222,255,
    255,0,118,118,0,255,255,0,96,240,96,97,231,231,207,255,
    255,0,207,207,0,255,254,0,60,102,6,28,48,98,126,0,
    60,102,6,28,6,102,60,0,12,28,60,108,126,12,30,0,
    28,48,96,124,102,102,60,0,126,70,12,24,24,48,48,0,
    60,102,102,60,102,102,60,0,60,102,102,62,6,12,56,0
};
static const uint8_t CHAR_ATTR[112] = {
    0,7,7,7,5,5,7,66,66,66,66,7,7,7,7,7,
    7,5,5,7,66,66,66,66,7,7,7,7,5,5,66,66,
    66,66,7,7,7,7,5,5,7,7,7,7,7,7,5,5,
    7,7,7,4,7,7,7,70,4,4,7,4,4,70,70,70,
    70,70,70,7,7,7,7,7,66,66,7,70,65,65,65,5,
    5,5,70,65,65,65,6,6,6,6,6,6,6,6,6,6,
    6,70,70,70,70,70,70,70,70,5,5,5,5,5,5,5
};
static const uint8_t ROOM_MAP[768] = {
    1,2,1,2,1,2,1,2,1,2,1,2,1,2,1,2,
    1,2,1,2,1,2,1,2,1,2,1,2,1,2,1,2,
    3,4,5,6,3,6,7,8,9,10,3,6,4,5,3,11,
    12,13,14,15,16,4,5,6,7,8,9,10,3,4,5,6,
    6,17,18,19,6,19,20,21,22,23,6,19,17,18,6,24,
    25,0,0,26,27,17,18,19,20,21,22,23,6,17,18,19,
    3,28,29,6,3,6,30,31,32,33,3,6,28,29,3,34,
    0,35,36,0,37,28,29,6,30,31,32,33,3,28,29,6,
    6,38,39,19,6,19,6,19,6,19,6,19,38,39,6,40,
    41,42,42,43,44,38,39,19,6,19,6,19,6,38,39,19,
    45,46,47,48,45,48,45,48,45,48,45,48,46,47,45,40,
    49,42,42,50,44,46,47,48,45,48,45,48,45,46,47,48,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,51,0,0,0,0,
    0,0,0,0,0,0,0,0,0,51,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,51,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,51,0,0,0,0,0,0,0,0,0,
    1,52,0,0,0,0,1,2,1,2,1,2,1,2,1,2,
    1,2,0,0,0,0,1,2,1,2,1,2,1,2,1,2,
    53,54,0,0,0,0,3,6,55,6,3,6,56,57,3,6,
    3,6,0,0,0,0,3,6,55,6,56,57,3,55,3,6,
    0,58,0,0,51,0,6,19,6,19,6,19,59,60,6,19,
    6,19,0,51,0,0,6,19,6,19,59,60,6,19,6,19,
    53,54,0,0,0,0,45,48,45,48,45,48,45,48,45,48,
    45,48,0,0,0,0,45,48,45,48,45,48,45,48,45,48,
    0,58,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    53,54,0,61,62,0,0,51,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,51,0,0,0,0,0,0,
    0,58,0,63,64,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    53,54,0,65,66,0,0,0,0,0,0,0,0,0,51,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,67,1,2,1,2,1,2,1,2,1,2,1,52,0,0,
    0,0,68,2,1,2,1,2,1,2,1,2,1,2,1,2,
    53,69,53,69,53,69,53,69,53,69,53,69,53,54,0,0,
    0,0,70,69,53,69,53,69,53,69,53,69,53,69,53,69,
    71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,
    71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,
    0,72,72,72,73,0,74,74,74,0,0,0,0,0,75,76,
    77,78,0,0,0,0,0,0,0,79,79,80,79,81,79,0,
    0,0,0,0,0,0,0,0,0,0,0,0,0,0,82,83,
    84,85,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,86,87,88,0,89,90,91,86,
    92,93,94,0,95,92,96,96,0,0,0,0,0,0,0,0
};
static const uint16_t ROOM_WALL[10] = {
    0xff3f,0xff3f,0xff3f,0x0000,0x0000,0x9f9f,0x9f9f,0x8000,0x8000,0xfe7f
};
static const uint16_t ROOM_DOOR[10] = {
    0x00c0,0x00c0,0x00c0,0x0000,0x0000,0x0000,0x0000,0x0000,0x0000,0x0000
};
#define FLAME_CX 3
#define FLAME_CY 15
#define SHARD_CX 28
#define SHARD_CY 16
static const uint8_t SHARD_CHARS[2] = {
    97,98
};
#define CH_HEART 72
#define CH_HEART_OUT 73
#define CH_HELM 74
static const uint8_t CROWN_CHARS[8] = {
    75,82,99,100,101,102,103,104
};
static const uint8_t DIGIT_CHARS[10] = {
    79,81,105,106,107,80,108,109,110,111
};
static const uint8_t HERO_STAND_R[96] = {
    7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,
    63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22,
    127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,
    255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248,
    255,181,248,224,255,205,240,224,255,252,224,0,255,123,240,224,
    127,31,248,240,63,30,248,240,62,28,248,112,126,60,252,120
};
static const uint8_t HERO_STAND_L[96] = {
    65,0,224,192,227,65,240,224,247,99,248,176,255,103,252,216,
    255,103,252,248,239,64,252,0,255,111,254,252,255,104,254,196,
    255,109,254,236,255,103,252,248,255,246,252,216,255,243,254,48,
    255,120,255,222,127,55,255,191,255,127,255,179,127,31,255,173,
    31,7,255,173,15,7,255,179,7,0,255,63,15,7,255,222,
    31,15,254,248,31,15,252,120,31,14,124,56,63,30,126,60
};
static const uint8_t HERO_PASS_R[96] = {
    7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,
    63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22,
    127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,
    255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248,
    255,181,248,224,255,205,252,224,255,126,254,252,127,31,252,240,
    31,15,240,192,31,14,224,192,31,14,224,192,31,15,240,224
};
static const uint8_t HERO_PASS_L[96] = {
    65,0,224,192,227,65,240,224,247,99,248,176,255,103,252,216,
    255,103,252,248,239,64,252,0,255,111,254,252,255,104,254,196,
    255,109,254,236,255,103,252,248,255,246,252,216,255,243,254,48,
    255,120,255,222,127,55,255,191,255,127,255,179,127,31,255,173,
    31,7,255,173,63,7,255,179,127,63,255,126,63,15,254,248,
    15,3,248,240,7,3,248,112,7,3,248,112,15,7,248,240
};
static const uint8_t HERO_STRIDE_R[96] = {
    7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,
    63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22,
    127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,
    255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248,
    255,181,248,224,255,205,248,224,255,123,252,248,127,31,252,248,
    127,60,252,120,252,120,124,56,248,96,62,28,248,112,63,30
};
static const uint8_t HERO_STRIDE_L[96] = {
    65,0,224,192,227,65,240,224,247,99,248,176,255,103,252,216,
    255,103,252,248,239,64,252,0,255,111,254,252,255,104,254,196,
    255,109,254,236,255,103,252,248,255,246,252,216,255,243,254,48,
    255,120,255,222,127,55,255,191,255,127,255,179,127,31,255,173,
    31,7,255,173,31,7,255,179,63,31,255,222,63,31,254,248,
    63,30,254,60,62,28,63,30,124,56,31,6,252,120,31,14
};
static const uint8_t HERO_SWING_R[144] = {
    7,3,128,0,0,0,15,7,192,128,0,0,31,13,224,192,
    0,0,63,27,240,224,0,0,63,31,240,224,0,0,63,0,
    240,0,0,0,127,63,248,240,0,0,127,35,248,16,0,0,
    127,55,248,176,0,0,63,31,240,224,0,0,63,27,248,96,
    0,0,127,12,252,200,0,0,255,123,255,28,255,0,255,253,
    255,251,255,255,255,205,255,251,255,255,255,181,255,200,255,0,
    255,181,248,224,0,0,255,205,240,224,0,0,255,252,224,0,
    0,0,255,123,248,224,0,0,127,31,252,248,0,0,127,60,
    252,120,0,0,252,120,124,56,0,0,248,112,126,60,0,0
};
static const uint8_t HERO_SWING_L[144] = {
    0,0,1,0,224,192,0,0,3,1,240,224,0,0,7,3,
    248,176,0,0,15,7,252,216,0,0,15,7,252,248,0,0,
    15,0,252,0,0,0,31,15,254,252,0,0,31,8,254,196,
    0,0,31,13,254,236,0,0,15,7,252,248,0,0,31,6,
    252,216,0,0,63,19,254,48,255,0,255,56,255,222,255,255,
    255,223,255,191,255,255,255,223,255,179,255,0,255,19,255,173,
    0,0,31,7,255,173,0,0,15,7,255,179,0,0,7,0,
    255,63,0,0,31,7,255,222,0,0,63,31,254,248,0,0,
    63,30,254,60,0,0,62,28,63,30,0,0,126,60,31,14
};
static const uint8_t BOAR_A_L[64] = {
    3,0,252,168,79,3,252,248,255,79,254,252,255,127,255,254,
    127,63,255,254,255,111,255,255,255,255,255,255,255,239,255,255,
    255,110,255,255,255,159,255,126,255,223,254,124,223,14,126,60,
    30,12,60,24,30,12,60,24,62,28,124,56,28,0,56,0
};
static const uint8_t BOAR_A_R[64] = {
    63,21,192,0,63,31,242,192,127,63,255,242,255,127,255,254,
    255,127,254,252,255,255,255,246,255,255,255,255,255,255,255,247,
    255,255,255,118,255,126,255,249,127,62,255,251,126,60,251,112,
    60,24,120,48,60,24,120,48,62,28,124,56,28,0,56,0
};
static const uint8_t BOAR_B_L[64] = {
    3,0,252,168,79,3,252,248,255,79,254,252,255,127,255,254,
    127,63,255,254,255,111,255,255,255,255,255,255,255,239,255,255,
    255,110,255,255,255,159,255,126,255,223,254,124,223,14,124,56,
    63,26,252,88,62,24,120,48,124,56,60,24,56,0,24,0
};
static const uint8_t BOAR_B_R[64] = {
    63,21,192,0,63,31,242,192,127,63,255,242,255,127,255,254,
    255,127,254,252,255,255,255,246,255,255,255,255,255,255,255,247,
    255,255,255,118,255,126,255,249,127,62,255,251,62,28,251,112,
    63,26,252,88,30,12,124,24,60,24,62,28,24,0,28,0
};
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

/* The big buffers sit above the interrupt vector (0xD1D1) and below the stack:
 * left to the linker they grow straight through the vector table at 0xD000. */
#define stage   ((uint8_t *)0xd200)      /* 5120 bytes, to 0xE600 */
#define shr_tab ((uint8_t *)0xe600)      /* 4 pages, by 0, 2, 4, 6 pixels */
#define shl_tab ((uint8_t *)0xea00)      /* 4 pages, to 0xEE00 */
static uint8_t stage_attr[32 * PLAY_ROWS];
static uint8_t room[32 * PLAY_ROWS];         /* what belongs in each cell */
static uint8_t bare_floor[32 * PLAY_ROWS];   /* 1: marks here vanish underfoot */
static uint8_t queued[32 * PLAY_ROWS];
#define QUEUE_MAX 120
static uint8_t queue_x[QUEUE_MAX], queue_y[QUEUE_MAX];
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

/* The four loops that decide the frame rate, by hand. Arguments go through
 * globals so none of this depends on how the compiler passes them. */
const uint8_t *z_src;
uint8_t *z_dst;
uint8_t z_shift, z_wide, z_high;

/* eight bytes of character into the stage */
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

/* black out one stage cell */
static void z_clear(void) __naked {
__asm
    ld   hl,(_z_dst)
    ld   de,32
    xor  a
    REPT 8
    ld   (hl),a
    add  hl,de
    ENDR
    ret
__endasm;
}

/* one stage cell to the screen */
static void z_show(void) __naked {
__asm
    ld   hl,(_z_src)
    ld   de,(_z_dst)
    ld   bc,32
    REPT 8
    ld   a,(hl)
    ld   (de),a
    inc  d
    add  hl,bc
    ENDR
    ret
__endasm;
}

/* cut,ink pairs onto the stage; every source byte lands across two */
static void z_draw(void) __naked {
__asm
    ld   a,(_z_shift)
    add  a,0xe6                 ; shr_tab page
    ld   (z_draw_right+1),a
    add  a,4                    ; shl_tab page
    ld   (z_draw_left+1),a
    ld   hl,(_z_src)
    ld   de,(_z_dst)
    ld   a,(_z_high)
z_draw_row:
    push af
    push de
    ld   a,(_z_wide)
z_draw_byte:
    push af
    ld   c,(hl)                 ; cut
    inc  hl
    ld   b,(hl)                 ; ink
    inc  hl
    push hl
z_draw_right:
    ld   h,0
    ld   l,c
    ld   a,(hl)
    cpl
    ld   l,a
    ld   a,(de)
    and  l
    ld   l,b
    or   (hl)
    ld   (de),a
    inc  de
z_draw_left:
    ld   h,0
    ld   l,c
    ld   a,(hl)
    cpl
    ld   l,a
    ld   a,(de)
    and  l
    ld   l,b
    or   (hl)
    ld   (de),a
    pop  hl
    pop  af
    dec  a
    jr   nz,z_draw_byte
    pop  de
    ex   de,hl
    ld   bc,32
    add  hl,bc
    ex   de,hl
    pop  af
    dec  a
    jr   nz,z_draw_row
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

static void stage_char(uint8_t cx, uint8_t cy, uint8_t ch) {
    z_src = CHAR_BITS + ((uint16_t)ch << 3);
    z_dst = STAGE(cx, cy);
    z_char();
    stage_attr[CELL(cx, cy)] = CHAR_ATTR[ch];
    queue_cell(cx, cy);
}

/* The rectangle of cells a sprite touches, clipped to the stage. */
static uint8_t box_x0, box_x1, box_y0, box_y1;
static void set_box(int16_t x, uint8_t y, uint8_t wide, uint8_t high) {
    int16_t right = x + (wide << 3) - 1;
    box_x0 = x < 0 ? 0 : (uint8_t)(x >> 3);
    box_x1 = right > 255 ? 31 : (uint8_t)(right >> 3);
    box_y0 = y >> 3;
    box_y1 = (uint8_t)(y + high - 1) >> 3;
    if (box_y1 >= PLAY_ROWS) box_y1 = PLAY_ROWS - 1;
}

static void restore(int16_t x, uint8_t y, uint8_t wide, uint8_t high) {
    uint8_t cx, cy;
    set_box(x, y, wide, high);
    for (cy = box_y0; cy <= box_y1; cy++)
        for (cx = box_x0; cx <= box_x1; cx++) stage_char(cx, cy, room[CELL(cx, cy)]);
}

/* Underfoot the floor goes black; stone keeps its shape and takes the ink. */
static void tread(int16_t x, uint8_t y, uint8_t wide, uint8_t high, uint8_t attr) {
    uint8_t cx, cy;
    uint16_t c;
    set_box(x, y, wide, high);
    for (cy = box_y0; cy <= box_y1; cy++) {
        for (cx = box_x0; cx <= box_x1; cx++) {
            c = CELL(cx, cy);
            if (bare_floor[c]) {
                z_dst = STAGE(cx, cy);
                z_clear();
            }
            stage_attr[c] = attr;
            queue_cell(cx, cy);
        }
    }
}

static void draw(int16_t x, uint8_t y, uint8_t wide, uint8_t high, const uint8_t *src) {
    uint8_t shift = ((uint8_t)x >> 1) & 3;
    const uint8_t *r = shr_tab + ((uint16_t)shift << 8), *l = shl_tab + ((uint16_t)shift << 8);
    uint8_t *row = stage + ((uint16_t)y << 5);
    uint8_t *dst;
    int8_t col0 = (int8_t)(x >> 3), col;
    uint8_t n, cut, ink, cut_over, ink_over, a, b;
    if (x >= 0 && x <= 256 - (wide << 3)) {   /* wholly on stage: the usual case */
        z_src = src; z_dst = row + col0; z_shift = shift; z_wide = wide; z_high = high;
        z_draw();
        return;
    }
    for (; high; high--) {                    /* a blade poking off the edge */
        cut_over = 0; ink_over = 0; col = col0;
        for (n = wide; n; n--) {
            a = *src++; b = *src++;
            cut = r[a] | cut_over; ink = r[b] | ink_over;
            cut_over = l[a]; ink_over = l[b];
            if (col >= 0 && col < 32) { dst = row + col; *dst = (*dst & (uint8_t)~cut) | ink; }
            col++;
        }
        if (cut_over && col >= 0 && col < 32) { dst = row + col; *dst = (*dst & (uint8_t)~cut_over) | ink_over; }
        row += 32;
    }
}

static void flush(void) {
    uint8_t i, cx, cy;
    uint16_t c;
    for (i = 0; i < queue_len; i++) {
        cx = queue_x[i]; cy = queue_y[i];
        z_src = STAGE(cx, cy);
        z_dst = SCR(cx, cy);
        z_show();
        c = CELL(cx, cy);
        ATTRS[c] = stage_attr[c];
        queued[c] = 0;
    }
    queue_len = 0;
}

/* The panel is outside the stage: it changes rarely and nothing walks on it. */
static void panel_char(uint8_t cx, uint8_t cy, uint8_t ch) {
    const uint8_t *src = CHAR_BITS + ((uint16_t)ch << 3);
    uint8_t *dst = SCR(cx, cy);
    uint8_t i;
    for (i = 8; i; i--) { *dst = *src++; dst += 256; }
    ATTRS[CELL(cx, cy)] = CHAR_ATTR[ch];
}

/* --- the cast -----------------------------------------------------------
 * x and y are the top left of the drawing. Feet collide and heads do not: the
 * box that meets walls is the lower 16 pixels, so a head overlaps the plinth.
 */
#define HERO_H   24
#define HERO_ATTR (INK_WHITE | BRIGHT)
#define BOAR_ATTR (2 | BRIGHT)
#define START_X  104
#define START_Y  112
#define BOAR_X0  192
#define BOAR_Y0  56

#define LEFT  1
#define RIGHT 2
#define UP    4
#define DOWN  8
#define FIRE  16

uint8_t hero_x, hero_y, hero_left, hero_step, swing, hurt, hearts, lives, pieces;
uint8_t boar_x, boar_y, boar_dir, boar_left, boar_step, boar_stun, boar_knock;
uint8_t shard_here, keys, fire_held;
uint16_t score, seed, loops, late;

static uint8_t rnd(void) {
    seed ^= seed << 7; seed ^= seed >> 9; seed ^= seed << 8;
    return (uint8_t)seed;
}

/* 5 6 7 8 are left down up right; the emulator sends them for the arrows. */
static uint8_t read_keys(void) {
    uint8_t a = (uint8_t)~z80_inp(0xf7fe), b = (uint8_t)~z80_inp(0xeffe), k = 0;
    if (a & 0x10) k |= LEFT;
    if (b & 0x10) k |= DOWN;
    if (b & 0x08) k |= UP;
    if (b & 0x04) k |= RIGHT;
    if (b & 0x01) k |= FIRE;
    return k;
}

/* Is a 16x16 box at x,y standing in stone? `shut` makes doorways solid too. */
static uint8_t blocked(uint8_t x, uint8_t y, uint8_t shut) {
    uint8_t tx0 = x >> 4, tx1 = (uint8_t)(x + 15) >> 4, ty, ty1 = (uint8_t)(y + 15) >> 4;
    uint16_t want = (0x8000u >> tx0) | (0x8000u >> tx1), row;
    for (ty = y >> 4; ty <= ty1; ty++) {
        row = ROOM_WALL[ty];
        if (shut) row |= ROOM_DOOR[ty];
        if (row & want) return 1;
    }
    /* the brazier: only its foot is solid */
    if (x < FLAME_CX * 8 + 16 && x + 16 > FLAME_CX * 8 && y < FLAME_CY * 8 + 24 && y + 16 > FLAME_CY * 8 + 8) return 1;
    return 0;
}

static void show_hearts(void) {
    uint8_t i;
    for (i = 0; i < 4; i++) panel_char(1 + i, 21, i < hearts ? CH_HEART : CH_HEART_OUT);
    for (i = 0; i < 3; i++) panel_char(6 + i, 21, i < lives ? CH_HELM : 0);
}
static void show_score(void) {
    uint16_t v = score;
    uint8_t i, d;
    for (i = 6; i; i--) { d = v % 10; v /= 10; panel_char(24 + i, 21, DIGIT_CHARS[d]); }
}
static void show_crown(void) {
    uint8_t i;
    for (i = 0; i < pieces; i++) {
        panel_char(14 + i, 21, CROWN_CHARS[i << 1]);
        panel_char(14 + i, 22, CROWN_CHARS[(i << 1) + 1]);
    }
}

static void enter_room(void) {
    uint8_t cx, cy;
    uint16_t c, bit;
    queue_len = 0;
    for (c = 0; c < 32 * PLAY_ROWS; c++) { room[c] = ROOM_MAP[c]; queued[c] = 0; }
    for (cy = 0; cy < PLAY_ROWS; cy++) {
        for (cx = 0; cx < 32; cx++) {
            bit = 0x8000u >> (cx >> 1);
            bare_floor[CELL(cx, cy)] = ((ROOM_WALL[cy >> 1] | ROOM_DOOR[cy >> 1]) & bit) == 0;
        }
    }
    for (cy = 0; cy < 3; cy++) { bare_floor[CELL(FLAME_CX, FLAME_CY + cy)] = 0; bare_floor[CELL(FLAME_CX + 1, FLAME_CY + cy)] = 0; }
    if (shard_here) {
        for (cx = 0; cx < 2; cx++) { c = CELL(SHARD_CX + cx, SHARD_CY); room[c] = SHARD_CHARS[cx]; bare_floor[c] = 0; }
    }
    for (cy = 0; cy < PLAY_ROWS; cy++) {
        for (cx = 0; cx < 32; cx++) stage_char(cx, cy, room[CELL(cx, cy)]);
        flush();
    }
    for (cy = PLAY_ROWS; cy < 24; cy++)
        for (cx = 0; cx < 32; cx++) panel_char(cx, cy, ROOM_MAP[CELL(cx, cy)]);
    show_hearts(); show_score(); show_crown();
}

static void place_cast(void) {
    hero_x = START_X; hero_y = START_Y; hero_left = 0; hero_step = 0;
    swing = 0; hurt = 0;
    boar_x = BOAR_X0; boar_y = BOAR_Y0; boar_dir = LEFT; boar_left = 1;
    boar_step = 0; boar_stun = 0; boar_knock = 0;
}

/* Leaving by an edge brings you in at the opposite one, as the world will. */
static void walk_hero(uint8_t k) {
    uint8_t nx, feet = hero_y + 8;
    if (k & LEFT) {
        hero_left = 1;
        nx = hero_x == 0 ? 240 : hero_x - 2;
        if (!blocked(nx, feet, 0)) hero_x = nx;
    } else if (k & RIGHT) {
        hero_left = 0;
        nx = hero_x == 240 ? 0 : hero_x + 2;
        if (!blocked(nx, feet, 0)) hero_x = nx;
    }
    if (k & UP) {
        if (feet <= 40) { hero_x = 112; hero_y = 136; }            /* up the stair, in from the south */
        else if (!blocked(hero_x, feet - 2, 0)) hero_y -= 2;
    } else if (k & DOWN) {
        if (feet >= 144) { hero_x = 136; hero_y = 40; }
        else if (!blocked(hero_x, feet + 2, 0)) hero_y += 2;
    }
    if (k & (LEFT | RIGHT | UP | DOWN)) hero_step++; else hero_step = 0;
}

static uint8_t move_boar(uint8_t dir, uint8_t by) {
    uint8_t nx = boar_x, ny = boar_y;
    if (dir == LEFT)  { if (nx < by) return 0; nx -= by; }
    if (dir == RIGHT) { if (nx > (uint8_t)(240 - by)) return 0; nx += by; }
    if (dir == UP)    { ny -= by; }
    if (dir == DOWN)  { if (ny > (uint8_t)(144 - by)) return 0; ny += by; }
    if (blocked(nx, ny, 1)) return 0;
    boar_x = nx; boar_y = ny;
    return 1;
}

static void walk_boar(void) {
    if (boar_stun) {
        boar_stun--;
        if (boar_stun > 24) move_boar(boar_knock, 4);
        return;
    }
    boar_step++;
    if (boar_step & 1) return;                   /* half the hero's pace */
    if ((rnd() & 63) == 0 || !move_boar(boar_dir, 2)) {
        boar_dir = 1 << (rnd() & 3);
        if (boar_dir == LEFT) boar_left = 1;
        if (boar_dir == RIGHT) boar_left = 0;
    }
}

static uint8_t apart(uint8_t a, uint8_t b) { return a > b ? a - b : b - a; }

static void fight(void) {
    uint8_t feet = hero_y + 8, reach;
    if (swing > 6 && boar_stun == 0 && apart(boar_y, feet) < 16) {
        reach = hero_left ? hero_x - boar_x : boar_x - hero_x;
        if ((hero_left ? hero_x >= boar_x : boar_x >= hero_x) && reach < 26) {
            boar_stun = 34;
            boar_knock = hero_left ? LEFT : RIGHT;
            score += 10; show_score();
            sfx_request = SFX_HIT;
        }
    }
    if (hurt) { hurt--; return; }
    if (boar_stun) return;
    if (apart(boar_x, hero_x) < 12 && apart(boar_y, feet) < 12) {
        hurt = 50;
        hearts--;
        sfx_request = SFX_HURT;
        if (hearts == 0) { lives--; hearts = 4; if (lives) place_cast(); }
        show_hearts();
    }
}

static void take_shard(void) {
    uint8_t cx, feet = hero_y + 8;
    if (!shard_here || apart(hero_x, SHARD_CX * 8) >= 14 || feet > SHARD_CY * 8 + 7 || feet + 16 <= SHARD_CY * 8) return;
    shard_here = 0;
    for (cx = 0; cx < 2; cx++) {
        room[CELL(SHARD_CX + cx, SHARD_CY)] = ROOM_MAP[CELL(SHARD_CX + cx, SHARD_CY)];
        bare_floor[CELL(SHARD_CX + cx, SHARD_CY)] = 1;
        stage_char(SHARD_CX + cx, SHARD_CY, room[CELL(SHARD_CX + cx, SHARD_CY)]);
    }
    pieces++; score += 500;
    show_crown(); show_score();
    sfx_request = SFX_TAKE;
}

static void play(void) {
    int16_t hx, old_hx = START_X;
    uint8_t hy, hw, bx, by, old_hy = START_Y, old_hw = 2, old_bx = BOAR_X0, old_by = BOAR_Y0, k;
    uint16_t next;
    const uint8_t *hero, *boar;

    hearts = 4; lives = 3; pieces = 1; score = 0; shard_here = 1;
    loops = 0; late = 0; fire_held = 1;
    place_cast();
    enter_room();
    next = tick_count + 2;

    while (lives) {
        k = keys = read_keys();
        if (swing) swing--;
        if (k & FIRE) { if (!fire_held && !swing) { swing = 12; sfx_request = SFX_SWING; } fire_held = 1; }
        else fire_held = 0;
        if (swing < 7) walk_hero(k);             /* planted while the blade is out */
        walk_boar();
        fight();
        take_shard();

        /* one reading of each position, so what is drawn is what gets erased */
        bx = boar_x; by = boar_y;
        hx = hero_x; hy = hero_y; hw = 2;
        if (swing > 6) {
            hw = 3;
            if (hero_left) { hero = HERO_SWING_L; hx -= 8; } else hero = HERO_SWING_R;
        } else switch ((hero_step >> 2) & 3) {
            case 1:  hero = hero_left ? HERO_PASS_L : HERO_PASS_R; break;
            case 3:  hero = hero_left ? HERO_STRIDE_L : HERO_STRIDE_R; break;
            default: hero = hero_left ? HERO_STAND_L : HERO_STAND_R; break;
        }
        if (boar_step & 8) boar = boar_left ? BOAR_B_L : BOAR_B_R;
        else boar = boar_left ? BOAR_A_L : BOAR_A_R;

        /* the whole cast off, then the whole cast on */
        restore(old_hx, old_hy, old_hw, HERO_H);
        restore(old_bx, old_by, 2, 16);
        tread(bx, by, 2, 16, BOAR_ATTR);
        if (!(hurt & 2)) tread(hx, hy, hw, HERO_H, HERO_ATTR);
        draw(bx, by, 2, 16, boar);
        if (!(hurt & 2)) draw(hx, hy, hw, HERO_H, hero);
        old_hx = hx; old_hy = hy; old_hw = hw; old_bx = bx; old_by = by;

        /* 25 steps a second. `late` counts the ones that missed their frame. */
        if ((int16_t)(tick_count - next) >= 0) { late++; next = tick_count + 1; }
        while ((int16_t)(tick_count - next) < 0) intrinsic_halt();
        next += 2;
        flush();
        loops++;
    }
}

int main(void) {
    intrinsic_di();
    z80_outp(0xfe, 0);              /* black border */
    build_tables();
    music_start();
    install_im2();
    intrinsic_ei();

    for (;;) {
        on_title = 0;
        song_request = 1;
        title_screen();
        on_title = 1;
        while (read_keys() & FIRE) intrinsic_halt();
        while (!(read_keys() & FIRE)) intrinsic_halt();
        on_title = 0;
        seed = 0x4b1d;              /* fixed, so a run can be replayed exactly */
        song_request = 2;
        play();
    }
    return 0;
}
