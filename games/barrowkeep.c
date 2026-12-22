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
 * Everything that runs, the stack and the interrupt all live below 0xC000. That
 * is what lets the 128's spare banks be switched in above it at any moment,
 * music playing, to read a room. See docs/barrowkeep-design.md.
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

    __asm__("\tld\ta,0xbe\n\tld\ti,a\n\tim\t2\n");
}

/* BEGIN GENERATED ART - scripts/barrowkeep-v4/export.mjs */
#define ROOM_COUNT 64
#define ROOM_EXIT here[0]
#define ROOM_BANK here[4]
#define ROOM_INDEX here[5]
#define ROOM_REGION here[6]
#define ROOM_NORTH here[7]
#define ROOM_FLAME_CX here[8]
#define ROOM_FLAME_CY here[9]
#define ROOM_PRIZE here[10]
#define ROOM_PRIZE_CX here[11]
#define ROOM_PRIZE_CY here[12]
#define ROOM_PRIZE_FLAG here[13]
#define ROOM_PRIZE_WHEN here[14]
#define ROOM_SHUT here[15]
#define ROOM_FOE here[16]
#define ROOM_SPOTS here[17]
#define ROOM_SPOT_COUNT here[18]
#define ROOM_WAYS here[19]
#define HERE_BYTES 40
#define SHARED_BANK 7
#define FAR_SPRITES ((const uint8_t *)49152)
#define FAR_CELLS ((const uint8_t *)51304)
#define FAR_ROOMS ((const uint8_t *)52231)
#define FAR_SPOTS ((const uint8_t *)54791)
#define FAR_RULES ((const uint8_t *)55071)
#define FAR_NAMES ((const uint8_t *)55663)
#define FAR_SPEECH ((const uint8_t *)57643)
#define FAR_PANEL ((const uint8_t *)64603)
#define FAR_SOUNDS ((const uint8_t *)64731)
#define FAR_GOALS ((const uint8_t *)65281)
#define CELL_COUNT 103
#define CHAR_BITS ((uint8_t *)23296)
#define CHAR_ATTR ((uint8_t *)24120)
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
#define FLAG_COUNT 45
#define ACT_HEAL 1
#define ACT_HEART 2
#define ACT_LIFE 3
#define ACT_CROWS 4
#define ACT_SHIELD 5
#define ACT_UNSET 6
#define ACT_DRUNK 7
#define HOW_TALK 0
#define HOW_READ 1
#define HOW_PRAY 2
#define HOW_HIT 3
#define HOW_BURN 4
#define LINE_BEGIN 53
#define LINE_KING_WAKES 54
#define LINE_KING_FALLS 55
#define LINE_DEAD_REST 56
#define LINE_CROWN_WHOLE 57
#define LINE_IRON 58
#define SOUND_BYTES 10
#define SOUND_TABLE_BYTES 550
#define GOAL_TABLE_BYTES 100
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
#define SPEECH_WIDE 30
#define SPEECH_HIGH 4
#define ROOM_CURTAIN_ID 0
#define ROOM_BARBICAN_ID 4
#define ROOM_KINGS_ID 56
#define ROOM_HIGHSEAT_ID 35
#define CH_SPIKE 95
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
#define CH_ARROW 90
static const uint8_t PRIZE_CHARS[14] = {
    1,2,62,63,64,65,66,67,68,69,70,71,72,73
};
static const uint8_t BADGES[4] = {
    74,75,76,77
};
#define CH_FAVOUR 78
#define CH_SKULL 79
#define CH_RULE 80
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
#define HERO_STAND 0
#define HERO_PASS 96
#define HERO_STRIDE 192
#define BOAR_A 288
#define BOAR_B 352
#define HOUND_A 416
#define HOUND_B 480
#define GUARD_A 544
#define GUARD_B 640
#define BONES_A 736
#define BONES_B 832
#define MAGE_A 928
#define MAGE_B 1024
#define BOLT 1120
#define CROW_A 1152
#define CROW_B 1192
#define BAT_A 1232
#define BAT_B 1268
#define STALKER_A 1304
#define STALKER_B 1400
#define HERO_SWING 1496
#define KING_A 1640
#define KING_B 1896
#define SPRITE_BYTES 2152
#define NARROW_ROWS 374
#define WIDE_ROWS 24
#define KING_ROWS 64
/* The spare banks. Only the assembler can put data there; nothing here is ever run. */
static void far_data(void) __naked {
__asm
    SECTION BANK_1
    DEFB 12,192,180,202,9,204,25,206,157,206,33,207,0,0,0,0,0,0,0,0,1,3,27,30,15,30,59,30,128,192,216,248
    DEFB 112,248,92,248,9,1,0,0,0,0,0,0,48,0,0,0,0,0,0,0,128,192,216,248,112,248,93,227,27,31,14,31
    DEFB 58,31,12,0,1,3,27,30,15,30,187,198,176,192,216,248,112,248,92,248,209,108,239,109,214,119,147,128,48,0,0,192
    DEFB 224,96,176,112,176,192,216,248,112,250,85,227,1,12,15,13,6,7,3,0,27,31,14,223,186,95,172,112,1,3,27,30
    DEFB 239,30,187,198,217,121,240,120,220,120,144,128,11,11,10,14,10,11,11,11,104,104,232,216,216,216,88,112,27,23,54,46
    DEFB 106,218,146,54,88,88,220,214,235,89,108,36,0,0,0,56,44,28,0,0,0,0,0,56,104,112,0,0,0,0,2,74
    DEFB 110,44,56,0,128,192,216,248,112,250,85,227,1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7
    DEFB 0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,0,0,0,0
    DEFB 0,0,1,3,0,0,0,0,0,0,128,192,7,15,31,0,11,15,31,28,226,247,250,2,66,194,226,226,0,0,0,0
    DEFB 4,7,15,9,0,0,0,0,32,224,240,144,3,2,14,14,206,206,222,222,247,255,247,252,248,248,240,240,0,0,0,192
    DEFB 192,240,243,243,0,0,0,128,128,128,0,0,189,255,253,61,29,29,13,13,63,60,108,111,111,103,47,15,254,246,222,222
    DEFB 204,136,200,200,31,29,26,58,54,0,255,0,232,232,232,240,112,0,255,0,10,14,15,10,13,7,2,63,80,112,240,80
    DEFB 176,224,64,252,3,3,3,7,0,0,255,0,192,192,192,224,0,0,255,0,0,0,0,0,0,0,0,1,176,176,240,176
    DEFB 176,184,184,188,1,1,5,15,29,29,61,0,239,239,239,255,239,239,239,0,15,15,15,15,15,31,31,63,251,251,123,255
    DEFB 123,123,123,0,192,192,192,240,216,216,220,0,0,1,7,15,14,30,29,29,63,255,223,127,255,255,255,255,29,61,61,61
    DEFB 61,61,61,61,249,224,207,217,214,218,206,225,192,240,248,250,251,247,247,247,0,0,0,0,0,0,0,128,247,119,55,181
    DEFB 181,183,183,183,128,128,128,128,128,128,128,128,61,61,61,61,61,61,61,61,251,226,200,221,200,226,251,251,61,125,125,121
    DEFB 77,63,118,0,255,255,251,255,255,95,245,0,183,53,183,183,183,55,247,245,128,128,0,128,128,128,128,128,247,247,247,239
    DEFB 238,158,219,0,128,192,192,192,224,176,184,0,0,0,0,0,0,0,57,57,0,7,31,127,247,231,207,143,63,61,61,61
    DEFB 61,63,57,57,254,188,185,185,188,254,143,202,0,224,248,254,239,231,243,241,0,0,0,0,0,0,156,156,127,59,155,155
    DEFB 59,127,241,179,252,124,124,124,124,252,156,156,239,250,125,26,15,10,29,26,0,0,0,0,0,7,7,0,31,26,255,255
    DEFB 0,255,255,0,119,191,222,184,112,176,216,184,120,184,255,255,0,255,255,0,0,0,0,0,0,224,224,0,0,0,0,0
    DEFB 0,0,0,7,0,1,7,31,60,120,240,240,62,240,192,0,0,1,3,3,0,0,0,0,0,1,127,224,0,0,0,0
    DEFB 1,255,128,0,0,0,7,63,255,252,240,240,1,65,192,192,0,1,1,1,0,0,0,0,255,192,0,0,0,0,0,0
    DEFB 255,0,0,0,255,255,0,0,63,255,240,192,224,0,0,0,224,0,0,0,0,0,0,0,255,3,0,0,0,0,0,0
    DEFB 128,255,1,0,255,255,0,0,252,255,15,3,128,240,112,0,0,128,224,240,0,0,0,0,0,128,254,7,0,0,0,0
    DEFB 0,0,0,224,0,0,96,124,127,63,15,15,124,15,3,0,0,128,192,192,0,128,224,248,60,30,15,15,240,240,120,60
    DEFB 31,7,1,0,3,3,1,0,0,192,240,62,7,0,0,0,0,0,0,0,240,240,252,255,63,7,0,0,1,1,1,0
    DEFB 192,192,65,1,224,127,1,0,0,0,0,0,0,128,255,1,0,0,0,0,192,240,255,63,0,0,255,255,0,0,0,224
    DEFB 0,0,0,224,0,0,192,255,0,0,0,0,0,0,0,255,0,0,0,0,3,15,255,252,0,0,255,255,240,224,128,0
    DEFB 0,112,240,128,0,0,3,255,0,0,0,0,0,1,255,128,0,0,0,0,15,15,63,127,124,96,0,0,192,192,128,0
    DEFB 0,3,15,124,7,254,128,0,0,0,0,0,224,0,0,0,0,0,0,0,15,15,30,60,248,224,128,0,0,0,0,0
    DEFB 7,30,120,224,0,0,0,0,0,0,0,15,0,7,62,240,128,0,0,0,252,192,0,0,0,0,0,0,0,0,0,0
    DEFB 0,7,255,192,0,0,0,0,7,255,0,0,0,0,0,0,224,255,0,0,0,0,0,0,0,224,255,3,0,0,0,0
    DEFB 0,0,0,240,63,3,0,0,0,0,0,0,0,224,124,15,1,0,0,0,0,0,0,0,224,120,30,7,0,0,0,0
    DEFB 0,1,3,7,14,12,28,56,112,96,224,192,3,15,28,56,112,192,128,0,128,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,3,31,63,0,0,0,8,24,56,120,240,60,48,0,0,0,0,0,0,0,0,0,28,252,248,192,0,0,15,31,28
    DEFB 0,0,0,0,0,0,0,0,0,3,31,31,0,254,254,0,0,0,0,0,0,15,15,0,0,0,0,0,0,0,0,0
    DEFB 62,254,248,0,0,0,0,0,12,15,15,0,0,240,255,63,1,0,0,0,0,0,0,0,7,7,3,0,0,0,0,0
    DEFB 0,192,248,254,63,15,3,1,0,0,0,0,0,128,128,128,0,0,2,3,1,0,0,0,0,0,0,0,192,240,56,28
    DEFB 14,3,1,0,0,0,0,0,0,128,192,224,112,48,56,28,14,6,7,3,1,1,1,1,3,3,3,3,192,192,128,128
    DEFB 128,128,128,0,3,3,3,3,1,1,1,1,0,128,128,128,128,128,192,192,1,1,3,3,7,7,7,7,7,7,7,7
    DEFB 3,3,1,1,240,224,192,192,192,128,128,128,128,128,128,192,192,192,224,240,0,0,4,12,28,28,60,60,24,0,0,0
    DEFB 0,0,0,0,60,60,28,28,12,4,0,0,0,0,0,0,0,0,0,24,31,7,1,0,0,0,0,0,0,0,0,0
    DEFB 0,0,4,4,0,0,0,0,0,1,7,31,4,4,0,0,0,0,0,0,3,3,3,3,3,1,1,1,1,1,1,3
    DEFB 3,3,3,3,128,128,192,192,224,224,224,224,224,224,224,224,192,192,128,128,3,3,1,1,1,1,1,0,128,128,128,128
    DEFB 192,192,192,192,0,1,1,1,1,1,3,3,192,192,192,192,128,128,128,128,192,224,96,112,56,28,12,14,7,3,1,0
    DEFB 0,0,0,0,0,128,192,112,56,28,15,3,0,0,0,0,0,0,0,128,240,120,56,24,8,0,0,0,0,0,0,0
    DEFB 0,0,48,60,63,31,3,0,0,0,0,0,31,31,3,0,0,0,0,0,0,192,248,252,28,0,0,0,0,0,0,0
    DEFB 28,31,15,0,0,248,254,62,0,0,0,0,0,15,15,12,0,0,0,0,0,0,0,0,0,254,254,0,0,0,0,0
    DEFB 0,15,15,0,254,248,192,0,0,0,0,0,0,0,0,1,63,255,240,0,0,3,7,7,0,0,0,0,0,0,0,0
    DEFB 1,3,15,63,3,2,0,0,128,128,128,0,0,0,0,0,0,0,0,1,0,1,3,14,28,56,240,192,3,7,6,14
    DEFB 28,56,48,112,224,192,128,0,0,0,0,0,224,120,30,7,0,0,0,0,0,0,0,128,240,62,7,0,0,0,0,0
    DEFB 0,0,192,252,15,0,0,0,0,0,0,0,192,255,7,0,0,0,0,0,0,0,255,7,0,0,0,0,0,0,255,224
    DEFB 0,0,0,0,3,255,224,0,0,0,0,0,0,0,0,0,0,0,3,63,0,0,0,1,15,124,224,0,240,0,0,0
    DEFB 0,0,0,0,7,30,120,224,0,0,0,0,0,1,3,7,15,15,15,15,0,0,60,114,127,249,255,253,15,15,15,15
    DEFB 15,143,143,143,0,144,248,204,252,228,252,4,252,228,252,228,252,228,252,228,0,0,0,0,0,0,60,102,243,252,255,252
    DEFB 255,252,127,124,143,143,143,143,143,143,143,143,127,112,127,124,127,124,127,0,143,223,223,223,223,223,223,0,28,228,252,228
    DEFB 253,229,253,237,254,251,255,251,239,243,255,243,253,13,253,205,253,205,253,0,255,243,255,243,254,194,254,0,0,1,2,1
    DEFB 2,0,15,31,0,0,16,8,16,0,255,255,0,31,59,123,91,123,59,7,0,255,255,207,183,183,207,255,0,0,8,16
    DEFB 8,0,255,255,0,128,64,128,64,0,240,248,0,255,255,243,237,237,243,255,0,248,220,222,218,222,220,224,15,7,3,0
    DEFB 1,3,3,6,255,255,255,0,192,102,55,31,0,63,127,0,255,255,0,0,0,255,255,0,255,255,0,0,255,255,255,0
    DEFB 3,102,236,248,240,224,192,0,128,192,192,96,0,252,254,0,255,255,0,0,0,0,0,0,0,2,62,127,0,0,0,0
    DEFB 29,255,191,223,123,127,123,127,63,127,127,0,226,157,254,66,255,223,253,0,0,0,0,0,187,255,255,255,0,0,0,0
    DEFB 0,240,254,222,196,243,255,255,255,191,255,5,126,174,240,254,222,254,254,246,15,15,14,14,14,14,15,15,192,192,192,192
    DEFB 192,192,192,64,14,30,30,30,31,15,22,0,192,192,192,192,192,202,202,0,0,1,3,3,3,3,3,3,0,208,112,112
    DEFB 48,112,240,240,3,3,3,2,3,163,162,0,112,112,112,120,248,248,120,0,3,15,63,14,28,56,124,254,192,240,252,112
    DEFB 56,28,62,127,120,120,56,126,255,14,15,7,30,30,28,126,255,112,112,160,7,31,6,14,28,126,255,56,224,248,224,112
    DEFB 56,126,255,28,120,120,124,255,28,14,15,15,30,30,62,255,56,112,112,240,0,0,0,36,7,156,255,255,0,0,0,144
    DEFB 128,192,248,248,255,0,45,45,45,45,45,45,248,0,160,160,160,160,160,160,0,0,0,0,0,1,0,0,4,6,39,23
    DEFB 0,15,159,25,0,0,0,0,0,1,3,7,20,89,63,3,127,255,207,191,32,96,228,232,0,240,249,152,0,0,0,0
    DEFB 0,128,0,0,40,154,252,192,254,255,243,253,0,0,0,0,0,128,192,224,45,45,45,45,45,45,45,45,160,160,160,161
    DEFB 161,160,161,161,45,45,45,255,255,255,255,0,160,161,161,248,249,249,248,0,0,0,0,251,251,0,251,251,0,0,0,247
    DEFB 247,5,240,240,0,251,251,0,251,251,0,0,0,240,240,5,247,247,0,0,7,14,14,7,3,0,0,0,127,126,252,60
    DEFB 190,63,55,119,0,0,0,0,15,31,0,63,119,247,231,0,255,255,0,255,254,126,63,60,125,252,236,238,224,112,112,224
    DEFB 192,0,0,0,238,239,231,0,255,255,0,255,0,0,0,0,240,248,0,252,7,15,31,28,24,28,28,31,128,192,224,224
    DEFB 96,224,224,224,20,31,27,31,31,63,0,90,160,224,96,224,224,240,0,80,0,1,1,15,15,1,1,1,224,240,176,30
    DEFB 30,176,176,240,1,1,1,1,1,3,0,0,240,240,176,240,240,248,0,0,0,0,1,3,3,1,3,3,0,120,252,254
    DEFB 190,220,222,254,2,3,7,0,45,0,0,0,238,254,255,0,32,0,0,0,0,1,1,1,1,1,1,1,252,254,182,254
    DEFB 122,254,166,254,1,1,3,0,9,0,0,0,254,254,255,0,104,0,0,0,30,63,109,127,51,30,127,0,0,0,128,191
    DEFB 183,183,183,0,0,0,0,255,189,189,189,0,0,0,0,192,246,254,246,0,255,255,0,127,64,94,82,82,255,255,0,255
    DEFB 129,189,165,165,94,76,94,64,127,0,255,0,189,153,189,129,255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2
    DEFB 254,0,255,0,0,15,63,127,255,199,147,199,0,0,0,0,3,15,31,63,255,127,112,63,31,192,247,251,0,240,252,254
    DEFB 255,227,201,227,255,254,14,252,248,3,239,223,0,0,0,0,192,240,248,252,61,57,59,59,59,60,31,15,253,254,223,175
    DEFB 223,254,3,254,3,15,63,61,0,127,255,0,255,255,255,239,0,255,255,0,191,127,251,245,251,127,192,127,188,156,220,220
    DEFB 220,60,248,240,255,255,255,247,0,255,255,0,192,240,252,188,0,254,255,0,0,4,4,4,4,4,4,4,4,4,4,4
    DEFB 4,4,4,4,6,6,6,6,66,66,4,4,70,70,70,70,70,70,69,69,69,69,6,6,6,6,6,6,6,69,69,69
    DEFB 69,6,6,6,6,6,6,6,6,6,6,6,5,5,5,5,5,5,5,5,7,7,7,7,7,7,7,7,7,7,7,7
    DEFB 7,7,7,7,7,7,7,7,7,7,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,5,5,5,5,5,5,5,5,7,7,5,5,7,7,5,5
    DEFB 6,6,5,5,6,6,6,6,7,7,6,6,7,7,7,7,7,7,7,7,7,5,5,5,5,5,5,5,5,68,68,68
    DEFB 68,68,68,68,68,7,7,7,7,70,70,71,71,70,70,71,71,7,7,7,7,7,7,7,7,71,71,7,7,71,71,7
    DEFB 7,7,7,7,7,7,7,7,7,5,5,5,5,5,5,5,5,7,7,7,7,7,7,5,5,7,5,5,5,5,5,5
    DEFB 5,5,5,7,7,5,5,7,7,1,2,3,4,1,5,3,6,7,8,9,10,0,0,0,0,1,11,12,13,14,2,15
    DEFB 4,7,5,15,6,14,5,15,6,16,17,18,19,20,21,0,0,0,0,0,0,22,0,0,0,1,8,12,10,0,0,0
    DEFB 22,14,2,9,10,1,23,12,13,14,23,9,13,14,11,9,13,14,8,9,10,0,0,24,25,0,0,22,0,26,27,28
    DEFB 29,0,22,0,0,0,0,0,24,0,0,25,0,0,26,0,28,27,0,29,0,30,31,32,33,0,0,34,35,0,36,0
    DEFB 37,38,39,40,0,41,42,43,44,45,46,47,48,49,50,51,52,53,0,54,55,1,11,3,6,56,57,58,59,60,61,62
    DEFB 63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,0,80,81,82,83,0,84,85,22,0,24,25,0,86,87
    DEFB 88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,0,0,105,0,106,107,0,108,109,110,111,112,113,114,115
    DEFB 116,117,118,119,120,121,122,123,124,125,0,0,0,0,0,0,126,0,127,128,129,130,131,0,0,93,97,0,0,132,133,0
    DEFB 0,134,0,135,136,0,0,137,0,0,138,0,139,140,141,0,0,0,142,143,144,145,146,0,147,148,149,150,151,152,153,154
    DEFB 0,154,0,155,156,157,158,0,0,159,0,160,0,161,162,163,164,0,165,0,166,167,0,168,0,169,170,171,172,173,174,175
    DEFB 176,0,177,0,178,179,0,180,0,181,182,183,184,0,185,0,186,0,0,187,188,189,190,0,191,0,192,193,194,195,196,197
    DEFB 198,199,0,200,201,202,203,199,0,0,0,204,205,206,0,207,0,0,208,0,0,209,210,0,211,0,0,212,213,0,0,115
    DEFB 119,0,0,214,215,216,217,218,0,219,0,0,0,0,220,221,222,223,0,224,225,14,8,15,4,226,227,228,229,230,231,232
    DEFB 233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,245,248,22,26,0,28,249,250,251,252,253,254,255,0,1,2,3
    DEFB 4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35
    DEFB 36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,0,0,61,62,0,0,63
    DEFB 64,65,66,67,68,66,69,68,70,0,71,72,73,74,0,75,76,77,78,79,80,81,82,83,84,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,64,85,85,85,85,85,85,85,85,85,85,85,85,85,85,85,80,80,85,85,84,81,85,85,170,170,170
    DEFB 0,170,170,170,170,170,170,170,0,170,0,170,170,170,170,170,80,0,170,0,64,16,136,34,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,80,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,170,170
    DEFB 170,170,170,170,170,170,170,136,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,0,6,6,2,3,3,4,7,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,3,3,8,10,8,10,8,9,8,10,8,10,8,11,3,3,3,3,3,3,3,3,3,12,3,13,3,3
    DEFB 3,3,3,3,3,3,3,3,11,3,3,12,3,3,3,3,11,14,3,3,15,16,14,3,3,15,16,17,16,14,3,3
    DEFB 15,18,3,3,8,10,8,3,3,8,10,8,10,8,11,3,4,18,19,11,3,3,20,3,3,3,3,3,3,3,3,3
    DEFB 4,18,21,3,3,3,3,3,11,3,3,3,22,3,3,3,4,17,16,16,16,14,3,3,15,16,16,16,16,16,16,16
    DEFB 17,0,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,6,6,6,6,6,6,2,3,3,4,7,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,3,3,8,10,8,10,8,9,8,3,3,11,3,3,3,3,3,11,3,3,3,3,3,11
    DEFB 3,3,3,3,3,3,3,3,20,3,3,3,3,3,3,3,3,3,3,15,16,14,3,3,3,3,15,16,16,16,16,16
    DEFB 16,3,3,8,10,8,3,3,3,3,8,10,8,10,8,10,8,13,3,3,3,13,3,3,3,13,3,3,3,13,23,24
    DEFB 4,3,3,20,3,3,3,3,3,3,3,3,3,3,25,26,4,16,16,16,16,16,14,3,3,15,16,16,16,16,16,16
    DEFB 17,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,6,6,6,6,2,3,3,4,7,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,3,3,8,10,8,10,8,9,8,10,8,18,3,3,3,3,3,3,3,3,3,11,3,3,3,3
    DEFB 4,18,3,3,3,3,3,3,3,3,3,3,13,3,3,22,4,18,3,3,27,28,3,3,29,30,3,3,15,14,3,3
    DEFB 4,18,3,3,31,32,11,3,33,34,3,3,8,10,3,3,35,18,19,3,3,3,3,3,3,3,3,11,3,3,3,11
    DEFB 3,18,21,3,22,3,3,3,13,3,3,3,22,3,3,3,3,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,18,3,3,3,3,3,3,3,3,3,3,3,3,3,3
    DEFB 3,18,3,11,3,3,3,3,13,3,3,3,3,3,3,11,3,17,16,14,3,3,3,15,16,16,14,11,3,3,15,16
    DEFB 16,8,9,8,3,3,13,8,9,8,10,3,3,3,8,10,8,3,3,11,3,3,3,3,3,11,3,3,3,13,23,24
    DEFB 4,3,3,3,3,3,3,3,3,3,22,3,36,37,25,26,4,16,16,16,16,16,14,3,3,15,16,14,38,39,15,16
    DEFB 17,0,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,6,6,6,6,6,6,2,3,3,4,7,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,3,3,8,10,8,10,8,9,8,11,3,3,3,3,3,3,3,3,20,3,3,11,3,3
    DEFB 3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,14,3,3,15,14,3,22,40,41,3,3,15,16,14,13
    DEFB 3,18,11,3,8,10,11,3,42,43,3,3,8,10,8,3,3,18,19,3,3,3,3,3,3,3,3,3,3,11,3,3
    DEFB 3,18,21,3,3,3,3,3,3,3,3,3,3,3,3,3,13,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,3,3,3,20,3,3,12,3,22,3,3,3,3,3,11
    DEFB 4,3,3,3,3,3,3,12,3,3,3,3,3,3,3,3,4,3,3,3,15,16,16,17,16,16,16,16,16,14,3,3
    DEFB 4,3,3,20,8,10,8,10,8,10,8,10,8,10,3,3,4,13,3,3,3,3,3,3,3,3,3,3,11,3,3,44
    DEFB 4,3,3,3,3,11,3,3,22,3,3,3,3,3,3,21,4,16,16,16,16,16,16,16,16,14,3,3,15,16,16,16
    DEFB 17,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,6,6,6,2,3,3,4,7,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,3,3,8,10,8,10,8,9,8,10,8,10,18,3,3,3,3,20,3,3,13,3,3,3,3,3,3
    DEFB 3,18,3,3,3,3,3,3,3,3,3,3,3,3,11,3,13,18,3,11,3,15,16,14,3,3,15,16,16,14,3,3
    DEFB 15,18,3,3,13,8,10,8,13,3,8,10,8,10,3,3,4,18,19,3,45,46,47,48,49,50,3,3,3,22,3,3
    DEFB 4,18,21,3,51,52,53,54,55,56,3,3,13,3,3,3,4,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17,0,0,0,0,0,0,0,0,1,2,3,3,4,5,0,0,6,6,6,6,6,6,6,6,6,2,3,3,4,7,6
    DEFB 6,8,9,8,10,8,9,8,10,8,9,3,3,8,9,8,10,3,3,3,3,3,3,13,3,12,3,3,3,3,3,3
    DEFB 3,3,11,3,3,3,3,3,3,12,3,13,3,3,11,3,13,16,16,16,14,3,3,3,15,17,16,16,14,3,3,3
    DEFB 3,8,9,8,10,3,3,3,8,9,8,10,8,3,3,3,3,18,23,24,3,3,3,3,20,3,3,3,3,3,3,13
    DEFB 3,18,25,26,3,3,13,3,3,3,13,3,3,3,3,3,3,17,16,16,16,14,3,3,15,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,11,3,3,3,3,3,11,3,3,3,3,3,3,3,3
    DEFB 4,3,3,3,22,57,58,59,60,61,62,63,13,3,3,3,4,16,16,14,64,65,66,67,68,69,70,71,72,15,16,16
    DEFB 17,8,9,8,73,74,75,76,13,77,78,79,80,8,9,8,10,11,3,22,81,82,83,84,85,86,87,88,89,11,3,3
    DEFB 3,3,3,3,3,90,91,92,93,94,95,96,3,3,3,3,13,16,16,16,16,16,16,16,16,16,16,14,3,3,15,16
    DEFB 16,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,6,6,6,6,6,2,3,3,4,7,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,3,3,8,10,8,10,8,9,8,10,18,20,3,3,3,3,13,3,3,3,3,3,3,3,3
    DEFB 4,18,3,3,3,3,3,3,3,3,11,3,3,3,3,3,4,18,3,3,97,98,11,3,97,98,3,3,97,98,3,3
    DEFB 4,99,3,3,100,101,3,3,100,101,22,3,100,101,3,3,4,13,3,3,3,3,3,11,3,13,3,3,3,11,3,19
    DEFB 4,3,3,3,3,3,3,3,3,3,3,3,3,3,3,21,4,16,16,14,3,3,15,16,16,16,16,16,16,16,16,16
    DEFB 17,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,9,8,10,8,9,8,10,8,9,8,10,3,3,3,3,3,3,3,3,3,3,12,3,11,3,13
    DEFB 3,3,11,3,3,3,13,3,3,3,11,12,3,3,3,3,3,16,16,14,3,3,102,103,3,3,15,17,16,14,3,3
    DEFB 3,8,9,8,3,3,104,105,3,3,8,9,8,10,3,3,3,18,23,24,3,11,3,13,3,3,3,3,3,3,3,3
    DEFB 3,18,106,26,3,3,3,3,3,3,3,3,3,3,22,3,3,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,6,6,6,6,6,2,3,3,4,7,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,3,3,8,10,8,10,8,9,8,10,3,3,3,3,3,3,3,3,3,3,3,3,11,3,3
    DEFB 4,3,13,3,3,3,13,3,3,3,13,3,3,3,3,3,4,3,3,3,97,98,3,3,107,108,3,3,97,98,11,3
    DEFB 4,3,3,3,100,101,3,3,109,110,3,3,100,101,3,3,4,3,3,11,3,3,3,3,3,3,3,3,3,11,3,19
    DEFB 4,3,3,3,3,3,13,3,3,3,3,3,3,3,13,21,4,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,18,13,3,3,3,3,3,3,22,3,3,20,3,3,3
    DEFB 4,18,3,3,3,3,3,3,13,3,3,3,3,3,13,3,4,18,3,3,15,16,16,16,16,16,16,14,3,3,3,3
    DEFB 4,18,3,3,8,10,8,10,8,10,8,10,3,3,3,3,35,18,19,3,3,13,3,12,3,11,3,3,3,3,3,111
    DEFB 3,18,21,3,3,3,3,12,3,3,3,3,3,3,22,112,13,17,16,16,16,16,16,17,16,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,18,13,3,3,3,3,3,3,22,3,3,20,3,3,3
    DEFB 4,18,3,3,3,3,3,3,13,3,3,3,3,3,13,3,4,18,3,3,15,16,16,16,16,16,16,14,3,3,3,3
    DEFB 4,18,3,3,8,10,8,10,8,10,8,10,3,3,3,3,35,18,19,3,3,13,3,12,3,11,3,3,3,3,3,3
    DEFB 3,18,21,3,3,3,3,12,3,3,3,3,3,3,22,3,13,17,16,16,16,16,16,17,16,16,16,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,1,2,3,3,4,5,0,0,0,6,6,6,6,6,6,6,6,2,3,3,4,7,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,3,3,8,10,8,10,8,18,3,3,3,12,3,3,3,3,3,3,3,3,3,22
    DEFB 3,18,3,3,11,12,3,3,11,3,3,3,11,3,3,3,3,18,3,3,15,17,16,14,3,3,15,16,16,14,3,3
    DEFB 3,99,3,3,8,10,8,10,3,3,8,10,8,10,3,3,11,3,3,3,20,3,3,13,3,3,3,3,3,3,3,3
    DEFB 3,3,3,3,3,3,3,3,36,37,3,13,3,3,13,3,3,16,16,16,16,16,16,14,38,39,15,16,16,16,16,16
    DEFB 16,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,10,8,9,8,10,3,3,3,3,3,3,11,3,3,3,3,3,3,3,11
    DEFB 4,3,3,3,13,3,3,3,3,3,3,3,3,3,3,3,4,3,3,113,10,3,3,3,114,115,3,13,40,41,3,3
    DEFB 4,3,3,116,117,3,11,3,118,119,3,3,42,43,3,3,4,3,3,3,3,3,3,13,3,3,3,3,3,3,3,44
    DEFB 4,3,13,3,3,3,3,3,3,3,3,3,13,3,3,21,4,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17,0,0,0,1,2,3,3,4,5,0,0,0,0,0,0,0,6,6,6,6,2,3,3,4,7,6,6,6,6,6,6
    DEFB 6,8,9,8,10,8,3,3,8,9,8,10,8,9,8,10,8,18,3,3,3,3,3,3,3,3,3,3,3,3,3,3
    DEFB 3,18,3,3,11,3,3,3,3,3,3,3,11,3,3,3,11,18,3,3,120,121,3,3,120,121,3,3,120,121,3,3
    DEFB 15,18,3,3,122,123,22,3,122,123,3,3,122,123,3,3,4,18,19,13,3,3,3,3,3,3,3,3,20,3,3,22
    DEFB 4,18,21,3,3,3,3,3,11,3,3,3,3,3,13,3,4,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17,0,0,0,0,0,0,0,0,0,1,2,3,3,4,5,0,6,6,6,6,6,6,6,6,6,6,2,3,3,4,7
    DEFB 6,8,9,8,10,8,10,8,9,8,10,8,3,3,8,10,8,3,3,3,3,3,3,3,3,3,3,11,3,3,3,22
    DEFB 4,3,3,3,3,3,3,3,13,3,3,3,3,3,3,3,4,14,3,11,120,121,3,3,124,125,3,3,120,121,3,3
    DEFB 4,18,3,3,122,123,3,3,126,127,13,3,122,123,3,3,4,18,19,3,3,3,3,3,3,3,3,3,3,3,3,11
    DEFB 4,18,21,20,3,11,3,3,3,3,3,3,11,3,3,3,4,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17,0,1,2,3,3,4,5,0,0,0,0,0,0,0,0,0,6,6,2,3,3,4,7,6,6,6,6,6,6,6,6
    DEFB 6,8,9,8,3,3,8,9,8,10,8,9,8,10,8,9,8,18,3,3,3,3,3,3,3,3,3,3,20,3,3,3
    DEFB 3,18,11,3,3,3,11,3,3,3,3,3,3,3,13,3,3,18,3,22,3,3,3,3,128,129,3,3,3,3,3,3
    DEFB 15,18,3,3,3,3,3,3,130,131,11,3,3,3,3,3,4,18,19,3,3,3,3,11,3,3,3,3,3,3,3,3
    DEFB 4,18,21,3,3,3,3,3,3,3,22,3,3,11,3,3,4,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16
    DEFB 17
    SECTION BANK_3
    DEFB 12,192,60,206,2,208,202,211,188,212,174,213,0,0,0,0,0,0,0,0,127,127,96,127,127,0,255,255,240,240,48,240
    DEFB 240,0,255,255,252,0,0,8,4,4,0,0,15,31,63,0,55,55,55,0,240,248,252,0,184,184,184,0,255,192,192,192
    DEFB 192,128,0,0,255,255,255,127,127,127,127,127,255,255,255,252,248,243,231,236,255,255,255,63,31,47,135,215,255,255,255,254
    DEFB 254,254,254,254,0,0,0,0,0,0,0,1,0,0,5,15,62,127,191,253,31,255,255,255,255,199,120,0,248,255,255,255
    DEFB 255,227,30,0,0,0,160,240,124,254,253,191,0,0,0,0,0,0,0,128,61,61,61,0,127,255,0,119,119,119,0,125
    DEFB 125,125,0,119,184,184,184,0,254,255,0,188,252,0,0,80,40,4,0,0,188,188,0,220,220,220,0,188,127,127,127,127
    DEFB 127,126,126,126,236,231,240,251,0,127,225,204,126,126,126,127,127,125,56,16,222,225,127,0,255,252,248,112,199,151,55,119
    DEFB 55,135,252,113,254,254,254,254,254,254,254,254,7,215,215,31,255,127,62,28,254,254,254,254,254,124,56,16,3,7,15,11
    DEFB 28,63,62,63,61,70,120,250,250,252,252,0,246,236,208,160,64,64,128,0,0,0,63,0,127,64,255,0,111,55,11,5
    DEFB 2,2,1,0,0,0,252,0,254,2,255,0,192,224,240,208,56,252,124,252,188,98,30,95,95,63,63,0,119,119,0,255
    DEFB 255,0,247,247,255,0,255,0,255,128,128,128,247,0,251,251,251,0,255,255,188,188,0,255,255,0,222,222,222,0,223,223
    DEFB 223,0,255,255,255,0,255,0,254,0,0,0,252,252,252,252,252,252,252,0,1,1,3,0,7,4,15,0,255,0,255,0
    DEFB 255,0,255,0,31,16,63,0,127,64,255,0,128,128,192,0,224,32,240,0,248,8,252,0,254,2,255,0,63,63,63,63
    DEFB 63,63,63,0,0,0,2,74,110,44,56,0,225,225,33,225,225,1,225,225,0,0,0,2,4,0,0,255,31,27,27,27
    DEFB 27,27,31,225,24,24,24,126,24,24,24,24,53,94,107,29,6,58,47,1,232,188,214,120,32,244,94,128,0,0,0,0
    DEFB 0,0,3,15,0,0,0,0,0,0,192,240,31,0,11,15,12,7,0,63,248,0,64,192,192,128,0,240,1,1,1,1
    DEFB 1,1,1,1,6,11,13,3,0,0,0,0,160,208,112,128,0,0,0,0,127,108,111,44,15,7,31,60,248,216,220,206
    DEFB 192,128,224,240,56,48,48,112,0,0,255,0,112,48,48,56,0,0,255,0,2,3,7,23,31,59,53,55,0,0,32,160
    DEFB 176,248,184,120,31,0,115,31,115,0,255,0,176,0,204,184,204,0,255,0,1,3,3,7,15,15,29,24,0,0,32,32
    DEFB 96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240
    DEFB 0,248,252,0,0,16,16,16,16,16,0,0,0,0,0,0,0,0,0,252,135,135,128,135,135,128,135,135,248,216,216,218
    DEFB 220,216,248,135,7,63,127,255,255,255,255,0,31,31,31,31,31,31,31,0,252,252,60,132,196,248,255,254,15,3,3,3
    DEFB 3,0,255,47,227,227,227,227,227,227,227,0,224,252,252,252,252,252,252,0,240,0,0,0,0,0,255,240,128,128,128,129
    DEFB 131,28,232,8,0,0,0,0,127,64,94,94,0,0,0,0,254,2,122,122,0,0,0,0,127,64,92,88,0,0,0,0
    DEFB 254,2,58,122,0,0,0,0,127,64,64,64,0,0,0,0,254,2,2,2,126,62,166,192,248,255,252,252,32,32,32,32
    DEFB 0,255,15,3,60,132,196,248,255,254,126,62,16,16,16,16,0,255,240,0,8,8,9,3,28,224,128,128,0,0,0,0
    DEFB 255,240,16,16,128,129,131,28,232,8,8,8,94,94,64,64,64,94,94,46,54,22,26,10,12,4,2,3,122,122,2,2
    DEFB 2,122,122,116,80,65,67,71,79,94,92,40,108,104,88,80,48,32,64,192,48,17,27,11,13,4,2,3,242,226,194,130
    DEFB 10,26,58,116,64,71,71,78,76,78,71,39,236,232,216,144,48,32,64,192,48,16,24,11,13,5,2,3,2,226,226,114
    DEFB 50,114,226,228,12,8,24,208,176,160,64,192,166,192,248,255,252,252,60,132,32,32,0,255,15,3,3,3,135,112,15,0
    DEFB 0,128,192,56,255,15,128,255,0,0,0,0,16,16,0,255,240,0,0,0,9,3,28,224,128,128,128,129,255,240,1,255
    DEFB 0,0,0,0,225,14,240,0,0,1,3,28,1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0,1,1,0,0
    DEFB 0,0,0,0,128,128,0,0,0,0,0,0,1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0,128,128,128,128
    DEFB 128,128,128,128,3,3,3,3,3,7,0,0,0,128,192,224,240,248,96,56,0,1,3,7,15,31,6,28,192,192,192,192
    DEFB 192,224,0,0,29,13,1,1,1,1,1,1,255,0,1,1,1,127,127,127,1,1,0,0,0,0,0,0,1,1,129,65
    DEFB 97,49,17,9,255,0,128,128,128,254,254,254,184,176,128,128,128,128,128,128,128,128,129,130,134,140,136,144,128,128,0,0
    DEFB 0,0,0,0,0,0,0,12,28,56,96,192,5,6,3,0,0,0,0,0,160,96,192,0,0,0,0,0,0,0,0,48
    DEFB 56,28,6,3,15,15,15,0,0,63,127,255,255,255,255,0,0,223,223,223,255,255,255,0,0,253,253,253,240,240,240,0
    DEFB 0,252,254,255,1,0,15,31,63,0,255,255,251,251,251,251,251,251,251,0,255,0,247,247,247,0,255,255,223,0,255,255
    DEFB 255,0,255,255,0,0,4,6,14,14,30,29,16,24,56,57,125,253,254,222,253,0,127,127,127,0,255,255,0,8,12,28
    DEFB 156,222,239,247,0,0,0,0,64,96,112,112,128,0,240,248,252,0,255,255,223,223,223,223,223,223,223,0,61,59,59,27
    DEFB 13,7,0,63,142,167,119,115,174,126,0,191,127,127,0,247,247,247,0,0,115,107,93,93,215,254,0,253,120,184,184,176
    DEFB 96,192,0,248,0,0,0,0,0,0,7,15,0,0,0,0,0,0,224,240,11,10,15,6,7,3,0,62,208,80,240,96
    DEFB 224,192,0,124,0,0,0,0,0,0,32,240,126,111,104,107,107,107,43,11,126,246,22,214,215,211,208,208,11,15,6,6
    DEFB 14,0,255,0,208,240,96,96,112,0,255,0,1,0,0,127,255,63,15,3,240,96,0,254,255,254,248,192,3,7,15,31
    DEFB 0,255,255,0,192,224,240,248,0,255,255,0,0,15,127,255,255,255,255,0,191,63,15,128,240,239,239,239,188,188,188,156
    DEFB 0,224,255,248,4,4,4,4,4,0,255,0,127,127,127,127,127,127,127,0,143,143,143,143,143,143,143,0,254,16,16,16
    DEFB 16,0,255,254,0,0,0,0,0,0,255,128,240,241,241,241,241,241,241,0,0,240,254,254,254,254,254,0,64,64,64,64
    DEFB 64,7,252,4,0,0,0,1,14,240,0,0,24,36,24,152,212,212,173,146,255,0,217,217,0,255,127,0,3,5,3,69
    DEFB 169,169,41,17,255,0,219,219,0,255,255,0,111,15,128,240,191,191,191,63,248,248,24,8,224,191,188,188,15,128,240,239
    DEFB 239,239,111,15,188,156,0,224,255,248,248,248,0,0,0,0,0,255,4,4,96,96,96,96,0,255,127,0,0,0,0,0
    DEFB 0,255,254,16,128,128,128,128,0,255,0,0,4,4,4,0,7,252,64,64,0,0,1,14,240,0,0,0,64,64,64,7
    DEFB 252,4,4,4,0,1,14,240,0,0,0,0,0,0,0,0,0,0,0,2,0,0,0,1,7,23,119,251,3,3,25,61
    DEFB 126,255,255,127,251,253,252,248,241,71,159,62,0,7,111,239,247,247,247,250,111,239,239,239,239,239,247,0,240,131,31,127
    DEFB 248,192,0,0,63,255,255,0,0,0,0,0,238,239,239,239,239,239,255,0,0,224,238,207,223,223,223,63,252,255,255,0
    DEFB 0,0,0,0,15,193,248,254,31,3,0,0,0,0,0,128,192,216,222,191,191,127,127,30,142,225,249,124,128,160,120,124
    DEFB 254,255,254,253,0,0,0,0,0,0,128,192,128,240,191,191,191,63,15,128,24,8,224,191,188,188,188,156,240,239,239,239
    DEFB 111,15,128,240,0,224,255,248,248,248,24,8,4,0,7,252,64,64,64,64,1,14,240,0,0,0,0,1,64,7,252,4
    DEFB 4,4,4,0,14,240,0,0,0,0,1,14,3,7,15,31,31,15,39,121,0,0,0,1,0,3,3,3,126,254,254,252
    DEFB 252,25,225,251,62,152,233,243,231,206,156,188,120,240,192,128,0,0,0,0,56,112,112,224,192,192,128,128,24,24,0,251
    DEFB 251,24,24,24,30,15,3,1,0,0,0,0,123,23,143,207,231,115,57,60,28,14,14,7,3,3,1,1,192,224,240,248
    DEFB 240,204,156,126,254,127,127,63,56,135,159,223,0,0,0,0,128,192,192,192,191,191,191,63,15,128,240,239,224,191,188,188
    DEFB 188,156,0,224,224,63,1,0,0,128,112,15,63,0,255,0,0,0,0,224,0,255,4,4,4,4,4,0,0,255,127,0
    DEFB 0,0,0,0,255,0,192,127,0,0,0,0,255,127,0,255,0,0,0,0,0,255,254,16,16,16,16,0,0,255,0,0
    DEFB 0,0,0,0,255,254,0,255,0,0,0,0,255,0,3,254,0,0,0,0,7,252,64,64,64,64,64,7,240,0,0,0
    DEFB 0,1,14,240,252,0,255,0,0,0,0,7,7,252,128,0,0,1,14,240,3,7,7,7,0,15,15,15,243,243,247,231
    DEFB 230,6,238,238,15,15,15,15,15,15,15,0,238,238,238,238,206,206,206,14,128,0,0,0,0,0,0,0,24,24,0,251
    DEFB 24,24,24,0,1,0,0,0,0,0,0,0,207,207,239,231,96,103,119,119,192,224,224,0,224,240,240,240,119,119,119,112
    DEFB 115,115,115,112,240,240,240,0,240,240,240,0,0,3,0,0,0,3,0,0,2,0,0,0,0,0,0,1,0,248,8,8
    DEFB 8,240,0,0,0,255,128,128,128,255,0,0,63,32,32,32,63,0,0,252,241,17,17,17,225,0,0,127,0,199,68,68
    DEFB 68,135,0,0,0,254,2,2,2,252,0,0,255,0,0,0,255,0,0,227,143,136,136,136,15,0,0,255,0,63,32,32
    DEFB 32,63,0,0,0,241,17,17,17,225,0,0,252,4,4,4,248,0,0,31,127,64,64,64,127,0,0,248,0,255,0,0
    DEFB 0,255,0,0,0,143,136,136,136,15,0,0,227,34,34,34,195,0,0,255,255,1,1,1,254,0,0,199,0,192,0,0
    DEFB 0,192,0,0,0,0,0,0,0,0,0,128,4,4,4,248,0,0,31,16,64,64,64,127,0,0,248,8,16,16,31,0
    DEFB 0,126,2,0,8,8,240,0,0,63,32,0,34,34,34,195,0,0,255,128,1,1,1,254,0,0,199,68,128,128,255,0
    DEFB 0,241,17,0,68,68,135,0,0,255,0,0,16,16,16,31,0,0,254,2,8,8,8,240,0,0,63,32,2,2,252,0
    DEFB 0,143,136,0,32,32,63,0,0,252,4,0,128,128,128,255,0,0,241,17,68,68,68,135,0,0,255,0,17,17,225,0
    DEFB 0,127,64,0,0,0,254,0,0,226,34,0,0,255,255,0,254,254,0,0,0,255,255,0,127,127,0,0,0,15,208,0
    DEFB 0,188,67,0,0,128,97,30,0,3,140,112,255,192,192,208,192,192,0,0,255,0,0,0,0,0,0,0,255,0,0,2
    DEFB 0,0,0,0,255,3,3,35,3,3,0,0,0,224,24,7,0,0,227,28,0,3,116,128,0,239,16,0,0,0,29,224
    DEFB 0,59,196,0,0,248,6,1,0,192,56,7,1,3,27,30,15,30,59,30,128,192,216,248,112,248,92,248,9,1,0,0
    DEFB 0,0,0,0,48,0,0,0,0,0,0,0,128,192,216,248,112,248,93,227,27,31,14,31,58,31,12,0,1,3,27,30
    DEFB 15,30,187,198,209,108,239,109,214,119,147,128,48,0,0,192,224,96,176,112,128,192,216,248,112,250,85,227,1,12,15,13
    DEFB 6,7,3,0,27,31,14,223,186,95,172,112,1,3,27,30,239,30,187,198,217,121,240,120,220,120,144,128,176,192,216,248
    DEFB 112,248,92,248,176,192,216,248,112,250,85,227,0,0,1,1,3,7,31,0,62,62,28,60,108,92,120,0,22,125,255,255
    DEFB 248,224,128,0,248,246,253,255,31,7,1,0,0,0,48,88,48,0,0,0,0,0,12,26,12,0,0,0,0,0,128,192
    DEFB 224,240,232,0,116,108,60,62,62,62,30,0,120,120,120,120,120,120,120,0,30,30,30,30,30,30,30,0,255,255,0,255
    DEFB 255,0,128,128,224,224,0,224,224,0,8,28,255,0,0,0,0,0,0,0,240,208,224,128,134,135,129,135,4,8,24,24
    DEFB 28,15,7,0,0,0,4,0,0,64,128,0,127,127,0,127,31,0,16,32,224,224,0,224,224,0,0,0,15,10,12,14
    DEFB 96,192,192,96,255,128,128,128,128,128,128,128,255,1,1,1,0,0,0,0,255,128,128,128,129,129,128,128,192,128,192,192
    DEFB 168,144,156,148,240,96,32,96,192,192,195,59,0,0,0,0,0,0,119,247,3,1,0,1,20,56,48,40,0,0,192,240
    DEFB 232,0,239,239,15,14,6,10,0,1,5,198,255,0,0,0,0,128,0,0,255,128,128,128,128,147,191,0,255,0,0,1
    DEFB 22,126,126,0,223,223,0,223,253,253,253,0,191,191,0,191,251,251,251,0,126,126,0,126,247,247,247,0,255,248,0,253
    DEFB 239,239,239,0,255,224,0,248,223,223,223,0,255,0,0,0,0,0,128,0,0,0,0,36,7,156,255,255,0,0,0,144
    DEFB 128,192,248,248,255,0,45,45,45,45,45,45,248,0,160,160,160,160,160,160,45,45,45,45,45,45,45,45,160,160,160,161
    DEFB 161,160,161,161,45,45,45,255,255,255,255,0,160,161,161,248,249,249,248,0,0,0,0,251,251,0,251,251,0,0,0,247
    DEFB 247,5,240,240,0,251,251,0,251,251,0,0,0,240,240,5,247,247,0,0,3,7,15,8,11,12,7,3,120,252,180,180
    DEFB 253,180,180,120,0,63,255,255,255,255,120,119,192,224,240,16,80,48,224,192,0,252,255,255,255,252,30,238,6,15,30,60
    DEFB 184,248,112,0,120,48,0,0,0,0,0,0,111,110,109,109,110,111,55,56,1,1,1,1,1,7,63,0,246,118,182,182
    DEFB 118,246,236,28,128,128,128,128,128,224,252,0,0,0,0,0,0,3,7,0,0,7,55,0,190,190,190,0,61,125,255,28
    DEFB 28,28,28,28,247,247,255,1,1,1,1,1,0,208,220,0,251,251,251,0,0,0,0,0,0,192,224,0,223,223,255,128
    DEFB 128,128,128,128,124,124,255,56,56,56,56,56,28,28,3,30,60,63,63,63,7,7,247,7,0,127,127,127,0,55,23,23
    DEFB 0,31,31,0,0,247,247,247,0,127,127,0,224,224,239,224,0,127,127,127,56,56,192,120,60,124,124,124,0,244,240,240
    DEFB 0,120,120,0,127,255,254,224,227,227,227,195,191,127,255,0,12,12,12,12,223,191,127,0,48,48,48,48,239,223,191,0
    DEFB 195,195,195,195,247,239,223,0,12,12,12,12,251,247,239,7,55,55,55,54,163,99,227,227,227,227,227,255,12,12,12,12
    DEFB 12,12,12,255,195,163,99,227,227,227,227,227,12,12,12,12,12,12,12,12,0,48,120,76,48,0,0,0,0,12,30,50
    DEFB 12,0,0,0,48,48,48,48,48,48,48,48,195,195,195,195,195,195,195,195,53,51,55,55,55,55,55,255,54,53,51,55
    DEFB 55,55,55,55,227,195,163,99,227,227,227,227,55,54,53,51,55,55,55,55,0,63,63,60,63,59,57,56,0,255,255,0
    DEFB 0,128,192,192,56,56,56,56,56,56,56,56,0,1,1,1,1,1,1,1,0,255,255,16,16,56,68,254,0,128,128,0
    DEFB 0,0,0,0,186,41,125,57,17,125,187,85,0,0,0,0,0,1,0,6,0,3,15,29,127,231,1,3,15,31,63,127
    DEFB 123,117,106,84,7,143,222,251,247,239,95,63,0,192,240,248,248,252,254,255,255,255,255,255,239,215,171,85,128,192,192,224
    DEFB 240,240,240,240,1,1,1,1,0,0,0,0,56,56,124,126,255,111,247,0,0,0,0,0,0,96,248,0,57,109,69,131
    DEFB 254,124,0,0,40,0,0,0,0,0,0,3,126,124,60,26,18,54,255,255,0,3,3,1,3,7,15,0,0,123,255,255
    DEFB 255,255,255,0,168,0,0,0,0,0,240,252,240,112,56,24,0,0,0,0,0,120,252,248,252,254,255,0,0,7,7,7
    DEFB 5,5,7,66,66,66,66,7,7,7,7,7,7,5,5,5,7,5,66,66,66,66,66,66,66,66,7,7,7,7,7,7
    DEFB 7,7,5,7,5,5,5,7,7,7,7,7,7,7,7,4,7,7,7,70,4,4,5,5,5,5,7,4,4,5,5,5
    DEFB 5,70,70,70,70,70,70,70,70,70,70,7,7,7,7,7,7,5,5,7,7,5,5,66,66,6,6,5,5,5,5,5
    DEFB 5,5,5,5,66,66,66,6,66,6,6,5,6,5,5,5,5,5,5,5,5,5,5,5,66,66,6,6,5,5,7,7
    DEFB 7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,70,70,7,70,70,7,7,70,70
    DEFB 7,70,70,7,7,7,7,6,7,7,7,7,6,6,6,6,7,5,5,5,7,7,5,5,7,7,5,5,65,65,65,65
    DEFB 5,5,5,5,5,5,5,5,5,5,5,5,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,5,5,5,5
    DEFB 5,5,5,5,7,7,7,7,7,7,6,7,7,7,7,7,7,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5
    DEFB 5,7,7,7,7,7,6,7,7,7,7,7,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,7,7,65,65,6,6,6,6,65,65,65,65,4,4,4,4
    DEFB 4,4,4,4,4,4,4,4,4,4,4,4,5,5,5,5,66,66,5,5,5,5,7,7,7,7,70,70,7,7,7,7
    DEFB 7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,6,6
    DEFB 7,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,7,7,5,5,7,7,5,3,3,3,3,3,3,3,3,3
    DEFB 3,66,66,3,3,3,3,3,3,6,6,6,6,6,6,6,67,67,67,67,67,67,67,6,6,6,6,67,67,7,7,67
    DEFB 67,7,1,2,3,4,1,2,5,6,1,2,3,6,1,2,7,8,1,2,9,10,1,2,4,5,1,2,3,11,1,2
    DEFB 12,13,1,2,14,15,1,2,16,4,6,17,3,18,19,20,21,6,6,20,3,6,22,23,24,25,26,27,28,29,17,19
    DEFB 18,21,6,30,3,31,32,0,0,33,0,34,35,0,36,17,37,18,6,38,39,40,41,20,42,43,6,20,39,43,38,41
    DEFB 40,42,6,44,39,44,45,46,47,46,46,48,46,49,50,38,50,40,0,51,0,0,0,0,0,0,0,0,0,51,1,52
    DEFB 53,54,1,2,55,6,1,2,56,57,58,59,60,61,0,0,0,0,0,62,53,54,63,64,39,43,65,66,67,68,69,70
    DEFB 71,72,0,0,73,74,75,76,77,78,51,0,0,0,0,79,53,80,1,2,53,80,81,2,82,80,83,84,85,86,87,88
    DEFB 89,90,1,83,3,85,84,87,86,89,88,2,90,6,1,2,3,91,1,2,92,93,1,2,94,95,1,2,96,6,1,2
    DEFB 3,7,1,2,8,9,1,2,10,6,97,98,99,55,100,101,102,103,6,97,3,99,98,100,55,102,101,20,103,6,6,104
    DEFB 3,105,106,107,108,109,110,111,112,113,114,20,115,6,6,22,3,24,23,26,25,28,27,20,29,6,116,117,118,119,120,121
    DEFB 122,123,6,116,39,118,117,120,119,122,121,20,123,43,6,124,39,43,125,126,39,43,127,128,39,43,129,20,39,43,1,2
    DEFB 3,56,1,2,57,6,1,2,3,55,6,63,39,43,64,20,39,43,130,79,82,80,1,2,3,131,1,2,132,0,1,2
    DEFB 0,133,1,2,134,6,6,0,3,0,135,136,137,138,139,140,141,142,0,20,0,6,6,0,39,43,143,144,39,43,145,146
    DEFB 39,43,0,20,39,43,130,62,82,54,1,2,57,55,0,0,51,0,0,0,0,73,0,0,74,0,51,75,0,77,76,0
    DEFB 78,0,1,2,3,0,1,2,147,148,1,2,149,150,1,2,0,6,1,2,91,92,1,2,93,94,1,2,95,96,6,151
    DEFB 3,152,153,154,155,156,157,153,158,159,160,20,152,6,104,106,105,108,107,110,109,112,111,114,113,115,6,161,39,152,162,163
    DEFB 164,164,165,166,164,164,161,20,152,43,124,125,39,43,126,127,39,43,128,129,39,43,167,168,169,170,0,0,0,171,172,173
    DEFB 174,175,176,177,178,179,0,75,0,77,180,84,181,182,87,44,183,55,184,185,186,187,188,189,190,191,0,192,0,193,194,0
    DEFB 195,0,196,197,198,199,200,201,7,8,202,203,9,10,204,205,206,207,0,0,0,208,11,209,210,211,212,213,214,215,216,217
    DEFB 218,219,220,16,221,222,0,0,223,0,224,225,226,227,228,229,230,231,0,232,233,234,235,236,237,238,238,238,238,238,239,240
    DEFB 238,241,242,0,243,244,245,246,247,248,249,250,251,252,253,254,255,0,1,2,3,4,5,6,7,8,9,238,10,10,238,238
    DEFB 10,10,238,11,10,10,12,13,14,15,0,16,0,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,0
    DEFB 35,0,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,56,57,57,58,57,58,57,57
    DEFB 57,57,57,59,57,59,60,61,62,63,64,65,66,67,64,68,66,69,70,65,71,72,0,73,0,75,74,0,76,0,64,73
    DEFB 74,75,76,65,77,67,70,78,71,72,0,77,0,0,78,0,0,0,64,79,74,75,6,80,3,81,82,83,84,85,86,80
    DEFB 87,81,86,20,87,6,6,88,39,43,0,0,39,43,89,88,39,43,89,20,39,43,0,0,74,51,90,91,92,93,0,0
    DEFB 0,94,0,0,95,0,96,97,98,99,99,100,92,101,102,0,103,104,0,105,106,107,99,92,108,99,109,110,39,43,111,112
    DEFB 39,43,113,114,39,43,115,116,39,43,117,118,119,120,121,122,123,124,125,126,127,128,1,2,16,6,36,20,37,6,50,20
    DEFB 50,43,0,129,130,131,132,0,133,134,135,136,0,137,138,0,139,0,140,141,142,143,144,145,146,147,148,149,150,151,152,153
    DEFB 151,154,1,2,155,156,1,2,157,158,1,2,159,160,161,162,163,164,165,166,167,168,162,169,164,170,171,164,39,43,167,168
    DEFB 39,43,164,172,39,43,173,174,175,176,177,178,179,0,180,181,182,183,184,0,185,186,175,187,188,189,190,0,0,0,191,192
    DEFB 193,194,195,196,197,0,51,0,73,74,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,64,85,85,81,80,84,85,68,85,85,85,85,17,85,85,85,85,85,85,85,85,85,85,85,85,85,0
    DEFB 0,85,85,85,0,0,85,68,85,85,17,4,0,5,1,0,85,64,16,85,85,81,84,85,5,5,5,5,85,85,85,0
    DEFB 0,0,84,81,69,17,85,85,85,85,80,80,80,85,85,85,5,5,5,85,21,85,81,85,1,85,21,0,170,170,170,170
    DEFB 170,170,170,85,85,170,170,170,170,170,170,170,170,85,85,170,170,170,170,170,170,85,85,170,0,0,0,170,170,170,170,170
    DEFB 170,170,170,170,80,170,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0
    DEFB 64,16,136,34,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,136,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0
    DEFB 0,0,0,0,0,0,0,0,170,0,0,0,0,170,170,170,170,132,33,170,170,170,8,2,170,170,170,170,170,170,170,170
    DEFB 170,16,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,80,0,1,2,3,4,2,5,6,7,8,9,1,3,4,0,1,10,11
    DEFB 12,13,14,12,15,16,17,18,19,11,13,14,10,11,20,21,22,22,22,22,23,24,25,26,27,21,22,22,20,21,28,29
    DEFB 29,29,29,29,30,29,29,29,29,29,29,29,30,29,29,30,29,29,29,29,29,29,29,28,29,29,29,29,29,29,31,29
    DEFB 29,2,32,33,2,29,29,34,35,29,29,2,33,2,36,29,29,22,22,37,22,29,29,38,39,29,29,22,37,22,36,40
    DEFB 28,29,29,29,29,29,29,29,30,29,29,29,29,29,36,41,29,29,29,42,29,29,29,29,29,29,29,30,29,29,43,44
    DEFB 44,44,44,44,31,29,29,45,44,44,44,44,44,44,2,46,47,2,2,48,49,50,51,52,53,54,55,56,57,2,12,58
    DEFB 59,12,12,60,61,62,63,64,65,66,67,68,69,12,22,70,71,22,22,72,73,74,75,76,77,78,22,22,22,22,36,29
    DEFB 29,29,42,29,29,29,29,29,29,29,29,29,29,29,36,30,29,29,29,29,29,29,29,42,29,29,29,28,29,29,36,29
    DEFB 29,2,32,2,2,79,80,2,81,2,29,29,29,45,36,29,29,22,22,22,22,82,83,22,22,22,29,29,29,84,36,29
    DEFB 29,29,42,29,29,29,29,29,29,29,29,29,40,84,36,42,29,29,29,30,29,29,29,42,29,29,29,42,41,84,43,44
    DEFB 31,29,29,45,44,44,44,44,44,44,44,44,44,43,2,5,55,56,57,5,85,86,87,88,5,55,56,57,5,2,12,15
    DEFB 67,68,69,15,89,90,91,92,15,67,68,69,15,12,22,23,22,22,22,23,93,94,95,96,23,22,22,22,23,22,29,29
    DEFB 29,29,29,29,29,29,29,29,97,29,28,29,29,29,29,29,29,42,29,29,29,42,29,29,97,29,29,29,29,29,2,32
    DEFB 79,98,2,99,29,29,2,32,2,33,81,2,29,29,22,22,82,83,22,29,29,29,22,22,22,37,22,22,29,42,36,100
    DEFB 101,29,29,29,29,29,29,29,29,29,30,29,29,29,36,102,103,28,29,29,29,42,29,29,29,29,29,29,29,29,43,44
    DEFB 44,44,44,44,44,44,44,44,44,44,44,44,44,44,0,1,104,105,106,107,5,2,2,108,109,110,2,2,5,2,10,11
    DEFB 111,112,113,114,15,12,12,115,116,117,12,12,15,12,20,21,118,119,120,121,23,22,22,122,123,124,22,22,23,22,29,29
    DEFB 29,29,29,29,30,29,29,29,29,29,42,29,29,29,29,29,29,42,29,29,29,29,29,30,29,29,29,29,29,42,29,29
    DEFB 29,125,126,29,29,29,2,32,2,2,33,2,81,2,29,29,29,127,128,29,29,29,22,22,22,22,37,22,22,22,29,29
    DEFB 29,29,29,29,29,29,42,29,29,29,42,100,101,84,29,42,29,29,29,28,29,29,29,29,29,29,29,129,103,84,44,44
    DEFB 44,44,44,44,44,31,29,29,45,44,44,44,44,43,2,130,131,132,133,35,35,134,135,35,35,130,131,132,133,2,12,136
    DEFB 137,138,139,140,141,142,143,144,145,136,137,138,139,12,12,146,13,14,147,148,149,150,150,151,152,146,13,14,147,12,22,153
    DEFB 154,155,156,157,158,159,159,160,161,153,154,155,156,22,29,99,29,29,29,162,163,164,165,166,167,29,29,99,29,29,29,29
    DEFB 30,29,29,29,168,169,170,171,29,29,29,29,30,29,172,172,172,172,172,172,173,174,175,176,172,172,172,172,172,172,177,177
    DEFB 177,177,177,177,173,174,175,176,177,177,177,177,177,177,178,179,180,181,182,29,29,29,29,29,29,29,42,183,184,178,178,179
    DEFB 185,186,187,29,29,29,29,29,28,29,29,188,184,178,2,2,2,2,2,2,5,2,2,2,2,2,3,4,0,1,12,189
    DEFB 190,191,190,192,15,189,190,191,190,192,13,14,10,11,22,193,194,195,194,196,23,193,194,195,194,196,22,22,20,21,29,28
    DEFB 29,29,29,29,29,29,42,29,97,29,29,29,30,29,29,29,29,29,99,29,29,29,29,29,97,29,29,29,29,29,2,32
    DEFB 2,33,81,2,29,29,29,2,32,33,2,29,29,29,22,22,22,37,22,22,29,29,29,22,22,37,22,29,29,29,36,100
    DEFB 197,29,29,29,29,29,42,29,30,29,29,29,29,29,36,129,103,29,29,42,29,29,29,29,29,29,29,42,29,29,43,44
    DEFB 44,44,44,44,44,44,44,44,31,29,29,45,44,44,2,2,5,2,3,4,2,5,2,2,3,4,2,5,2,2,12,12
    DEFB 15,12,13,14,12,15,12,12,13,14,12,15,12,12,22,22,23,22,22,22,22,23,22,22,22,22,22,23,22,22,29,29
    DEFB 29,29,29,29,29,29,29,29,42,29,29,29,29,84,29,28,29,29,29,29,29,42,29,29,29,29,29,29,42,84,2,32
    DEFB 33,2,42,29,29,2,32,2,33,81,2,99,29,35,22,22,37,22,29,29,29,22,22,22,37,22,22,29,29,35,29,29
    DEFB 29,29,28,29,29,29,30,97,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,97,29,29,29,28,29,29,44,44
    DEFB 44,44,44,44,44,44,44,43,44,44,44,44,44,44,2,55,56,57,85,86,87,88,48,49,50,2,2,46,47,2,12,67
    DEFB 68,69,89,90,91,92,60,61,62,12,12,58,59,12,22,22,22,22,93,94,95,96,72,73,74,22,22,70,71,22,36,29
    DEFB 29,29,29,29,29,29,30,29,29,29,29,29,29,29,36,29,29,29,29,42,29,29,29,29,29,29,29,29,29,30,35,29
    DEFB 28,2,32,2,2,2,33,2,2,81,2,29,29,45,35,29,29,22,22,22,22,22,37,22,22,22,22,29,29,84,29,29
    DEFB 29,29,29,29,29,29,29,29,99,29,29,29,40,84,99,29,29,30,29,29,42,29,29,29,29,29,29,42,41,84,44,44
    DEFB 44,31,29,29,45,44,44,44,44,44,44,44,44,43,2,5,2,2,5,2,51,52,53,54,2,5,2,2,5,2,12,15
    DEFB 12,12,15,12,63,64,65,66,12,15,12,12,15,12,22,23,22,22,23,22,75,76,77,78,22,23,22,22,23,22,29,29
    DEFB 29,29,29,29,29,29,29,29,29,29,42,29,29,84,29,29,29,42,29,29,29,42,29,30,29,29,29,29,29,84,2,32
    DEFB 79,98,2,29,29,29,29,2,32,2,79,80,81,2,22,22,82,83,22,42,29,29,29,22,22,22,82,83,22,22,36,100
    DEFB 101,29,29,29,29,29,30,29,29,29,29,29,28,84,36,129,103,28,29,29,29,29,29,29,29,29,29,30,29,84,43,44
    DEFB 44,44,44,44,31,29,29,45,44,44,44,44,44,43,2,0,1,2,2,198,199,200,201,2,55,56,57,5,2,2,12,10
    DEFB 11,12,12,202,203,204,205,12,67,68,69,15,12,12,22,20,21,22,22,206,207,208,209,22,22,22,22,23,22,22,29,29
    DEFB 28,29,29,29,29,29,29,29,29,29,42,29,29,29,29,42,29,29,29,29,29,29,29,30,29,29,29,29,29,29,31,29
    DEFB 29,210,35,29,29,29,2,32,79,98,2,29,29,45,36,29,29,211,212,29,29,29,22,22,82,83,22,29,29,84,36,40
    DEFB 29,29,29,29,29,29,29,99,29,29,29,29,42,84,36,41,29,29,29,42,29,30,29,29,29,29,99,29,29,84,43,44
    DEFB 44,44,44,44,44,44,44,44,44,44,44,44,44,43,2,5,2,55,56,57,6,7,8,213,2,3,4,2,5,2,12,15
    DEFB 12,67,68,69,16,17,18,214,12,13,14,12,15,12,22,23,22,22,22,22,24,25,26,215,22,22,22,22,23,22,29,29
    DEFB 29,29,29,29,29,29,42,29,29,29,29,29,29,29,29,30,29,29,29,42,29,29,29,29,29,29,29,42,29,29,29,29
    DEFB 2,33,2,29,29,216,217,29,29,2,32,79,98,2,29,29,22,37,22,29,29,218,219,30,29,22,22,82,83,22,29,29
    DEFB 28,29,29,29,29,29,29,29,29,29,29,100,101,84,29,30,29,29,29,42,29,29,29,29,29,29,29,102,103,84,44,44
    DEFB 44,44,44,44,44,44,44,44,44,44,44,44,44,43,2,5,2,2,108,109,110,2,46,47,6,7,8,213,0,1,12,15
    DEFB 12,12,115,116,117,12,58,59,16,17,18,214,10,11,22,23,22,22,122,123,124,22,70,71,24,25,26,215,20,21,42,29
    DEFB 29,29,30,29,29,99,29,29,42,29,29,29,29,84,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,84,2,33
    DEFB 2,29,29,29,220,221,29,29,29,2,32,79,98,2,22,37,22,42,29,29,222,223,29,42,29,22,22,82,83,22,36,100
    DEFB 101,29,29,29,29,29,29,29,29,29,29,29,29,84,36,129,103,29,29,29,29,42,29,30,29,29,29,30,29,84,43,44
    DEFB 44,31,29,29,45,44,44,44,44,44,44,44,44,43,2,5,2,2,224,225,226,2,5,2,55,56,57,2,5,2,12,15
    DEFB 12,12,227,228,229,12,15,12,67,68,69,12,15,12,22,23,22,22,230,231,232,22,23,22,22,22,22,22,23,22,36,29
    DEFB 29,29,29,29,29,29,42,29,29,29,29,29,29,84,36,42,29,30,29,29,29,29,29,29,29,28,29,29,29,84,36,29
    DEFB 29,233,234,29,29,235,236,29,29,2,32,29,29,35,36,29,29,237,238,29,29,239,240,42,29,22,22,29,29,35,36,241
    DEFB 29,29,28,29,29,29,29,29,29,29,29,29,29,29,36,41,29,29,29,29,29,42,29,29,29,29,29,29,29,42,43,44
    DEFB 44,44,44,44,44,44,44,31,29,29,45,44,44,44,2,5,2,6,7,8,213,2,198,199,200,201,2,2,5,2,12,15
    DEFB 12,16,17,18,214,12,202,203,204,205,12,12,15,12,22,23,22,24,25,26,215,22,206,207,208,209,22,22,23,22,36,29
    DEFB 29,29,42,29,29,29,29,29,42,29,97,29,29,29,36,29,29,29,29,29,29,42,29,29,29,29,97,29,29,29,35,29
    DEFB 29,2,32,33,2,29,29,29,2,32,33,2,42,29,35,30,29,22,22,37,22,29,29,30,22,22,37,22,29,29,29,29
    DEFB 29,29,29,29,42,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,29,30,29,29,29,29,29,99,29,44,44
    DEFB 44,44,44,44,44,44,44,44,44,44,44,44,44,44
    SECTION BANK_4
    DEFB 12,192,68,205,235,206,219,209,151,210,83,211,0,0,0,0,0,0,0,0,255,255,255,0,124,124,124,0,255,127,45,63
    DEFB 0,31,31,0,255,254,180,252,0,248,248,0,0,0,0,0,0,0,0,1,0,0,5,15,62,127,191,253,31,255,255,255
    DEFB 255,199,120,0,248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191,0,0,0,0,0,0,0,128,0,0,0,0
    DEFB 1,3,3,6,7,31,120,227,139,51,121,121,224,248,30,199,209,204,158,158,0,0,0,0,128,192,192,96,30,30,30,30
    DEFB 30,30,30,30,208,216,208,216,208,216,208,216,3,7,15,11,28,63,62,63,246,236,208,160,64,64,128,0,61,70,120,250
    DEFB 250,252,252,0,1,2,5,11,23,43,93,62,1,6,26,43,38,58,38,43,128,96,88,212,100,92,100,212,0,128,192,224
    DEFB 240,232,220,190,111,55,11,5,2,2,1,0,192,224,240,208,56,252,124,252,188,98,30,95,95,63,63,0,16,24,56,48
    DEFB 0,56,56,56,6,12,13,13,13,13,12,6,56,56,56,56,124,16,16,124,6,3,3,1,0,0,0,0,188,8,195,243
    DEFB 243,195,8,188,61,16,195,207,207,195,16,61,121,121,51,139,227,120,31,7,158,158,204,209,199,30,248,224,96,48,176,176
    DEFB 176,176,48,96,96,192,192,128,0,0,0,0,255,127,127,127,127,127,127,127,254,254,254,0,239,239,239,0,255,252,243,231
    DEFB 236,236,231,240,255,63,47,135,215,199,151,55,255,254,254,254,254,254,254,254,30,30,30,0,63,123,127,255,216,216,216,0
    DEFB 252,252,254,255,255,0,255,0,255,128,128,128,255,0,255,0,254,0,0,0,252,252,252,252,252,252,252,0,127,62,93,107
    DEFB 119,107,93,62,126,190,220,234,246,234,220,190,63,63,63,63,63,63,63,0,15,15,0,1,1,1,0,0,255,255,0,255
    DEFB 255,255,204,204,255,255,0,254,248,254,204,204,255,255,0,127,31,127,204,204,240,240,0,128,128,128,128,128,127,127,126,126
    DEFB 126,126,125,56,251,0,127,204,222,127,252,248,119,55,135,113,7,215,127,62,254,254,254,254,254,254,124,56,127,64,32,33
    DEFB 18,16,8,8,7,0,3,2,1,1,0,0,254,2,65,5,8,32,65,0,127,64,32,33,146,144,72,72,255,0,255,0
    DEFB 2,8,144,129,231,0,243,18,9,41,68,4,0,0,0,0,128,128,64,64,224,0,240,16,8,40,68,4,0,0,3,12
    DEFB 49,12,3,0,0,128,96,24,198,24,96,128,66,64,63,0,31,16,8,8,10,2,255,0,255,0,0,0,4,4,2,2
    DEFB 1,0,0,0,0,0,0,0,255,0,0,0,66,64,63,0,159,144,72,72,36,36,18,18,249,0,0,0,32,32,16,16
    DEFB 248,0,0,0,127,127,96,127,127,0,255,255,225,225,33,225,225,1,225,225,0,0,0,2,4,0,0,255,31,27,27,27
    DEFB 27,27,31,225,30,63,109,127,51,30,127,0,0,0,128,191,183,183,183,0,0,0,0,255,189,189,189,0,0,0,0,192
    DEFB 246,254,246,0,127,127,127,0,112,112,112,112,255,255,255,0,1,7,7,7,0,112,112,112,112,112,112,112,15,15,31,59
    DEFB 59,59,59,59,255,255,255,0,128,224,224,224,254,254,254,0,14,14,14,14,240,240,248,252,252,252,252,252,0,14,14,14
    DEFB 14,14,14,14,1,1,1,1,1,1,1,1,255,255,0,127,64,94,82,82,255,255,0,255,129,189,165,165,94,76,94,64
    DEFB 127,0,255,0,189,153,189,129,255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2,254,0,255,0,112,0,112,112
    DEFB 112,112,112,113,59,59,59,63,0,127,255,255,113,112,0,112,112,112,254,0,255,0,3,3,3,0,0,0,252,252,252,252
    DEFB 0,254,255,255,14,0,14,14,14,14,14,142,255,0,192,192,192,0,0,0,142,14,0,14,14,14,127,0,1,3,3,7
    DEFB 15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15
    DEFB 0,31,63,0,192,192,224,240,0,248,252,0,0,16,16,16,16,16,0,0,0,0,0,0,0,0,0,252,240,240,48,240
    DEFB 240,0,255,255,135,135,128,135,135,128,135,135,248,216,216,218,220,216,248,135,204,204,197,205,205,205,205,255,0,6,134,178
    DEFB 182,182,182,255,24,216,203,91,216,219,219,255,0,1,97,96,33,97,97,255,6,182,176,166,182,182,182,255,3,3,195,219
    DEFB 91,195,219,255,212,212,214,214,214,214,214,255,0,10,138,216,218,138,218,255,192,192,195,195,194,195,195,255,0,13,13,109
    DEFB 109,77,109,255,40,40,45,45,44,45,45,255,20,22,178,182,150,182,182,255,48,176,166,182,182,182,182,255,24,24,216,216
    DEFB 88,216,216,255,10,218,217,139,219,219,219,255,3,3,67,67,3,67,67,255,12,108,101,45,108,109,109,255,3,3,131,179
    DEFB 179,179,179,255,204,204,201,205,205,205,205,255,0,6,134,180,54,150,182,255,0,192,195,131,195,195,195,255,12,13,105,109
    DEFB 109,109,109,255,6,182,182,22,182,182,182,255,3,3,195,219,219,219,219,255,7,31,60,112,96,99,103,101,224,248,60,14
    DEFB 6,198,230,166,254,254,254,0,239,239,239,0,103,99,98,96,111,127,127,0,230,198,70,6,246,254,254,0,255,0,255,0
    DEFB 255,128,128,128,255,0,255,0,254,0,0,0,128,128,128,128,128,128,128,128,255,255,0,59,55,40,24,57,255,255,0,187
    DEFB 119,0,0,224,255,255,0,187,119,0,0,112,255,255,0,187,119,0,0,222,255,255,0,187,119,0,0,247,255,255,0,184
    DEFB 116,12,28,152,31,31,0,15,5,5,5,5,255,255,0,255,247,247,247,247,255,255,0,255,223,223,223,223,255,255,0,255
    DEFB 125,125,125,125,248,248,0,240,192,192,192,192,49,40,25,57,49,41,24,57,188,246,220,120,224,177,247,222,49,41,25,56
    DEFB 49,41,25,57,123,239,189,247,222,123,239,189,7,13,71,6,3,129,128,192,123,239,189,247,222,123,239,0,192,96,224,160
    DEFB 240,208,97,238,0,0,0,0,184,244,220,121,222,123,239,189,247,222,123,111,148,140,28,152,148,140,156,24,61,23,30,43
    DEFB 47,61,151,222,148,140,156,152,20,140,156,152,255,255,0,63,63,63,63,0,255,255,0,192,192,192,192,0,59,59,59,59
    DEFB 59,59,59,0,0,0,4,6,14,14,30,29,255,255,0,0,0,0,0,0,16,24,56,57,125,253,254,222,0,8,12,28
    DEFB 156,222,239,247,255,255,0,3,3,3,3,0,255,255,0,252,252,252,252,0,0,0,0,0,64,96,112,112,220,220,220,220
    DEFB 220,220,220,0,48,40,24,59,55,46,12,12,247,0,0,187,119,238,204,204,172,0,0,187,119,238,204,204,237,0,0,187
    DEFB 119,238,204,204,91,0,0,187,119,238,204,204,148,12,28,184,116,236,204,204,61,59,59,27,13,7,0,63,142,167,119,115
    DEFB 174,126,0,191,115,107,93,93,215,254,0,253,120,184,184,176,96,192,0,248,0,0,0,0,0,0,127,127,0,0,0,0
    DEFB 3,31,255,255,255,255,59,59,59,59,59,59,255,255,220,220,220,220,220,220,0,0,7,63,255,248,255,255,15,127,254,240
    DEFB 0,0,255,255,255,255,0,12,12,12,31,31,255,255,0,1,1,1,255,255,240,254,127,15,0,0,255,255,0,0,224,252
    DEFB 255,31,255,255,255,255,0,128,128,128,255,255,255,255,0,48,48,48,248,248,0,0,0,0,192,248,255,255,0,0,0,0
    DEFB 0,0,254,254,59,59,59,59,59,59,59,59,220,220,220,220,220,220,220,220,31,24,24,24,24,25,24,24,255,0,0,24
    DEFB 195,231,195,24,25,24,24,25,24,24,127,127,60,24,195,231,195,24,255,255,255,0,0,97,12,158,12,97,248,24,24,152
    DEFB 24,24,24,152,243,97,12,158,12,97,255,255,152,152,24,24,24,152,254,254,59,59,59,35,35,35,0,0,220,220,220,140
    DEFB 140,140,0,0,0,0,0,0,63,63,63,0,255,255,255,0,255,255,255,0,127,127,0,123,123,123,123,123,255,255,0,119
    DEFB 119,119,119,119,254,254,0,94,94,94,94,94,0,0,0,0,252,252,252,0,216,216,216,216,216,216,216,216,1,3,6,12
    DEFB 24,48,96,192,217,216,216,216,216,216,216,216,128,192,96,48,24,12,6,3,27,27,27,27,27,27,27,27,155,27,27,27
    DEFB 27,27,27,27,3,3,3,3,3,7,0,0,0,128,192,224,240,248,96,56,0,1,3,7,15,31,6,28,192,192,192,192
    DEFB 192,224,0,0,0,0,0,0,127,64,94,94,0,0,0,0,254,2,122,122,0,0,0,0,127,64,92,88,0,0,0,0
    DEFB 254,2,58,122,0,0,0,0,127,64,64,64,0,0,0,0,254,2,2,2,29,13,1,1,1,1,1,1,1,1,0,0
    DEFB 0,0,0,0,255,0,1,1,1,127,127,127,255,0,128,128,128,254,254,254,1,1,129,65,97,49,17,9,128,128,129,130
    DEFB 134,140,136,144,184,176,128,128,128,128,128,128,128,128,0,0,0,0,0,0,94,94,64,64,64,94,94,46,122,122,2,2
    DEFB 2,122,122,116,54,22,26,10,12,4,2,3,108,104,88,80,48,32,64,192,80,65,67,71,79,94,92,40,242,226,194,130
    DEFB 10,26,58,116,48,17,27,11,13,4,2,3,236,232,216,144,48,32,64,192,64,71,71,78,76,78,71,39,2,226,226,114
    DEFB 50,114,226,228,48,16,24,11,13,5,2,3,12,8,24,208,176,160,64,192,0,0,0,12,28,56,96,192,5,6,3,0
    DEFB 0,0,0,0,160,96,192,0,0,0,0,0,0,0,0,48,56,28,6,3,1,1,0,0,0,0,0,0,128,128,0,0
    DEFB 0,0,0,0,1,1,0,0,0,0,0,0,128,128,0,0,0,0,0,0,1,1,0,0,0,0,0,0,128,128,0,0
    DEFB 0,0,0,0,0,0,0,0,0,3,3,3,3,51,120,32,7,159,57,49,0,0,6,6,6,0,0,3,97,99,195,255
    DEFB 195,99,97,49,192,204,30,4,224,249,156,140,0,0,0,0,0,192,192,192,134,198,195,255,195,198,134,140,0,0,96,96
    DEFB 96,0,0,192,3,3,0,0,0,0,0,0,57,159,7,32,120,51,3,15,0,0,0,0,0,7,7,0,15,15,0,63
    DEFB 63,255,255,0,156,249,224,4,30,204,192,240,192,192,0,0,0,0,0,0,240,240,0,252,252,255,255,0,0,0,0,0
    DEFB 0,224,224,0,255,255,255,204,255,243,243,119,255,255,255,204,255,207,207,0,255,255,255,204,255,60,60,0,255,255,255,204
    DEFB 255,243,243,0,255,255,255,204,255,60,60,119,119,119,119,119,119,119,119,119,119,119,119,119,119,116,116,116,0,0,31,31
    DEFB 31,31,31,0,0,0,254,254,254,254,254,0,0,0,127,127,127,127,127,0,0,0,248,248,248,248,248,0,119,119,119,119
    DEFB 119,55,55,55,116,116,116,116,116,116,116,116,0,255,247,247,239,239,222,222,0,255,189,189,123,123,247,247,0,255,239,239
    DEFB 222,222,189,189,0,255,123,123,247,247,239,239,55,55,55,55,55,55,55,55,0,0,0,1,3,7,14,28,0,15,127,248
    DEFB 195,31,119,119,0,240,254,31,3,56,190,191,0,0,0,128,192,224,112,56,24,59,54,118,110,110,110,224,232,232,110,110
    DEFB 110,118,52,56,0,0,247,247,247,247,247,0,1,0,189,189,189,189,189,0,0,0,247,247,247,247,247,247,0,0,189,189
    DEFB 189,189,189,189,24,28,236,238,246,246,246,23,7,7,230,246,246,238,236,220,0,0,63,0,127,64,255,0,0,0,252,0
    DEFB 254,2,255,0,0,0,0,0,127,127,127,0,25,28,14,7,255,255,255,0,131,247,119,24,192,248,255,15,192,188,188,248
    DEFB 195,31,255,240,152,56,112,224,255,255,255,0,0,0,0,0,254,254,254,0,1,1,3,0,7,4,15,0,31,16,63,0
    DEFB 127,64,255,0,255,0,255,0,255,0,255,0,128,128,192,0,224,32,240,0,248,8,252,0,254,2,255,0,0,3,14,25
    DEFB 51,43,107,91,0,0,0,0,0,0,7,28,65,91,107,43,51,25,238,59,0,224,56,76,102,106,107,109,65,109,107,106
    DEFB 102,76,59,238,0,0,0,0,0,0,240,28,48,38,102,86,214,194,214,86,140,196,214,218,219,195,219,218,102,38,48,28
    DEFB 7,255,255,0,214,196,140,56,224,255,255,0,24,17,53,45,109,97,109,45,134,178,179,181,181,161,181,181,53,17,24,14
    DEFB 3,255,255,0,179,178,134,28,240,255,255,0,0,0,0,0,0,0,0,28,0,0,0,0,0,0,24,24,28,28,28,0
    DEFB 255,255,239,255,24,126,126,0,255,255,239,255,0,0,0,0,0,0,7,15,0,0,0,0,0,0,192,224,15,7,0,11
    DEFB 15,12,7,0,224,192,0,64,192,192,128,0,0,0,0,0,4,18,9,18,0,0,0,0,32,64,32,64,255,0,127,127
    DEFB 120,120,28,28,255,0,255,255,248,248,0,0,28,28,31,28,28,28,255,0,0,0,255,0,0,0,0,0,255,0,127,127
    DEFB 120,120,0,0,255,0,255,255,248,248,56,56,56,56,248,56,56,56,255,0,63,127,111,111,111,47,31,31,240,248,216,216
    DEFB 222,204,224,224,31,31,12,12,28,0,255,0,224,224,192,192,224,0,255,0,0,63,127,0,127,111,111,111,0,252,254,0
    DEFB 254,252,252,252,55,31,0,52,22,127,255,0,248,248,0,176,160,248,255,0,0,0,0,0,0,0,1,3,0,0,0,0
    DEFB 0,0,0,24,7,15,0,11,15,7,0,31,240,240,0,64,192,128,0,224,0,0,0,0,96,120,110,83,0,0,0,0
    DEFB 0,0,0,192,63,55,55,55,27,15,31,27,240,236,188,184,0,192,224,224,24,24,24,56,0,0,255,0,240,48,48,56
    DEFB 0,0,255,0,84,85,85,85,85,85,85,87,120,76,86,86,92,112,192,0,92,120,112,126,0,0,255,0,0,0,0,0
    DEFB 0,0,255,0,0,3,7,7,3,0,0,0,0,0,128,128,192,224,112,56,0,0,0,0,0,0,1,3,28,14,7,3
    DEFB 1,255,192,184,0,0,0,128,192,255,15,119,3,3,3,3,1,0,0,3,111,79,111,184,192,255,0,255,2,3,7,0
    DEFB 15,15,0,0,73,255,255,0,255,255,0,0,219,203,219,119,15,255,0,255,128,128,128,128,0,0,0,192,146,255,255,0
    DEFB 255,255,0,0,64,192,224,0,240,240,0,0,0,0,0,0,0,0,3,15,0,0,0,0,0,0,192,240,24,18,16,25
    DEFB 28,30,61,59,24,72,8,152,56,120,188,220,0,0,0,0,0,3,7,0,0,7,55,0,190,190,190,0,61,125,255,28
    DEFB 28,28,28,28,247,247,255,1,1,1,1,1,0,208,220,0,251,251,251,0,0,0,0,0,0,192,224,0,223,223,255,128
    DEFB 128,128,128,128,124,124,255,56,56,56,56,56,55,55,51,59,27,27,11,11,236,236,204,220,216,216,208,208,10,2,10,2
    DEFB 4,0,255,0,208,208,64,80,32,0,255,0,7,31,61,56,61,61,63,53,224,248,188,28,188,188,252,172,63,51,63,63
    DEFB 127,0,255,0,252,76,252,252,254,0,255,0,28,28,3,30,60,63,63,63,7,7,247,7,0,127,127,127,0,55,23,23
    DEFB 0,31,31,0,0,247,247,247,0,127,127,0,224,224,239,224,0,127,127,127,56,56,192,120,60,124,124,124,0,244,240,240
    DEFB 0,120,120,0,0,7,5,5,7,7,7,7,7,7,69,69,69,69,7,7,7,7,7,69,69,69,69,7,7,7,70,69
    DEFB 70,69,69,69,69,69,69,69,66,1,66,66,66,7,7,7,7,7,69,69,7,7,7,7,7,7,66,66,66,66,65,65
    DEFB 65,65,65,65,65,65,3,3,65,65,65,65,65,65,65,7,7,7,7,7,7,7,7,6,6,6,6,6,6,6,6,7
    DEFB 7,7,5,5,7,5,6,6,6,6,6,6,6,6,70,70,70,70,70,70,7,7,7,7,7,6,6,6,6,6,6,3
    DEFB 3,6,6,3,3,6,6,3,3,6,6,5,5,5,5,5,5,3,3,3,3,3,3,3,7,3,3,3,3,3,3,7
    DEFB 7,7,7,7,3,3,3,3,3,3,3,3,3,3,3,3,7,7,7,70,7,70,70,7,7,70,7,3,3,3,3,3
    DEFB 3,70,70,70,70,70,70,66,66,70,70,6,6,70,70,6,6,70,70,66,66,70,70,70,70,70,70,70,70,66,66,7
    DEFB 7,6,6,6,7,2,2,2,2,2,2,7,7,7,7,66,66,6,6,5,5,7,7,7,7,7,7,7,7,66,66,66
    DEFB 66,6,6,6,6,5,5,5,5,7,7,7,7,66,66,6,6,5,5,70,70,70,70,70,70,70,70,70,70,7,7,70
    DEFB 70,7,7,3,3,3,3,3,3,7,7,7,7,7,7,3,3,3,3,3,3,6,6,6,6,6,6,6,6,6,6,6
    DEFB 6,7,7,6,6,6,6,6,6,7,7,7,7,7,6,6,6,6,6,6,6,6,6,6,6,6,6,6,70,70,6,6
    DEFB 71,71,71,71,66,66,6,6,6,6,6,6,6,71,71,71,71,66,66,66,66,68,68,68,68,70,70,68,68,68,68,70
    DEFB 70,70,70,66,66,7,7,7,7,7,7,7,7,7,7,7,69,69,69,69,6,6,6,6,6,6,6,6,69,69,69,69
    DEFB 7,7,7,7,7,7,5,5,7,7,5,1,1,2,3,1,1,4,5,1,1,6,7,1,1,8,9,1,1,0,10,1
    DEFB 1,11,12,1,1,13,0,14,15,14,15,16,17,18,19,20,21,22,19,23,24,22,25,26,27,28,29,30,31,32,33,34
    DEFB 26,35,28,16,17,18,36,37,37,38,39,23,24,40,25,41,42,43,44,45,46,43,44,47,46,43,44,47,48,43,44,49
    DEFB 50,43,44,51,52,43,44,50,53,43,44,45,54,43,44,55,56,43,44,57,48,43,44,0,0,0,0,0,58,0,59,60
    DEFB 61,62,63,60,64,62,65,66,67,0,0,68,69,70,71,72,69,73,71,64,0,74,0,75,76,77,78,0,0,79,80,0
    DEFB 0,81,82,83,84,85,86,87,88,89,90,0,91,77,78,92,93,94,95,93,96,95,97,98,99,100,101,102,103,104,105,0
    DEFB 0,106,107,108,109,110,111,0,112,77,113,75,114,77,113,115,114,116,113,1,1,117,118,1,1,119,120,1,1,121,122,123
    DEFB 124,125,126,127,128,129,130,131,132,133,134,135,136,43,44,137,138,43,44,139,140,43,44,75,114,141,142,75,114,143,143,144
    DEFB 145,146,147,143,143,146,147,0,0,0,106,0,0,107,0,148,112,116,113,0,108,0,110,109,0,111,0,1,1,149,150,1
    DEFB 1,151,152,1,1,153,154,1,1,155,156,1,1,157,158,1,1,156,159,160,161,162,163,164,165,166,167,168,169,170,171,172
    DEFB 173,174,175,176,176,177,178,179,180,181,182,183,184,43,44,185,186,43,44,187,188,43,44,174,189,43,44,190,191,43,44,192
    DEFB 182,43,44,1,1,0,2,1,1,3,0,193,194,195,196,197,198,199,200,201,202,203,204,205,206,195,196,0,14,0,14,15
    DEFB 0,15,0,207,208,207,208,209,210,211,212,213,214,215,216,0,41,43,44,42,0,43,44,217,218,219,220,221,222,220,220,222
    DEFB 223,220,220,217,218,220,224,225,226,227,228,228,229,226,230,1,1,231,232,1,1,0,0,1,1,233,234,1,1,235,236,1
    DEFB 1,237,238,1,1,239,240,0,241,0,242,243,244,245,246,247,0,248,0,249,250,251,252,253,254,255,0,1,2,3,4,0
    DEFB 5,43,44,6,7,43,44,8,0,43,44,9,10,43,44,11,12,43,44,13,14,43,44,15,16,17,18,19,20,21,22,23
    DEFB 24,25,26,27,28,29,30,1,1,31,32,1,1,33,34,1,1,32,35,36,0,37,38,0,0,39,40,0,36,41,42,43
    DEFB 44,43,44,45,46,43,44,47,48,43,44,0,0,0,0,148,91,116,78,1,1,0,49,1,1,50,51,1,1,52,0,1
    DEFB 1,4,5,1,1,6,7,1,1,8,9,0,53,0,54,55,56,57,58,59,0,60,0,16,17,18,0,0,0,61,62,23
    DEFB 24,0,25,63,64,43,44,65,66,43,44,67,68,43,44,45,69,45,70,71,71,71,71,72,48,73,48,0,74,75,76,77
    DEFB 0,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,0,0,96,97,98,99,100,101,102,103,101,104,105
    DEFB 106,107,108,109,110,111,112,16,17,18,141,37,37,142,141,23,24,142,25,45,144,43,44,145,144,43,44,145,48,43,44,113
    DEFB 114,115,116,0,0,117,118,119,120,121,122,123,124,125,126,127,128,129,130,0,0,131,9,132,133,134,135,136,137,138,139,140
    DEFB 141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,163,166,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,64,85,4,5,1,5,5,5,85,85,85,85,80,80,80,81,80,84
    DEFB 5,5,5,0,0,64,80,16,0,0,0,68,85,17,0,80,0,5,5,5,68,85,17,84,81,85,85,85,85,80,85,85
    DEFB 85,85,0,0,0,0,0,0,85,80,85,85,85,16,85,85,85,85,85,85,85,85,85,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0,0,0,0,0,0,0,170,170,170,170,170,170
    DEFB 170,170,170,170,80,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,64,16,170,136,34,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,102,85,153,170,170,170,102,85,153,170,170,170,102,85,153,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,1,2,3,0,4,5,6,0,1,2,3,0
    DEFB 1,2,3,7,8,9,10,7,11,12,13,7,8,9,10,7,14,15,16,17,18,19,20,17,21,22,23,17,18,19,20,17
    DEFB 24,25,26,27,28,29,30,27,27,31,27,27,28,29,30,27,27,31,27,31,27,32,33,34,27,27,27,31,27,32,33,34
    DEFB 27,27,27,35,27,31,36,37,27,31,38,39,27,31,36,37,27,31,27,40,27,27,41,42,27,27,43,44,27,27,41,42
    DEFB 27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,47,48,48,48,48,48,48,48,35,27,31,49,48,48,48,48,0,50,51,52,0,1,2,3,0,50,51,52,0
    DEFB 50,51,52,7,53,54,55,7,8,9,10,7,53,54,55,7,53,54,55,17,56,57,58,17,18,19,20,17,56,57,58,17
    DEFB 56,57,58,27,27,31,27,27,28,29,30,27,27,31,27,27,27,31,27,31,27,27,27,31,27,32,33,34,27,27,27,31
    DEFB 27,27,27,27,27,31,59,60,59,31,27,59,60,59,60,59,60,59,60,31,27,27,61,62,61,27,27,61,62,61,62,61
    DEFB 62,61,62,27,27,31,27,27,27,31,27,27,27,31,27,27,63,64,65,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 66,67,65,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,0,68,69,70,0,1,2,3,0
    DEFB 71,72,73,7,8,9,10,7,74,75,76,7,8,9,10,7,77,78,79,17,18,19,20,17,80,81,82,17,18,19,20,17
    DEFB 83,84,85,27,28,29,30,27,27,31,27,27,28,29,30,27,27,31,65,31,27,32,33,34,27,27,27,31,27,32,33,34
    DEFB 27,27,65,59,60,59,60,59,27,31,27,27,59,60,59,60,27,31,65,61,62,61,62,61,27,27,27,31,61,62,61,62
    DEFB 27,27,65,40,27,31,27,27,27,31,27,27,27,31,27,27,27,45,65,40,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,46,65,40,27,31,49,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,86,87,88,89,90,91,86,87,0
    DEFB 1,2,3,7,8,9,10,92,93,94,95,96,94,92,93,7,8,9,10,17,18,19,20,97,98,99,100,101,102,97,98,17
    DEFB 18,19,20,40,28,29,30,27,27,31,103,104,27,31,27,27,28,29,65,40,27,32,33,34,27,27,103,104,27,27,27,31
    DEFB 27,32,65,40,27,31,59,60,59,31,103,104,27,59,60,59,27,31,65,40,27,27,61,62,61,27,103,104,27,61,62,61
    DEFB 27,27,65,40,45,31,27,27,27,31,103,104,27,31,27,27,27,31,65,40,46,27,27,31,27,27,103,104,27,27,27,31
    DEFB 27,27,65,47,48,48,48,48,48,48,48,48,48,48,48,35,27,31,65,0,105,106,107,0,108,109,110,0,105,106,107,0
    DEFB 1,2,3,7,111,112,113,7,114,115,116,7,111,112,113,7,8,9,10,17,117,118,119,17,120,121,122,17,117,118,119,17
    DEFB 18,19,20,40,27,31,27,27,27,31,27,27,27,31,27,27,28,29,30,40,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,32,33,40,27,31,123,124,27,31,27,59,60,59,60,59,27,31,27,40,27,27,125,126,27,27,27,61,62,61,62,61
    DEFB 27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,47,48,48,48,35,27,31,49,48,48,48,48,48,48,48,48,0,68,69,70,0,1,2,3,0,68,69,70,0
    DEFB 1,2,3,7,74,75,76,7,8,9,10,7,74,75,76,7,8,9,10,17,80,81,82,17,18,19,20,17,80,81,82,17
    DEFB 18,19,20,27,27,31,27,27,28,29,30,27,27,31,27,27,28,29,30,31,27,27,27,31,27,32,33,34,27,27,27,31
    DEFB 27,32,33,59,60,59,60,59,27,31,38,39,27,31,59,60,59,60,59,61,62,61,62,61,27,27,43,44,27,27,61,62
    DEFB 61,62,61,27,27,31,27,27,27,31,27,27,27,31,27,27,63,64,65,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 66,67,65,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,127,128,129,0,1,2,3,0,127,128,129,0
    DEFB 1,2,3,7,130,131,132,7,8,9,10,7,130,131,132,7,8,9,10,17,133,134,135,17,18,19,20,17,133,134,135,17
    DEFB 18,19,20,27,27,31,27,27,28,29,30,27,27,31,27,27,28,29,65,31,27,27,27,31,27,32,33,34,27,27,27,31
    DEFB 27,32,65,59,60,59,60,27,27,31,59,60,59,60,27,27,27,31,136,61,62,61,62,31,27,27,61,62,61,62,27,31
    DEFB 27,27,136,40,63,64,27,27,27,31,27,137,27,31,27,27,27,31,27,40,66,67,27,31,27,27,27,137,27,27,27,31
    DEFB 27,27,27,47,48,48,48,48,48,48,48,47,48,48,48,35,27,31,49,0,1,2,3,0,127,128,129,0,71,72,73,0
    DEFB 68,69,70,7,8,9,10,7,130,131,132,7,77,78,79,7,74,75,76,17,18,19,20,17,133,134,135,17,83,84,85,17
    DEFB 80,81,82,40,28,29,30,27,27,31,27,27,27,31,27,27,27,31,27,40,27,32,33,34,27,27,27,31,27,27,27,31
    DEFB 27,27,27,136,27,31,59,60,59,60,59,60,59,60,59,60,27,31,49,136,27,27,61,62,61,62,61,62,61,62,61,62
    DEFB 27,27,65,27,27,31,27,27,27,31,137,27,27,31,27,27,27,45,65,31,27,27,27,31,27,27,137,31,27,27,27,31
    DEFB 27,46,65,48,48,48,48,48,48,48,47,48,48,48,48,48,48,48,47,0,138,139,140,0,1,2,3,0,141,142,143,0
    DEFB 138,139,140,7,144,145,146,7,8,9,10,7,147,148,149,7,144,145,146,17,150,151,152,17,18,19,20,17,153,154,155,17
    DEFB 150,151,152,40,27,31,27,27,28,29,30,27,27,31,27,27,27,31,65,40,27,27,27,31,27,32,33,34,27,27,27,31
    DEFB 27,27,65,40,27,31,156,157,27,31,27,59,60,59,60,59,27,31,136,40,27,27,158,159,27,27,27,61,62,61,62,61
    DEFB 27,27,136,40,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,47,35,31,27,49,48,48,48,48,48,48,48,48,48,48,48,0,71,72,73,0,138,139,140,0,71,72,73,0
    DEFB 1,2,3,7,77,78,79,7,144,145,146,7,77,78,79,7,8,9,10,17,83,84,85,17,150,151,152,17,83,84,85,17
    DEFB 18,19,20,40,27,31,27,27,27,31,27,27,27,31,137,27,28,29,30,40,27,27,27,31,27,27,27,31,27,27,137,31
    DEFB 27,32,33,136,27,31,160,160,27,31,161,162,27,31,59,60,27,31,27,136,27,27,163,164,27,27,165,166,27,27,61,62
    DEFB 27,27,27,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,0,141,142,143,0,1,2,3,0,1,2,3,0
    DEFB 1,2,3,7,147,148,149,7,14,15,16,7,167,168,169,7,14,15,16,17,153,154,155,17,24,25,26,17,170,171,172,17
    DEFB 24,25,26,27,27,31,27,27,137,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,137,27,27,31,27,27,27,31
    DEFB 27,27,27,27,27,59,60,59,60,59,27,27,27,59,60,59,60,59,60,31,27,61,62,61,62,61,27,31,27,61,62,61
    DEFB 62,61,62,27,27,31,27,27,27,31,27,27,27,31,27,27,63,64,65,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 66,67,65,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47,0,1,2,3,0,1,2,3,0,1,2,3,0
    DEFB 141,142,143,7,8,9,10,7,14,15,16,7,8,9,10,7,147,148,149,17,18,19,20,17,24,25,26,17,18,19,20,17
    DEFB 153,154,155,27,28,29,30,27,27,31,27,27,137,29,30,27,27,31,27,31,27,32,33,34,27,27,27,31,137,32,33,34
    DEFB 27,27,27,59,60,59,60,59,60,31,27,59,60,59,60,59,27,31,49,61,62,61,62,61,62,27,27,61,62,61,62,61
    DEFB 27,27,65,40,63,64,27,27,27,31,27,27,27,31,27,27,27,31,65,40,66,67,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,65,47,48,48,48,48,35,31,27,49,48,48,48,48,48,48,47,0,1,2,3,0,141,142,143,0,71,72,73,0
    DEFB 1,2,3,7,14,15,16,7,147,148,149,7,77,78,79,7,14,15,16,17,24,25,26,17,153,154,155,17,83,84,85,17
    DEFB 24,25,26,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,27,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,35,27,31,160,160,160,160,27,27,173,174,27,27,27,31,27,40,27,27,163,164,163,164,27,31,175,176,27,31
    DEFB 27,27,27,40,45,31,27,27,27,31,27,27,27,31,27,27,27,31,27,40,46,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,27,47,48,48,48,48,48,48,48,48,48,35,27,27,49,48,48,0,105,106,107,0,68,69,70,0,108,109,110,0
    DEFB 68,69,70,7,111,112,113,7,74,75,76,7,114,115,116,7,74,75,76,17,117,118,119,17,80,81,82,17,120,121,122,17
    DEFB 80,81,82,27,27,31,27,27,27,31,27,27,27,31,27,27,27,31,65,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,65,27,27,59,60,59,27,31,38,39,27,31,59,60,27,31,136,31,27,61,62,61,27,27,43,44,27,27,61,62
    DEFB 27,27,136,27,27,31,27,27,27,31,27,27,27,31,137,27,27,31,27,31,27,27,27,31,27,27,27,31,27,27,137,31
    DEFB 27,27,27,48,48,48,48,48,48,48,48,48,48,48,47,48,48,48,48,0,105,106,107,0,1,2,3,0,108,109,110,0
    DEFB 141,142,143,7,111,112,113,7,8,9,10,7,114,115,116,7,147,148,149,17,117,118,119,17,18,19,20,17,120,121,122,17
    DEFB 153,154,155,40,27,31,27,137,28,29,30,27,27,31,27,27,27,31,27,40,27,27,27,137,27,32,33,34,27,27,27,31
    DEFB 27,27,27,136,27,31,59,60,59,31,27,177,178,31,27,27,27,31,49,136,27,27,61,62,61,27,27,179,180,27,27,31
    DEFB 27,27,65,27,27,31,27,27,27,31,27,27,27,31,27,27,27,45,65,31,27,27,27,31,27,27,27,31,27,27,27,31
    DEFB 27,46,65,48,48,48,48,48,35,31,27,49,48,48,48,48,48,48,47,0,1,2,3,0,1,2,3,0,1,2,3,0
    DEFB 1,2,3,7,8,9,10,7,8,9,10,7,8,9,10,7,8,9,10,17,18,19,20,17,18,19,20,17,18,19,20,17
    DEFB 18,19,20,27,28,29,30,27,28,29,30,27,28,29,30,27,28,29,65,31,27,32,33,34,27,32,33,34,27,32,33,34
    DEFB 27,32,65,59,60,59,27,27,181,136,27,27,182,183,27,27,59,60,59,61,62,61,27,31,184,185,27,31,186,187,27,31
    DEFB 61,62,61,40,63,64,27,27,27,31,27,27,27,31,27,27,27,31,65,40,66,67,27,31,27,27,27,31,27,27,27,31
    DEFB 27,27,65,47,48,48,48,48,48,48,48,48,48,48,48,48,48,48,47
    SECTION BANK_6
    DEFB 12,192,132,203,243,204,203,208,193,209,183,210,0,0,0,0,0,0,0,0,255,126,124,56,56,16,16,0,255,255,0,0
    DEFB 0,0,0,0,254,254,254,0,239,239,239,0,0,0,0,0,0,0,0,1,0,0,5,15,62,127,191,253,31,255,255,255
    DEFB 255,199,120,0,248,255,255,255,255,227,30,0,0,0,160,240,124,254,253,191,0,0,0,0,0,0,0,128,0,0,0,1
    DEFB 3,7,14,28,0,15,127,248,195,31,119,119,0,240,254,31,3,56,190,191,0,0,0,128,192,224,112,56,3,7,15,11
    DEFB 28,63,62,63,61,70,120,250,250,252,252,0,246,236,208,160,64,64,128,0,0,0,63,0,127,64,255,0,111,55,11,5
    DEFB 2,2,1,0,0,0,252,0,254,2,255,0,192,224,240,208,56,252,124,252,1,19,19,50,51,35,0,55,188,98,30,95
    DEFB 95,63,63,0,55,127,63,7,7,15,63,0,0,32,32,96,96,32,0,96,96,248,240,128,128,192,240,0,24,59,54,118
    DEFB 110,110,110,224,232,232,110,110,110,118,52,56,0,0,247,247,247,247,247,0,1,0,189,189,189,189,189,0,0,0,247,247
    DEFB 247,247,247,247,0,0,189,189,189,189,189,189,24,28,236,238,246,246,246,23,7,7,230,246,246,238,236,220,255,0,255,0
    DEFB 255,128,128,128,255,0,255,0,254,0,0,0,252,252,252,252,252,252,252,0,1,1,3,0,7,4,15,0,255,0,255,0
    DEFB 255,0,255,0,31,16,63,0,127,64,255,0,128,128,192,0,224,32,240,0,248,8,252,0,254,2,255,0,63,63,63,63
    DEFB 63,63,63,0,0,0,0,0,127,127,127,0,25,28,14,7,255,255,255,0,131,247,119,24,192,248,255,15,192,188,188,248
    DEFB 195,31,255,240,152,56,112,224,255,255,255,0,0,0,0,0,254,254,254,0,1,1,1,1,1,1,1,1,0,0,0,2
    DEFB 4,0,0,255,31,27,27,27,27,27,31,225,0,0,31,0,0,0,15,0,0,0,7,0,0,0,3,0,0,0,248,0
    DEFB 0,0,240,0,0,0,224,0,0,0,192,0,0,3,14,25,51,43,107,91,0,0,0,0,0,0,7,28,65,91,107,43
    DEFB 51,25,238,59,0,224,56,76,102,106,107,109,65,109,107,106,102,76,59,238,0,0,0,0,0,0,240,28,135,135,128,135
    DEFB 135,128,135,135,240,240,48,240,240,0,255,255,248,216,216,218,220,216,248,135,0,0,0,0,0,0,0,252,48,38,102,86
    DEFB 214,194,214,86,140,196,214,218,219,195,219,218,102,38,48,28,7,255,255,0,214,196,140,56,224,255,255,0,24,17,53,45
    DEFB 109,97,109,45,134,178,179,181,181,161,181,181,53,17,24,14,3,255,255,0,179,178,134,28,240,255,255,0,128,128,128,128
    DEFB 128,128,128,128,0,16,16,16,16,16,0,0,1,3,3,7,15,15,29,24,0,0,32,32,96,224,240,240,26,27,15,7
    DEFB 0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0,192,192,224,240,0,248,252,0,127,127,96,127
    DEFB 127,0,255,255,127,255,254,224,227,227,227,195,191,127,255,0,12,12,12,12,223,191,127,0,48,48,48,48,239,223,191,0
    DEFB 195,195,195,195,247,239,223,0,12,12,12,12,251,247,239,7,55,55,55,54,163,99,227,227,227,227,227,255,12,12,12,12
    DEFB 12,12,12,255,195,163,99,227,227,227,227,227,12,12,12,12,12,12,12,12,0,48,120,76,48,0,0,0,0,12,30,50
    DEFB 12,0,0,0,48,48,48,48,48,48,48,48,195,195,195,195,195,195,195,195,53,51,55,55,55,55,55,255,54,53,51,55
    DEFB 55,55,55,55,227,195,163,99,227,227,227,227,55,54,53,51,55,55,55,55,255,128,158,191,171,191,148,128,255,0,0,0
    DEFB 42,127,42,0,255,0,0,0,128,247,143,0,255,1,1,1,1,249,241,1,255,127,128,179,191,179,128,255,255,255,0,49
    DEFB 252,49,0,255,255,255,0,248,243,152,0,255,255,254,1,205,253,205,1,255,225,225,33,225,225,1,225,225,32,80,32,80
    DEFB 32,48,24,12,0,0,0,0,0,0,31,63,0,0,0,0,0,0,224,240,4,10,4,10,4,12,24,48,6,3,1,0
    DEFB 0,0,0,0,39,39,188,223,107,48,31,15,1,63,99,61,1,31,1,14,144,144,241,227,70,28,248,240,96,192,128,0
    DEFB 0,0,0,0,128,252,24,188,128,248,128,112,12,12,24,24,28,0,0,0,48,48,24,24,28,0,0,0,255,136,255,132
    DEFB 132,132,132,132,255,136,255,33,33,33,33,33,132,132,132,132,132,132,132,255,15,31,23,26,31,14,15,7,255,136,255,8
    DEFB 8,8,8,8,255,136,255,66,66,66,66,66,240,248,232,88,248,112,240,224,66,66,66,66,66,66,66,255,132,132,132,132
    DEFB 132,132,132,132,3,0,31,55,53,55,53,23,132,132,132,132,132,0,255,255,15,13,12,12,28,0,0,0,192,0,248,236
    DEFB 172,236,172,232,66,66,66,66,66,66,66,66,240,112,96,96,112,0,0,0,66,66,66,66,66,0,255,255,126,255,153,153
    DEFB 231,126,90,0,126,255,153,153,231,126,90,0,0,0,0,0,3,15,29,53,0,0,0,0,240,252,239,175,0,0,0,0
    DEFB 0,0,255,255,0,0,0,0,0,0,248,252,192,192,192,192,192,192,192,192,63,31,0,255,255,0,127,76,82,82,76,127
    DEFB 0,255,255,0,246,237,0,255,255,0,255,153,238,221,0,255,255,0,255,50,165,165,153,255,0,255,255,0,74,74,50,255
    DEFB 0,255,255,0,236,216,0,255,255,0,254,102,150,150,102,254,0,255,255,0,192,255,255,192,192,192,192,192,192,192,192,192
    DEFB 255,255,0,0,0,0,0,0,0,1,3,3,1,7,31,124,240,224,224,192,0,0,0,0,0,0,3,63,0,0,0,0
    DEFB 0,31,248,0,248,192,0,0,0,0,0,0,0,0,7,63,63,60,56,48,0,0,0,0,127,224,0,0,0,0,0,63
    DEFB 248,0,0,3,4,124,252,192,0,0,0,0,31,16,0,0,15,31,28,16,0,0,0,255,0,0,0,254,0,0,0,255
    DEFB 0,0,0,15,254,0,0,62,254,128,0,0,15,0,0,12,15,1,0,0,0,0,0,252,31,0,0,192,0,0,0,0
    DEFB 254,7,0,0,255,15,0,0,240,255,63,15,0,6,7,3,0,0,0,0,0,0,0,0,0,248,31,0,0,0,0,0
    DEFB 0,0,192,252,0,0,224,252,255,63,31,15,31,3,0,0,0,128,128,128,128,224,248,62,15,7,7,3,0,0,0,0
    DEFB 0,128,192,192,3,3,1,0,0,0,0,0,192,224,224,240,124,31,7,1,0,0,0,0,0,0,192,248,48,56,60,63
    DEFB 63,7,0,0,63,3,0,0,0,0,0,0,0,248,31,0,0,0,0,0,0,0,0,0,192,252,124,4,16,28,31,15
    DEFB 0,0,16,31,0,0,224,127,0,0,0,0,3,0,0,248,63,0,0,0,0,0,128,254,62,0,0,254,0,0,1,15
    DEFB 12,0,0,15,254,0,0,0,255,0,0,0,15,0,0,0,255,0,0,0,15,63,255,240,0,0,15,255,0,0,0,0
    DEFB 3,7,6,0,192,0,0,31,252,0,0,0,0,0,7,254,0,0,0,0,15,31,63,255,252,224,0,0,128,128,128,0
    DEFB 0,0,3,31,0,31,248,0,0,0,0,0,252,192,0,0,0,0,0,0,3,7,7,15,62,248,224,128,192,192,128,0
    DEFB 0,0,0,0,30,63,109,127,51,30,127,0,0,0,128,191,183,183,183,0,0,0,0,255,189,189,189,0,0,0,0,192
    DEFB 246,254,246,0,255,255,0,127,64,94,82,82,255,255,0,255,129,189,165,165,94,76,94,64,127,0,255,0,189,153,189,129
    DEFB 255,0,255,0,255,255,0,254,2,122,74,74,122,50,122,2,254,0,255,0,0,0,0,0,0,0,1,3,0,0,1,7
    DEFB 28,112,192,128,0,0,0,0,0,0,0,1,0,0,0,0,0,1,31,248,15,124,224,0,0,0,0,0,128,0,0,0
    DEFB 0,0,0,0,0,0,0,0,3,255,192,0,0,0,0,0,255,224,0,0,0,0,0,0,255,7,0,0,0,0,0,0
    DEFB 192,255,3,0,0,0,0,0,0,128,248,31,0,0,0,0,0,0,0,128,1,0,0,0,0,0,0,0,240,62,7,0
    DEFB 0,0,0,0,0,0,128,224,56,14,3,1,0,0,0,0,0,0,128,192,0,0,0,0,1,3,7,14,12,24,56,48
    DEFB 96,96,192,192,14,28,112,224,192,128,0,0,0,0,0,0,0,0,1,7,0,0,0,0,28,124,248,224,15,62,60,48
    DEFB 32,0,0,0,0,7,31,30,0,0,0,0,0,254,254,0,0,0,0,0,0,0,0,0,0,1,15,31,0,0,0,0
    DEFB 30,254,248,128,0,15,15,0,0,0,0,0,0,224,254,127,7,0,0,0,0,0,0,0,8,15,15,1,0,0,0,0
    DEFB 0,128,240,248,0,0,0,0,0,6,7,7,0,0,0,0,0,0,128,224,240,124,62,15,7,3,1,1,112,56,14,7
    DEFB 3,1,0,0,0,0,0,0,128,128,128,128,0,0,0,0,128,192,224,112,48,24,28,12,6,6,3,3,1,1,1,3
    DEFB 3,3,3,3,192,128,128,128,0,0,0,0,3,3,3,3,3,1,1,1,0,0,0,0,128,128,128,192,8,8,24,24
    DEFB 24,56,56,56,56,56,56,24,24,24,8,8,0,0,0,0,0,4,4,4,4,4,4,0,0,0,0,0,28,16,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,16,28,62,15,7,3,1,1,1,0,0,1,1,1,3,7,15,62,128,128,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,128,128,3,1,1,1,0,0,0,0,128,128,128,192,192,192,192,192,0,0,0,0
    DEFB 1,1,1,3,192,192,192,192,192,128,128,128,192,192,96,96,48,56,24,12,14,7,3,1,0,0,0,0,0,0,128,192
    DEFB 224,112,28,14,0,0,0,32,48,60,62,15,7,1,0,0,0,0,0,0,224,248,124,28,0,0,0,0,31,15,1,0
    DEFB 0,0,0,0,128,248,254,30,0,0,0,0,0,0,0,0,30,31,7,0,0,0,0,0,0,254,254,0,1,15,15,8
    DEFB 0,0,0,0,248,240,128,0,0,0,0,0,0,0,0,0,0,15,15,0,0,0,0,7,127,254,224,0,1,1,3,7
    DEFB 15,62,124,240,7,7,6,0,0,0,0,0,224,128,0,0,0,0,0,0,128,128,128,128,0,0,0,0,0,0,1,3
    DEFB 7,14,56,112,3,3,6,6,12,28,24,48,112,224,192,128,0,0,0,0,3,1,0,0,0,0,0,0,128,192,112,28
    DEFB 7,1,0,0,0,0,0,0,0,224,124,15,248,31,1,0,0,0,0,0,0,192,255,3,0,0,0,0,0,0,224,255
    DEFB 0,0,0,0,0,0,7,255,0,0,0,0,0,3,255,192,0,0,0,0,0,0,0,0,0,7,62,240,31,248,128,0
    DEFB 0,0,0,0,1,3,14,56,224,128,0,0,192,128,0,0,0,0,0,0,0,0,0,0,0,0,4,4,0,0,0,1
    DEFB 11,11,15,15,31,4,4,4,4,4,4,4,9,15,15,0,2,2,3,10,0,0,0,128,224,224,240,240,32,240,240,0
    DEFB 192,192,128,136,0,0,1,0,2,6,19,42,46,46,59,170,238,238,187,170,174,238,187,170,238,238,187,0,238,238,187,170
    DEFB 238,238,187,0,236,236,185,170,238,238,187,170,0,0,128,128,128,168,184,168,0,1,7,15,63,127,126,125,255,255,255,255
    DEFB 128,63,255,192,255,255,255,255,127,63,219,207,255,255,255,255,254,252,219,243,255,255,255,255,1,252,255,3,0,128,224,240
    DEFB 252,254,126,190,125,123,123,123,123,123,123,125,125,126,127,127,127,127,127,127,158,63,97,105,111,102,48,159,109,101,37,37
    DEFB 101,109,205,155,207,240,63,143,224,255,254,254,56,247,207,24,119,111,108,73,182,166,164,164,166,182,179,217,121,252,134,182
    DEFB 246,102,12,249,28,239,243,56,216,237,109,109,243,15,252,241,7,255,255,255,190,222,222,222,222,222,222,190,190,126,254,254
    DEFB 254,254,254,254,127,127,127,127,63,31,31,15,254,254,255,255,255,255,255,255,73,109,110,119,177,156,207,243,237,217,59,243
    DEFB 198,29,251,231,255,255,127,127,255,255,255,255,254,254,254,254,252,248,248,240,0,15,63,127,255,199,147,199,0,0,0,0
    DEFB 3,15,31,63,255,127,112,63,31,192,247,251,0,240,252,254,255,227,201,227,255,254,14,252,248,3,239,223,0,0,0,0
    DEFB 192,240,248,252,2,3,35,55,119,119,111,238,0,16,24,56,186,250,118,119,222,221,91,123,59,29,7,0,183,187,187,218
    DEFB 220,184,224,0,0,8,24,28,93,95,110,238,64,192,196,236,238,238,246,119,237,221,221,91,59,29,7,0,123,187,218,222
    DEFB 220,184,224,0,61,57,59,59,59,60,31,15,253,254,223,175,223,254,3,254,3,15,63,61,0,127,255,0,255,255,255,239
    DEFB 0,255,255,0,191,127,251,245,251,127,192,127,188,156,220,220,220,60,248,240,255,255,255,247,0,255,255,0,192,240,252,188
    DEFB 0,254,255,0,237,221,221,91,59,29,7,0,123,187,218,222,220,184,224,0,222,221,91,123,59,29,7,0,183,187,187,218
    DEFB 220,184,224,0,198,198,198,255,255,198,198,198,49,49,49,255,255,49,49,49,198,198,198,255,198,198,132,132,49,49,49,255
    DEFB 49,49,33,33,0,1,1,1,5,5,5,5,5,5,6,6,6,6,5,5,5,7,5,7,5,70,5,70,70,70,6,6
    DEFB 6,6,6,6,6,6,1,1,5,7,7,7,7,7,5,6,6,6,6,6,6,5,5,5,6,6,6,6,6,6,6,6
    DEFB 6,6,5,5,5,5,6,6,6,6,6,6,6,6,5,5,70,70,70,70,70,70,5,3,3,3,3,3,3,3,3,3
    DEFB 3,66,66,3,3,3,3,3,3,5,5,5,5,5,5,5,5,5,7,7,7,7,7,7,7,7,7,7,7,7,3,3
    DEFB 3,7,3,3,7,3,3,7,3,7,7,3,7,3,5,7,7,7,7,7,3,7,7,7,7,7,7,7,7,3,3,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,7,7,7,7,7,7,5,5,7,5,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65
    DEFB 65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,65,7,7,70,70,7,70,70,70,70,70,70,70,5,5,5
    DEFB 5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,70,70,70,70,70
    DEFB 70,70,70,5,5,7,7,5,5,7,7,66,66,66,66,3,3,3,3,1,2,3,3,1,1,3,4,2,1,5,6,1
    DEFB 2,7,8,1,1,9,3,2,1,3,3,1,2,0,10,1,1,11,12,2,1,13,0,1,1,3,0,2,1,10,11,1
    DEFB 2,12,13,1,1,0,3,3,3,3,3,3,14,3,15,16,0,0,17,0,18,19,0,20,21,22,23,24,3,25,3,0
    DEFB 26,0,27,28,29,30,31,32,0,33,0,3,0,3,0,26,28,27,30,29,32,31,33,0,3,0,3,21,24,23,25,3
    DEFB 3,34,35,3,36,34,36,37,38,39,38,38,40,38,41,42,3,42,35,43,44,34,35,45,46,34,35,47,48,34,35,3
    DEFB 43,34,35,44,45,34,35,46,47,34,35,48,3,34,35,0,49,50,51,0,0,0,0,0,52,0,53,54,0,55,0,52
    DEFB 54,53,55,0,0,0,0,0,56,57,58,59,0,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,64,65,0
    DEFB 0,76,77,78,79,80,81,82,63,50,65,0,75,50,65,1,2,83,84,1,1,85,86,2,1,87,88,0,21,0,23,89
    DEFB 90,91,92,93,94,95,96,90,97,92,98,99,92,34,35,95,96,34,35,92,100,34,35,82,63,3,101,82,63,102,103,82
    DEFB 63,104,3,82,63,3,3,82,63,101,102,82,63,103,104,3,105,34,35,106,107,34,35,108,3,34,35,105,106,34,35,107
    DEFB 108,34,35,0,0,0,76,0,0,77,0,74,49,64,51,0,78,0,80,79,0,81,0,82,109,50,51,2,1,110,111,1
    DEFB 2,112,113,114,115,0,116,117,118,119,0,3,0,34,35,0,120,34,35,121,0,34,35,0,3,34,35,122,123,124,125,126
    DEFB 127,128,129,130,131,132,133,134,135,136,137,1,1,3,138,2,1,139,139,1,2,139,139,1,1,139,3,1,2,4,5,1
    DEFB 1,6,7,2,1,8,9,2,1,5,6,1,2,7,8,3,139,3,139,139,139,139,139,138,139,139,139,139,21,139,23,14
    DEFB 16,15,140,0,0,141,142,18,20,143,22,16,0,144,144,0,18,144,144,20,3,22,3,3,139,34,35,139,138,34,35,139
    DEFB 139,34,35,139,3,34,35,36,145,36,146,147,148,149,150,151,42,152,42,153,153,154,154,0,0,155,156,157,158,159,160,161
    DEFB 162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,0,0,177,178,179,180,0,0,181,182,183,184,185,186,187,188,189
    DEFB 190,191,192,193,194,195,196,197,198,199,200,201,202,0,0,16,0,140,141,0,18,142,143,145,147,146,149,148,151,150,152,0
    DEFB 0,203,204,0,0,205,206,207,208,209,210,208,211,210,212,1,2,138,139,1,1,139,139,139,138,139,139,139,3,139,3,138
    DEFB 139,34,35,82,63,138,139,82,63,139,139,1,2,4,5,1,1,6,7,2,1,8,9,14,16,15,0,0,0,17,19,18
    DEFB 20,0,22,36,37,36,39,38,38,38,38,40,42,41,42,0,0,213,214,215,216,217,218,219,220,0,0,221,222,0,0,223
    DEFB 224,225,226,0,0,227,228,0,229,0,230,231,0,0,0,232,233,234,218,235,236,237,238,239,240,241,242,243,244,225,245,0
    DEFB 246,247,0,248,0,249,0,250,251,252,253,0,254,0,255,0,0,0,1,2,0,3,0,0,4,0,5,6,0,7,0,8
    DEFB 9,10,11,0,12,0,13,0,0,14,0,15,224,16,17,18,19,20,21,22,23,24,25,215,26,27,28,29,0,0,30,31
    DEFB 0,32,0,33,34,0,0,35,224,225,36,0,0,37,38,0,0,39,40,215,41,42,218,43,44,0,0,1,1,3,83,2
    DEFB 1,84,85,1,2,86,87,1,1,88,3,3,89,3,91,90,93,92,95,94,90,96,92,97,21,98,23,97,3,98,3,3
    DEFB 99,34,35,92,95,34,35,96,92,34,35,100,3,34,35,45,46,47,48,49,0,50,0,51,52,53,54,55,56,54,54,1
    DEFB 1,3,57,2,1,58,59,1,2,60,61,1,1,62,3,3,63,3,64,65,66,67,68,69,70,71,72,73,21,74,23,73
    DEFB 3,74,3,3,75,34,35,76,77,34,35,78,79,34,35,80,3,34,35,0,81,82,83,84,0,85,86,87,88,89,90,91
    DEFB 92,93,94,95,96,97,98,99,100,101,102,91,92,103,104,87,88,105,106,87,88,89,90,91,92,93,94,91,92,103,104,87
    DEFB 88,105,106,1,2,0,110,1,1,111,112,2,1,113,0,0,114,0,0,115,117,116,119,118,0,0,0,0,0,34,35,120
    DEFB 121,34,35,107,108,107,108,107,108,109,110,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,68,17,68,17,85,68
    DEFB 16,81,85,85,84,65,17,5,65,80,80,20,5,0,0,0,0,0,0,0,0,0,0,0,0,0,85,17,85,85,64,80
    DEFB 80,16,68,85,85,17,17,4,5,5,1,84,81,85,85,85,85,85,85,85,85,85,85,0,0,0,0,0,0,0,0,85
    DEFB 85,170,170,85,85,170,170,170,170,170,170,170,170,170,170,170,85,85,170,170,170,170,170,170,170,170,170,170,170,170,85,85
    DEFB 170,170,170,170,170,170,170,170,170,0,0,0,0,170,170,170,170,170,170,170,80,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,64,16,170,136,34,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,102,85,153,102,85,153,102,85,153
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170,170
    DEFB 170,170,170,170,170,170,170,170,170,85,85,85,85,170,170,170,170,170,170,170,170,170,170,0,1,2,3,4,5,6,7,8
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
    DEFB 0,1,101,102,4,5,0,13,103,104,105,106,18,107,108,109,13,14,110,111,112,26,13,27,113,114,115,116,27,117,118,119
    DEFB 27,28,120,120,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,68,69,70,68,68,40,40,68,65,66,67,68,68,40,40,47,27,74,75,27,27,40,40,27,71
    DEFB 72,73,27,27,40,40,50,40,40,40,40,40,40,40,40,121,122,123,124,125,126,127,50,40,40,40,40,40,40,40,40,128
    DEFB 129,130,131,132,133,134,50,53,53,53,53,53,53,53,53,53,53,81,40,40,47,53,54,0,1,101,102,4,5,98,99,100
    DEFB 0,1,2,3,4,5,0,13,14,135,136,17,18,107,108,109,13,14,15,16,112,26,13,27,28,137,138,31,27,117,118,119
    DEFB 27,28,29,30,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,139,140,40,40,139,140,40,40,139,140,40,40,50,39,40,40,141,142,40,40,141,142
    DEFB 40,40,141,142,40,40,50,39,40,40,40,40,40,40,40,40,40,40,40,40,40,51,50,39,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,52,50,54,81,40,40,47,53,53,53,53,53,53,53,53,53,53,54,0,94,95,96,97,5,143,144,95
    DEFB 0,94,95,96,97,5,0,13,103,104,105,106,18,104,145,104,13,103,104,105,146,26,13,27,113,114,115,116,27,115,147,115
    DEFB 27,113,114,115,116,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,39,40,40,148,149,149,148,40,40,148,149,149,148,40,40,40,39,40,40,115,114,115,115,40,40
    DEFB 115,114,115,115,40,40,40,39,51,40,40,78,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,78,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,54,53,53,53,53,53,53,53,53,53,53,53,0,1,101,102,4,5,150,151,152
    DEFB 0,1,101,102,4,5,0,13,14,110,111,17,18,153,154,155,13,14,110,111,112,26,13,27,28,120,120,31,27,156,157,158
    DEFB 27,28,120,120,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,159,160,161,162
    DEFB 163,164,40,40,40,40,40,65,66,67,68,165,166,167,168,169,170,171,172,65,66,67,68,71,72,73,27,173,174,175,176,177
    DEFB 40,178,179,71,72,73,27,40,40,40,40,180,181,182,183,184,185,186,187,40,76,77,50,40,40,40,40,40,188,189,190,191
    DEFB 192,193,40,40,79,80,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,194,195,196,197,5,98,99,100
    DEFB 0,194,195,196,197,5,0,13,198,199,200,201,18,107,108,109,13,198,199,200,202,26,13,27,203,204,205,206,27,117,118,119
    DEFB 27,203,204,205,206,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,81,40,40,207,208,40,40,207,208,40,40,207,208,40,40,44,39,40,40,209,210,40,40,209,210
    DEFB 40,40,209,210,40,40,44,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,53,81,40,40,47,53,53,53,53,53,53,53,0,211,212,213,214,5,98,99,100
    DEFB 0,211,212,213,214,5,0,13,215,216,217,218,18,107,108,109,13,215,216,217,219,26,13,27,220,221,222,223,27,117,118,119
    DEFB 27,220,221,222,223,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,81,40,40,224,225,40,40,226,227,40,40,224,225,40,40,40,39,40,40,228,229,40,40,230,231
    DEFB 40,40,228,229,40,40,40,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,0,211,212,213,214,5,98,99,100
    DEFB 0,211,212,213,214,5,0,13,215,216,217,218,18,107,108,109,13,215,216,217,219,26,13,27,220,221,222,223,27,117,118,119
    DEFB 27,220,221,222,223,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,81,40,40,224,225,40,40,232,233,40,40,224,225,40,40,40,39,40,40,228,229,40,40,234,235
    DEFB 40,40,228,229,40,40,40,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,0,9,10,11,12,5,150,151,152
    DEFB 0,1,101,102,4,5,0,13,22,23,24,58,18,153,154,155,13,14,110,111,112,26,13,27,35,36,37,38,27,156,157,158
    DEFB 27,28,120,120,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,40,40,68,69,70,68,68,40,40,65,66,67,68,40,40,50,40,40,27,74,75,27,27,40,40
    DEFB 71,72,73,27,40,40,50,40,40,40,40,78,40,40,40,40,40,40,40,40,40,51,50,40,40,40,40,78,40,40,40,40
    DEFB 40,40,40,40,40,52,50,53,53,53,53,54,53,53,53,53,53,53,53,53,53,53,54,0,194,195,196,197,5,236,237,238
    DEFB 0,194,195,196,197,5,0,13,198,199,200,201,18,239,240,241,13,198,199,200,202,26,13,27,203,204,205,206,27,242,243,242
    DEFB 27,203,204,205,206,27,27,39,40,40,40,41,42,40,78,40,40,40,40,40,40,244,40,39,40,40,40,40,40,40,78,40
    DEFB 40,40,40,40,40,245,40,39,40,40,65,66,67,65,66,67,65,66,67,68,40,40,47,39,40,40,71,72,73,71,72,73
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,194,195,196,197,5,236,237,238
    DEFB 0,194,195,196,197,5,0,13,198,199,200,201,18,239,240,241,13,198,199,200,202,26,13,27,203,204,205,206,27,242,243,242
    DEFB 27,203,204,205,206,27,27,39,40,40,40,41,42,40,78,40,40,40,40,40,40,43,40,39,40,40,40,40,40,40,78,40
    DEFB 40,40,40,40,40,40,40,39,40,40,65,66,67,65,66,67,65,66,67,68,40,40,47,39,40,40,71,72,73,71,72,73
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,94,95,96,97,5,236,237,238
    DEFB 0,1,2,3,4,5,0,13,103,104,105,106,18,239,240,241,13,14,15,16,112,26,13,27,113,114,115,116,27,242,243,242
    DEFB 27,28,29,30,31,27,27,40,40,40,40,41,42,40,40,40,40,40,40,40,40,43,50,40,40,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,148,149,149,148,149,40,40,40,148,149,149,148,149,40,40,44,115,114,115,115,114,40,40,40,115
    DEFB 114,115,115,114,40,40,44,39,76,77,40,40,40,40,40,40,40,78,40,40,40,40,40,39,79,80,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,54,53,53,53,53,53,0,1,2,3,4,5,236,237,238
    DEFB 0,1,101,102,4,5,0,13,14,15,16,17,18,239,240,241,13,14,110,111,112,26,13,27,28,29,30,31,27,242,243,242
    DEFB 27,28,120,120,31,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,68,65,66,67,68,68,40,40,40,65,66,67,68,40,40,47,27,71,72,73,27,27,40,40,40
    DEFB 71,72,73,27,40,40,50,40,40,40,40,121,122,123,124,125,126,127,40,40,40,51,50,40,40,40,40,128,129,130,131,132
    DEFB 133,134,40,40,40,52,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,1,101,102,4,5,98,99,100
    DEFB 0,1,101,102,4,5,0,13,14,135,136,17,18,107,108,109,13,14,135,136,112,26,13,27,28,137,138,31,27,117,118,119
    DEFB 27,28,137,138,31,27,27,40,40,40,40,40,78,40,40,40,40,40,40,40,40,43,40,40,40,40,40,40,78,40,40,40
    DEFB 40,40,40,40,40,40,40,81,40,40,65,66,67,68,40,40,65,66,67,68,40,40,40,39,40,40,71,72,73,27,40,40
    DEFB 71,72,73,27,40,40,40,39,51,40,40,40,40,40,40,40,40,78,40,40,40,40,40,39,52,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,54,53,53,53,53,53,53,53,53,53,54,53,53,53,53,53,0,1,101,102,4,5,98,99,100
    DEFB 0,1,101,102,4,5,0,13,14,110,111,17,18,107,108,109,13,14,110,111,112,26,13,27,28,120,120,31,27,117,118,119
    DEFB 27,28,120,120,31,27,27,40,40,40,40,41,42,40,40,121,122,123,124,125,126,127,50,40,40,40,40,40,40,40,40,128
    DEFB 129,130,131,132,133,134,50,68,68,68,40,40,40,68,68,68,40,40,40,65,66,67,68,27,27,27,40,40,40,27,27,27
    DEFB 40,40,40,71,72,73,27,40,121,122,123,124,125,126,127,40,40,40,40,40,76,77,50,40,128,129,130,131,132,133,134,40
    DEFB 40,40,40,40,79,80,50,53,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54,0,211,212,213,214,5,150,151,152
    DEFB 0,94,95,96,97,5,0,13,215,216,217,218,18,153,154,155,13,103,104,105,146,26,13,27,220,221,222,223,27,156,157,158
    DEFB 27,113,114,115,116,27,27,39,40,40,40,41,42,40,40,40,40,78,40,40,40,43,40,39,40,40,40,40,40,40,40,40
    DEFB 40,78,40,40,40,40,40,39,40,40,68,68,68,40,40,40,65,66,67,68,40,40,47,39,40,40,27,27,27,40,40,40
    DEFB 71,72,73,27,40,40,50,39,51,40,40,40,40,40,40,40,40,40,40,40,40,40,50,39,52,40,40,40,40,40,40,40
    DEFB 40,40,40,40,40,40,50,54,53,53,53,53,53,53,53,53,53,53,53,53,53,53,54
    SECTION BANK_7
    DEFB 7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22
    DEFB 127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248
    DEFB 255,181,248,224,255,205,240,224,255,252,224,0,255,123,240,224,127,31,248,240,63,30,248,240,62,28,248,112,126,60,252,120
    DEFB 7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22
    DEFB 127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248
    DEFB 255,181,248,224,255,205,252,224,255,126,254,252,127,31,252,240,31,15,240,192,31,14,224,192,31,14,224,192,31,15,240,224
    DEFB 7,3,130,0,15,7,199,130,31,13,239,198,63,27,255,230,63,31,255,230,63,0,247,2,127,63,255,246,127,35,255,22
    DEFB 127,55,255,182,63,31,255,230,63,27,255,111,127,12,255,207,255,123,255,30,255,253,254,236,255,205,255,254,255,181,254,248
    DEFB 255,181,248,224,255,205,248,224,255,123,252,248,127,31,252,248,127,60,252,120,252,120,124,56,248,96,62,28,248,112,63,30
    DEFB 3,0,252,168,79,3,252,248,255,79,254,252,255,127,255,254,127,63,255,254,255,111,255,255,255,255,255,255,255,239,255,255
    DEFB 255,110,255,255,255,159,255,126,255,223,254,124,223,14,126,60,30,12,60,24,30,12,60,24,62,28,124,56,28,0,56,0
    DEFB 3,0,252,168,79,3,252,248,255,79,254,252,255,127,255,254,127,63,255,254,255,111,255,255,255,255,255,255,255,239,255,255
    DEFB 255,110,255,255,255,159,255,126,255,223,254,124,223,14,124,56,63,26,252,88,62,24,120,48,124,56,60,24,56,0,24,0
    DEFB 40,0,0,0,124,40,0,0,254,124,3,0,255,110,7,3,255,254,15,6,255,254,254,12,255,143,255,254,255,111,255,254
    DEFB 111,7,255,254,7,3,255,254,7,3,255,222,15,7,223,14,15,6,223,139,31,12,255,153,29,8,251,209,60,24,255,89
    DEFB 40,0,0,0,124,40,0,0,254,124,3,0,255,110,7,3,255,254,15,6,255,254,254,12,255,143,255,254,255,111,255,254
    DEFB 111,7,255,254,7,3,255,254,7,3,255,222,7,3,254,156,3,1,252,176,3,1,252,184,7,3,188,24,7,2,56,16
    DEFB 15,0,14,4,31,15,159,14,127,31,255,142,255,127,254,228,127,0,238,4,63,22,206,132,63,31,206,132,63,15,206,4
    DEFB 127,47,254,68,255,118,254,244,255,121,254,252,255,95,255,158,255,95,223,142,255,86,206,132,255,95,206,132,255,86,206,132
    DEFB 127,31,206,132,63,22,206,132,127,63,238,196,127,63,238,196,63,25,206,132,63,25,206,132,127,57,238,196,57,0,196,0
    DEFB 15,0,14,4,31,15,159,14,127,31,255,142,255,127,254,228,127,0,238,4,63,22,206,132,63,31,206,132,63,15,206,4
    DEFB 127,47,254,68,255,118,254,244,255,121,254,252,255,95,255,158,255,95,223,142,255,86,206,132,255,95,206,132,255,86,206,132
    DEFB 127,31,206,132,63,22,206,132,127,63,238,196,127,63,238,196,63,25,206,132,121,48,238,196,249,112,254,228,112,0,228,0
    DEFB 15,7,240,224,31,15,248,240,63,31,252,248,63,19,252,200,63,19,252,200,63,30,252,120,31,15,248,240,31,10,248,80
    DEFB 15,7,240,224,63,0,252,0,127,63,254,252,255,111,255,246,255,101,255,166,255,111,255,246,255,101,255,166,255,103,255,230
    DEFB 119,35,238,196,47,7,244,224,31,13,248,176,31,12,248,48,30,12,120,48,30,12,120,48,62,28,124,56,28,0,56,0
    DEFB 15,7,240,224,31,15,248,240,63,31,252,248,63,19,252,200,63,19,252,200,63,30,252,120,31,15,248,240,31,10,248,80
    DEFB 15,7,240,224,63,0,252,0,127,63,254,252,255,111,255,246,255,101,255,166,255,111,255,246,255,101,255,166,255,103,255,230
    DEFB 119,35,238,196,47,7,244,224,31,13,248,176,61,24,248,48,60,24,60,24,120,48,60,24,124,56,62,28,56,0,28,0
    DEFB 3,1,192,128,7,3,224,192,7,3,224,192,15,7,240,224,63,15,252,240,127,63,254,252,63,0,252,0,31,11,224,64
    DEFB 31,15,228,192,31,7,206,132,63,31,255,142,127,63,255,190,127,61,254,252,255,125,252,248,255,117,248,224,255,111,224,192
    DEFB 127,15,224,192,63,31,240,224,63,29,240,224,63,29,240,224,127,61,248,240,125,56,248,240,253,120,252,248,120,0,248,0
    DEFB 3,1,199,130,7,3,238,196,7,3,255,202,15,7,255,238,63,15,255,246,127,63,254,252,63,0,255,6,31,11,254,76
    DEFB 31,15,254,220,31,7,252,184,63,31,252,248,127,63,248,224,127,61,224,192,255,125,224,192,255,117,224,192,255,111,224,192
    DEFB 127,15,224,192,63,31,240,224,63,29,240,224,63,29,240,224,127,61,248,240,125,56,248,240,253,120,252,248,120,0,248,0
    DEFB 15,3,192,0,63,15,236,192,255,63,255,204,255,247,255,211,255,119,255,236,127,63,252,200,63,15,232,192,15,3,192,0
    DEFB 24,0,0,0,63,24,0,0,255,55,192,0,255,254,224,192,255,31,240,192,31,15,252,240,15,7,255,252,7,3,255,199
    DEFB 3,1,199,0,7,3,128,0,25,0,224,192,63,24,240,224,255,54,240,224,255,254,248,240,255,31,248,240,31,15,252,248
    DEFB 15,7,254,252,7,0,254,252,0,0,255,30,0,0,30,0,228,64,39,2,255,228,255,39,255,119,255,238,255,126,255,126
    DEFB 127,61,254,188,127,63,254,252,63,27,252,216,31,9,248,144,11,1,208,128,4,0,32,0,15,4,240,32,31,7,248,224
    DEFB 127,31,254,248,255,125,255,190,255,255,255,255,255,243,255,207,247,194,239,67,195,129,195,129,15,3,240,192,31,15,248,240
    DEFB 63,28,252,56,60,24,60,24,126,48,126,12,127,54,254,108,126,52,126,44,124,48,62,12,124,56,62,28,254,124,127,62
    DEFB 255,126,255,126,255,254,255,127,255,246,255,111,255,246,255,111,255,118,255,110,127,55,254,236,63,23,252,232,31,7,248,224
    DEFB 31,14,248,240,31,14,248,240,63,30,252,248,63,26,252,184,127,50,254,156,119,34,190,20,15,3,240,192,31,15,248,240
    DEFB 63,28,252,56,60,24,60,24,126,48,126,12,127,54,254,108,126,52,126,44,124,48,62,12,124,56,62,28,254,124,127,62
    DEFB 255,126,255,126,255,254,255,127,255,246,255,111,255,246,255,111,255,118,255,110,127,55,254,236,63,23,252,232,31,7,248,224
    DEFB 31,15,248,112,31,15,248,112,63,31,252,120,63,29,252,88,127,57,254,76,125,40,238,68,7,3,128,0,0,0,15,7
    DEFB 192,128,0,0,31,13,224,192,0,0,63,27,240,224,0,0,63,31,240,224,0,0,63,0,240,0,0,0,127,63,248,240
    DEFB 0,0,127,35,248,16,0,0,127,55,248,176,0,0,63,31,240,224,0,0,63,27,248,96,0,0,127,12,252,200,0,0
    DEFB 255,123,255,28,255,0,255,253,255,251,255,255,255,205,255,251,255,255,255,181,255,200,255,0,255,181,248,224,0,0,255,205
    DEFB 240,224,0,0,255,252,224,0,0,0,255,123,248,224,0,0,127,31,252,248,0,0,127,60,252,120,0,0,252,120,124,56
    DEFB 0,0,248,112,126,60,0,0,1,0,207,132,243,33,132,0,1,0,255,207,255,243,142,4,1,0,255,255,255,255,158,12
    DEFB 1,0,255,255,255,255,158,12,0,0,255,0,255,0,30,12,0,0,255,127,255,254,30,12,1,0,255,231,255,231,158,12
    DEFB 1,0,255,211,255,203,158,12,33,0,255,231,255,231,158,12,112,32,255,127,255,254,30,12,248,112,255,117,255,174,30,12
    DEFB 252,120,127,53,254,172,62,12,254,124,63,31,252,248,126,44,255,118,127,0,254,0,254,108,127,62,255,127,255,254,254,108
    DEFB 63,29,255,255,255,255,254,172,63,29,255,143,255,241,254,172,31,11,255,175,255,245,254,204,31,11,255,143,255,241,254,204
    DEFB 15,3,255,191,255,253,254,204,15,7,255,191,255,253,254,236,15,7,255,159,255,249,254,236,15,7,255,79,255,242,254,236
    DEFB 7,2,255,224,255,7,252,64,3,1,255,241,247,224,126,60,7,3,255,245,248,240,60,24,7,3,255,237,248,240,24,0
    DEFB 7,3,255,206,248,240,0,0,15,7,239,192,252,248,0,0,15,7,192,128,252,120,0,0,31,15,192,128,254,124,0,0
    DEFB 15,0,128,0,124,0,0,0,1,0,207,132,243,33,132,0,1,0,255,207,255,243,142,4,1,0,255,255,255,255,158,12
    DEFB 1,0,255,255,255,255,158,12,0,0,255,0,255,0,30,12,0,0,255,127,255,254,30,12,1,0,255,231,255,231,158,12
    DEFB 1,0,255,211,255,203,158,12,33,0,255,231,255,231,158,12,112,32,255,127,255,254,30,12,248,112,255,117,255,174,30,12
    DEFB 252,120,127,53,254,172,62,12,254,124,63,31,252,248,126,44,255,118,127,0,254,0,254,108,127,62,255,127,255,254,254,108
    DEFB 63,29,255,255,255,255,254,172,63,29,255,143,255,241,254,172,31,11,255,175,255,245,254,204,31,11,255,143,255,241,254,204
    DEFB 15,3,255,191,255,253,254,204,15,7,255,191,255,253,254,236,15,7,255,159,255,249,254,236,15,7,255,79,255,242,254,236
    DEFB 7,2,255,224,255,7,252,64,3,1,255,243,247,224,126,60,3,1,255,233,248,240,60,24,7,3,255,221,248,240,24,0
    DEFB 15,7,255,156,252,248,0,0,31,15,220,128,252,120,0,0,31,15,128,0,126,60,0,0,63,31,128,0,127,62,0,0
    DEFB 31,0,0,0,62,0,0,0,0,0,0,0,0,0,0,0,0,33,115,33,51,63,54,63,0,8,152,8,152,248,208,240
    DEFB 102,255,255,255,126,60,24,0,102,153,129,129,66,36,24,0,16,56,124,0,124,84,16,0,24,60,24,152,220,220,237,255
    DEFB 255,0,217,217,0,255,127,0,3,7,3,71,239,239,239,255,255,0,219,219,0,255,255,0,0,128,0,136,220,220,222,255
    DEFB 255,0,118,118,0,255,255,0,96,240,96,97,231,231,207,255,255,0,207,207,0,255,254,0,1,3,3,7,15,15,29,24
    DEFB 0,0,32,32,96,224,240,240,26,27,15,7,0,31,15,7,112,112,96,224,0,248,240,224,3,3,7,15,0,31,63,0
    DEFB 192,192,224,240,0,248,252,0,0,0,4,4,6,7,15,15,128,192,192,224,240,240,184,24,14,14,6,7,0,31,15,7
    DEFB 88,216,240,224,0,248,240,224,0,0,0,1,6,31,15,7,0,0,0,128,176,248,240,224,3,3,7,15,0,31,63,0
    DEFB 192,192,224,240,0,248,252,0,60,102,110,126,118,102,60,0,24,56,24,24,24,24,60,0,60,102,6,28,48,98,126,0
    DEFB 60,102,6,28,6,102,60,0,12,28,60,108,126,12,30,0,126,96,124,6,6,102,60,0,28,48,96,124,102,102,60,0
    DEFB 126,70,12,24,24,48,48,0,60,102,102,60,102,102,60,0,60,102,102,62,6,12,56,0,60,100,96,60,6,70,60,0
    DEFB 214,214,214,214,214,254,108,0,120,48,48,48,48,48,120,0,126,98,96,120,96,96,240,0,254,154,24,24,24,24,60,0
    DEFB 60,102,192,252,192,102,60,0,204,102,118,126,110,102,227,0,60,102,195,195,195,102,60,0,224,96,108,118,102,102,246,0
    DEFB 62,98,192,206,198,102,60,0,60,102,14,126,204,206,118,0,248,108,102,108,120,108,230,0,108,254,214,214,214,214,198,0
    DEFB 198,102,60,24,24,48,96,0,204,102,102,102,102,102,59,0,240,96,96,96,96,98,254,0,248,108,108,124,102,102,252,0
    DEFB 112,24,60,102,198,102,60,0,60,102,192,192,192,102,60,0,248,108,102,108,120,96,240,0,60,102,110,126,118,102,60,0
    DEFB 230,108,120,112,120,108,231,0,198,102,102,108,60,56,16,0,60,102,195,195,219,110,59,0,0,15,31,63,127,111,127,0
    DEFB 0,240,248,248,248,240,192,0,4,12,12,0,127,127,127,0,0,0,0,0,248,250,250,28,63,127,111,111,111,127,64,63
    DEFB 252,252,124,124,252,248,4,252,3,7,3,15,24,24,15,0,0,128,0,192,96,96,192,0,31,63,119,111,127,127,63,31
    DEFB 128,192,224,246,251,246,192,0,48,46,41,42,42,43,44,63,0,0,192,96,192,0,0,0,3,6,12,152,112,48,80,128
    DEFB 60,126,219,219,219,219,153,0,16,84,56,254,56,84,16,0,60,102,90,102,126,90,153,0,16,16,124,56,108,68,0,0
    DEFB 126,219,153,231,126,90,126,0,255,0,255,0,0,0,0,0,255,255,0,126,126,60,0,0,16,32,16,136,84,128,5,130
    DEFB 1,0,1,0,0,168,0,0,0,128,0,136,84,0,80,32,64,128,64,32,5,160,65,32,85,0,81,136,0,170,85,0
    DEFB 85,0,81,138,0,170,85,0,85,0,84,34,0,170,85,0,85,0,69,138,0,170,84,0,24,60,126,255,24,24,24,0
    DEFB 24,24,24,255,126,60,24,0,16,48,127,255,127,48,16,0,8,12,254,255,254,12,8,0,16,16,84,56,254,56,84,16
    DEFB 24,24,0,251,24,24,24,0,48,48,48,48,48,0,48,0,0,0,0,0,0,48,48,0,60,102,6,28,24,0,24,0
    DEFB 0,0,0,0,48,48,96,0,0,48,48,0,48,48,0,0,48,48,96,0,0,0,0,0,198,108,56,56,108,198,198,0
    DEFB 0,70,70,66,66,7,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,70,7,7,7,7,5,5,5,5
    DEFB 5,5,5,5,5,5,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,71,71
    DEFB 6,6,67,67,69,69,66,66,70,70,71,70,69,67,70,67,7,7,65,65,65,65,65,65,65,65,71,71,71,71,71,6
    DEFB 6,6,6,6,6,6,6,3,18,10,11,3,0,1,40,2,15,0,0,0,0,0,0,0,0,1,0,2,3,2,1,2
    DEFB 1,3,3,3,3,3,3,3,3,3,3,1,2,3,3,255,9,255,2,3,1,1,40,28,15,5,15,15,2,18,0,6
    DEFB 1,0,3,4,1,1,1,1,1,3,3,3,3,3,3,3,3,3,3,1,1,3,3,255,255,1,3,3,2,1,40,3
    DEFB 15,0,0,0,0,0,0,0,1,0,3,2,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,255
    DEFB 0,2,4,3,3,1,40,27,15,0,0,0,0,0,0,0,1,1,4,2,1,1,1,1,1,3,3,3,3,3,3,3
    DEFB 3,3,3,1,1,3,3,43,11,3,5,3,4,1,48,7,16,0,0,0,0,0,0,0,2,0,2,2,1,1,2,2
    DEFB 2,4,0,0,0,0,0,0,0,0,0,2,2,0,0,255,12,4,6,3,5,1,40,3,15,0,0,0,0,0,0,0
    DEFB 2,0,2,2,1,1,3,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,255,255,5,7,3,6,1,40,0
    DEFB 0,0,0,0,0,0,0,0,2,0,2,2,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,3,2,2,255
    DEFB 14,6,8,3,7,1,40,28,15,0,0,0,0,0,0,0,2,0,2,3,1,3,3,3,3,2,2,2,2,2,2,2
    DEFB 2,2,2,2,3,2,2,255,15,7,255,3,8,1,40,3,15,0,0,0,0,0,0,0,2,0,2,1,1,1,1,1
    DEFB 1,2,2,2,2,2,2,2,2,2,2,1,1,2,2,1,16,15,10,1,0,0,8,2,15,0,0,0,0,0,0,0
    DEFB 2,0,3,0,2,2,2,2,1,3,3,3,3,3,3,3,3,3,3,3,1,3,3,255,255,9,0,3,9,1,40,2
    DEFB 15,0,0,0,0,0,0,0,2,0,3,2,2,2,2,2,3,3,3,3,3,3,3,3,3,3,3,3,2,3,3,4
    DEFB 255,0,12,3,10,1,40,27,15,0,0,0,0,0,0,0,2,1,0,0,3,3,2,2,2,0,0,0,0,0,0,0
    DEFB 0,0,0,2,2,0,0,5,20,11,255,3,11,1,40,3,15,0,0,0,0,0,0,0,3,1,0,0,1,1,1,1
    DEFB 2,0,0,0,0,0,0,0,0,0,0,2,2,0,0,255,21,255,14,3,12,1,40,2,15,0,0,0,0,0,0,0
    DEFB 4,2,1,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,3,1,1,7,255,13,15,3,13,1,40,0
    DEFB 0,0,0,0,0,0,0,0,6,0,0,3,2,2,3,3,3,0,0,0,0,0,0,0,0,0,0,3,3,0,0,8
    DEFB 23,14,9,1,1,0,8,27,15,0,0,0,0,0,0,0,6,0,3,3,1,1,1,1,3,0,0,0,0,0,0,0
    DEFB 0,0,0,3,3,0,0,9,255,255,17,1,2,0,8,2,15,0,0,0,0,0,0,0,6,1,0,0,0,0,3,0
    DEFB 3,0,0,0,0,0,0,0,0,0,0,3,4,0,0,255,25,16,18,1,3,0,40,27,15,0,0,0,0,0,0,0
    DEFB 7,1,3,2,2,2,1,2,1,3,3,3,3,3,3,3,3,3,3,3,2,3,3,0,255,17,19,1,4,0,8,2
    DEFB 15,0,0,0,0,0,0,0,8,1,0,2,0,2,2,2,2,0,0,0,0,0,0,0,0,0,0,3,2,0,0,255
    DEFB 27,18,255,1,5,0,40,28,15,0,0,0,0,0,0,0,9,0,2,2,2,2,2,2,2,2,2,2,2,2,2,2
    DEFB 2,2,2,1,2,2,2,12,255,255,21,1,6,0,8,2,15,0,0,0,0,0,0,0,9,0,0,0,3,3,3,3
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,13,29,20,22,1,7,0,8,3,15,0,0,0,0,0,0,0
    DEFB 9,0,2,0,1,1,3,3,3,2,2,2,2,2,2,2,2,2,2,2,0,2,2,255,30,21,23,1,8,0,40,0
    DEFB 0,0,0,0,0,0,0,0,9,0,2,3,1,1,3,3,3,2,2,2,2,2,2,2,2,2,2,2,3,2,2,15
    DEFB 31,22,255,1,9,0,8,28,15,0,0,0,0,0,0,0,9,3,0,0,2,2,1,4,1,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,255,255,31,25,1,10,0,40,3,15,0,0,0,0,0,0,0,12,1,3,2,2,2,2,2
    DEFB 3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,17,255,24,255,1,11,0,8,28,15,1,15,15,37,25,0,0
    DEFB 13,1,0,0,2,2,2,2,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,255,255,255,27,1,12,0,40,2
    DEFB 15,10,14,15,7,0,30,0,14,1,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,19
    DEFB 255,26,28,1,14,0,8,0,0,0,0,0,0,0,0,0,15,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,3,0,0,0,255,255,27,255,1,15,0,40,28,15,0,0,0,0,0,0,0,16,1,2,2,2,2,2,2
    DEFB 2,2,2,2,2,2,2,2,2,2,2,4,2,2,2,21,255,255,30,1,16,0,8,2,15,0,0,0,0,0,0,5
    DEFB 17,1,0,0,4,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,22,255,29,255,1,17,0,8,2
    DEFB 15,2,15,15,38,31,0,5,18,0,0,0,4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,23
    DEFB 255,255,24,1,18,0,8,2,15,0,0,0,0,0,0,0,18,1,0,0,0,0,4,0,3,0,0,0,0,0,0,0
    DEFB 0,0,0,3,0,0,0,255,40,39,33,4,0,2,40,2,15,0,0,0,0,0,0,0,19,1,4,4,4,4,4,4
    DEFB 4,4,2,1,2,1,4,2,2,1,3,1,1,1,1,255,255,32,34,4,1,2,40,27,15,6,13,15,3,19,0,22
    DEFB 20,0,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,4,2,2,2,2,255,42,33,255,4,2,2,40,28
    DEFB 15,7,13,15,4,20,0,38,20,0,4,4,4,4,4,4,4,4,1,1,1,1,1,1,1,1,2,1,1,1,1,255
    DEFB 43,255,255,4,3,2,40,2,15,0,0,0,0,0,0,0,20,0,4,4,4,4,4,4,4,4,1,1,1,1,1,1
    DEFB 1,1,1,1,1,1,4,255,44,255,37,4,4,2,40,2,15,0,0,0,0,0,0,0,20,1,4,4,4,4,4,4
    DEFB 4,4,1,1,1,1,3,1,3,1,3,1,1,1,1,255,255,36,38,4,5,2,40,27,15,0,0,0,0,0,0,0
    DEFB 21,1,4,4,4,4,4,4,4,4,2,2,3,2,3,2,4,3,3,2,2,3,2,255,46,37,39,4,6,2,40,3
    DEFB 15,0,0,0,0,0,0,0,22,0,4,4,4,4,4,4,4,4,2,3,1,2,3,1,2,1,3,2,2,1,2,255
    DEFB 255,38,32,4,7,2,40,28,15,0,0,0,0,0,0,0,22,0,4,4,4,4,4,4,4,4,2,3,2,3,3,2
    DEFB 2,2,3,2,2,2,2,32,48,255,41,4,8,2,40,0,0,0,0,0,0,0,0,0,22,0,4,4,4,4,4,4
    DEFB 4,4,3,3,0,1,0,0,0,1,0,3,3,1,3,255,255,40,42,4,9,2,40,0,0,0,0,0,0,0,0,0
    DEFB 22,1,4,4,4,4,4,4,4,4,3,4,2,2,2,3,2,2,2,3,3,2,3,34,255,41,43,4,10,2,40,27
    DEFB 15,0,0,0,0,0,0,0,23,0,4,4,4,4,4,4,4,4,3,2,3,2,2,3,3,2,2,3,3,2,3,35
    DEFB 4,42,44,4,11,2,40,3,15,0,0,0,0,0,0,0,23,0,4,4,4,4,4,4,4,4,3,2,3,3,2,3
    DEFB 3,2,2,1,1,2,0,36,52,43,45,4,12,2,40,2,15,0,0,0,0,0,0,0,23,1,4,4,4,4,4,4
    DEFB 4,4,4,2,3,1,2,3,0,3,2,2,2,1,2,255,255,44,46,4,13,2,40,0,0,0,0,0,0,0,0,0
    DEFB 24,1,4,4,4,4,4,4,4,4,2,2,3,2,3,4,2,3,3,2,2,3,2,38,54,45,47,4,14,2,40,28
    DEFB 15,0,0,0,0,0,0,0,25,1,4,4,4,4,4,4,4,4,2,2,3,2,0,2,0,1,0,2,2,1,2,255
    DEFB 255,46,255,4,15,2,40,3,15,0,0,0,0,0,0,0,26,2,4,4,4,4,4,4,4,4,2,2,4,2,2,2
    DEFB 2,2,2,2,2,2,2,40,255,55,49,6,0,3,40,28,15,0,0,0,0,0,0,0,28,1,4,4,4,4,4,4
    DEFB 4,4,2,0,2,3,0,2,0,2,0,0,0,2,0,255,57,48,50,6,1,3,40,3,15,9,15,15,6,0,0,0
    DEFB 29,0,4,4,4,4,4,4,4,4,3,2,2,3,2,2,2,2,2,3,3,1,3,255,255,49,51,6,2,3,40,0
    DEFB 0,0,0,0,0,0,0,0,29,1,4,4,4,4,4,4,4,4,3,2,2,4,2,3,3,2,2,3,3,2,3,255
    DEFB 59,50,52,6,3,3,40,0,0,0,0,0,0,0,0,0,30,0,4,4,4,4,4,4,4,4,3,2,3,2,2,3
    DEFB 3,2,2,3,3,2,3,44,60,51,255,6,4,3,40,28,15,0,0,0,0,0,0,0,30,1,4,4,4,4,4,4
    DEFB 4,4,0,0,0,2,0,0,0,2,0,0,0,2,0,255,255,255,54,6,5,3,40,2,15,0,0,0,0,0,0,0
    DEFB 31,0,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,46,255,53,55,6,6,3,40,27
    DEFB 15,0,0,0,0,0,0,0,31,0,4,4,4,4,4,4,4,4,0,3,0,3,3,0,0,3,3,0,0,3,0,255
    DEFB 63,54,48,6,7,3,40,2,15,3,15,15,39,28,0,0,31,1,4,4,4,4,4,4,4,4,2,3,2,3,3,2
    DEFB 2,4,3,2,2,1,2,255,255,63,57,6,8,3,40,2,15,4,15,11,40,0,15,0,32,2,4,4,4,4,4,4
    DEFB 4,4,2,3,2,3,3,2,2,2,3,2,2,4,2,49,255,56,255,6,10,3,40,28,15,0,0,0,0,0,0,0
    DEFB 34,0,4,4,4,4,4,4,4,4,0,0,0,0,0,0,0,0,0,0,0,2,0,255,255,255,59,6,11,3,40,2
    DEFB 15,8,9,15,5,0,29,0,34,0,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,3,3,3,3,3,3,51
    DEFB 255,58,60,6,13,3,40,3,15,0,0,0,0,0,0,0,34,0,4,4,4,4,4,4,4,4,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,52,255,59,61,6,14,3,40,28,15,0,0,0,0,0,0,0,34,0,4,4,4,4,4,4
    DEFB 4,4,0,0,0,2,2,0,0,2,2,0,0,2,0,255,255,60,62,6,15,3,40,2,15,0,0,0,0,0,0,0
    DEFB 34,0,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,255,255,61,255,6,16,3,40,27
    DEFB 15,0,0,0,0,0,0,54,34,1,4,4,4,4,4,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,55
    DEFB 255,255,56,6,17,3,40,2,15,0,0,0,0,0,0,0,35,0,4,4,4,4,4,4,4,4,0,0,0,3,0,0
    DEFB 0,0,0,0,0,3,0,144,80,32,32,0,0,2,0,48,80,32,32,0,2,3,0,112,80,32,32,3,5,2,0,96
    DEFB 80,32,32,1,7,2,0,112,80,32,32,2,9,2,0,48,80,32,32,1,11,1,0,48,80,32,32,0,12,3,0,176
    DEFB 128,32,32,1,15,1,0,112,80,32,32,1,16,1,0,176,80,32,32,3,17,3,0,48,80,32,32,3,20,3,0,112
    DEFB 80,32,32,3,23,3,0,80,80,32,32,2,26,2,0,112,80,32,32,1,28,2,0,224,112,16,32,3,30,1,0,112
    DEFB 128,32,32,1,31,1,0,112,80,32,32,2,32,4,0,112,80,32,32,1,36,2,0,112,80,32,32,1,38,1,0,112
    DEFB 80,32,32,3,39,4,0,48,80,32,32,2,43,2,0,112,80,32,32,3,45,3,0,112,80,32,32,0,48,3,0,144
    DEFB 80,32,32,0,51,3,0,112,80,32,32,3,54,3,0,128,80,32,32,3,57,2,0,80,80,32,32,0,59,3,0,144
    DEFB 80,32,32,1,62,2,0,48,80,32,32,1,64,1,0,144,80,32,32,0,65,2,0,112,80,32,32,1,67,1,0,112
    DEFB 80,32,32,1,68,2,0,112,80,32,32,4,70,2,0,48,80,32,32,1,72,1,0,96,80,32,32,1,73,1,0,22
    DEFB 0,0,0,0,0,1,0,0,0,0,0,0,0,2,0,2,0,8,8,14,64,3,49,14,0,0,0,0,0,4,0,0
    DEFB 0,0,41,0,0,5,0,0,0,36,36,0,64,6,16,0,0,0,0,0,0,0,16,0,0,34,34,0,1,7,52,0
    DEFB 0,0,0,0,0,8,0,1,0,0,0,0,132,9,54,0,0,0,0,0,0,10,32,0,0,0,0,0,0,11,0,4
    DEFB 0,10,10,16,64,12,49,16,0,0,0,0,0,13,0,0,0,0,0,0,0,14,0,0,0,0,0,0,0,15,0,0
    DEFB 0,0,0,0,0,16,0,25,0,0,0,0,0,0,21,0,0,23,23,0,0,0,21,0,0,0,23,0,6,0,24,25
    DEFB 0,0,0,0,0,0,22,23,0,24,24,0,0,0,22,0,0,0,23,0,6,0,24,25,0,0,0,0,0,0,23,24
    DEFB 0,0,25,0,64,17,31,0,0,0,23,0,6,0,24,1,0,0,0,0,129,18,26,0,0,0,0,0,0,10,32,25
    DEFB 0,0,0,0,0,19,0,0,0,0,0,0,0,20,0,0,0,30,30,0,0,0,15,0,0,0,0,0,0,21,0,3
    DEFB 0,9,9,15,65,22,26,15,1,0,0,0,129,23,26,15,0,0,0,0,0,24,26,0,0,0,0,0,0,25,26,31
    DEFB 0,0,0,0,0,26,0,0,0,0,0,0,0,27,0,0,0,0,42,0,0,28,0,28,0,0,0,0,0,0,18,0
    DEFB 0,26,26,0,0,0,18,26,0,27,0,0,0,0,18,0,0,0,26,0,6,29,24,1,0,0,0,0,133,30,31,0
    DEFB 0,0,0,0,0,10,32,28,0,0,0,0,0,0,20,27,0,0,28,0,64,31,20,0,0,0,26,0,6,32,24,6
    DEFB 0,12,12,0,66,33,49,12,0,0,0,0,0,34,0,0,0,0,0,0,0,35,0,7,0,13,13,0,67,36,49,13
    DEFB 0,0,0,0,0,37,0,0,0,0,0,0,0,38,0,28,0,0,0,0,0,0,19,26,0,0,27,0,0,0,19,0
    DEFB 0,0,0,0,0,32,24,29,0,0,0,0,0,0,16,0,0,0,29,0,0,39,25,5,0,11,11,17,64,40,49,17
    DEFB 0,0,0,0,0,41,0,0,0,0,0,0,0,42,0,0,0,35,35,0,1,43,52,0,0,0,0,0,0,44,0,0
    DEFB 0,0,0,0,7,45,52,28,0,0,0,0,0,46,0,0,0,0,43,0,0,47,0,0,0,0,0,0,0,48,0,28
    DEFB 0,0,0,0,0,49,0,0,0,0,0,0,0,50,0,15,0,0,0,0,0,0,0,0,0,0,0,0,0,0,53,0
    DEFB 0,0,0,0,0,51,0,0,0,0,0,0,0,52,0,81,0,42,46,43,0,56,52,49,42,48,40,44,0,39,48,53
    DEFB 53,0,81,81,81,0,42,46,43,0,39,43,38,42,0,42,45,39,43,49,0,81,81,81,81,81,0,42,46,43,0,53
    DEFB 45,44,47,0,39,48,53,53,0,81,81,81,81,81,81,0,42,46,43,0,38,50,40,42,46,51,0,81,81,81,81,81
    DEFB 81,81,0,42,46,43,0,54,48,49,54,40,56,48,44,0,81,81,81,81,81,81,81,0,42,46,43,0,59,43,44,44
    DEFB 43,53,38,0,81,81,81,81,81,81,0,42,46,43,0,43,48,38,42,0,39,48,53,53,0,81,81,81,81,0,42,46
    DEFB 43,0,43,48,38,42,0,42,45,39,43,49,0,81,81,81,81,81,81,0,42,46,43,0,57,45,38,42,43,49,44,0
    DEFB 81,81,81,81,81,0,42,46,43,0,45,53,55,0,45,49,56,46,48,49,55,0,81,81,81,0,42,46,43,0,50,48
    DEFB 38,45,44,38,0,51,48,49,55,0,81,81,81,81,0,42,46,43,0,42,40,53,42,0,51,48,49,55,0,81,81,81
    DEFB 81,81,0,42,46,43,0,39,43,53,53,0,51,48,49,55,0,81,81,81,81,81,0,47,48,53,53,45,39,38,0,47
    DEFB 49,43,43,44,0,81,81,81,81,81,81,0,42,46,43,0,54,49,43,48,56,46,0,81,81,81,81,81,0,42,46,43
    DEFB 0,54,49,48,50,54,53,43,0,55,40,42,56,46,0,81,81,0,42,46,43,0,46,45,53,53,45,39,0,45,48,59
    DEFB 0,81,81,81,0,42,46,43,0,45,52,42,43,49,0,54,48,40,53,43,51,0,81,81,81,81,0,42,46,43,0,56
    DEFB 49,45,38,38,39,48,51,38,0,81,81,81,81,0,42,46,43,0,47,49,43,43,44,0,53,48,44,43,0,81,81,81
    DEFB 0,42,46,43,0,54,45,48,49,38,0,39,48,53,53,45,39,0,81,81,81,81,0,42,46,43,0,39,45,53,41,0
    DEFB 49,52,44,0,81,81,81,81,81,81,81,81,0,42,46,43,0,50,43,49,43,0,81,81,81,81,81,81,81,0,38,42
    DEFB 48,44,55,40,44,47,0,38,42,45,44,43,38,0,81,81,81,81,0,42,46,43,0,55,43,43,57,0,39,45,45,55
    DEFB 0,81,81,81,81,81,81,0,42,46,43,0,54,48,49,49,45,39,0,81,81,81,81,81,81,0,42,46,43,0,42,46
    DEFB 45,49,44,0,47,48,42,43,0,81,81,81,81,81,0,42,46,43,0,45,53,55,0,49,45,48,55,0,81,81,81,81
    DEFB 0,42,46,43,0,49,52,40,44,43,55,0,56,46,48,57,43,53,0,81,81,81,0,42,46,43,0,47,49,48,60,43
    DEFB 51,48,49,55,0,81,81,81,81,0,42,46,43,0,45,57,43,44,0,47,49,48,60,43,38,0,81,81,81,0,42,46
    DEFB 43,0,39,40,42,56,46,0,38,42,45,44,43,0,81,81,81,81,81,0,42,46,43,0,56,46,48,57,43,53,0,81
    DEFB 81,81,81,81,81,81,81,0,42,46,43,0,53,40,54,49,48,49,51,0,81,81,81,81,81,81,81,81,0,42,46,43
    DEFB 0,38,45,53,48,49,0,81,81,81,81,81,81,81,0,42,46,43,0,46,40,47,46,0,38,43,48,42,0,81,81,81
    DEFB 81,81,81,0,42,46,43,0,48,49,50,45,52,49,51,0,81,81,81,81,81,81,81,0,42,46,43,0,47,48,53,53
    DEFB 43,49,51,0,81,81,81,81,81,81,81,0,42,46,43,0,44,52,49,38,43,49,51,0,81,81,81,81,81,0,42,46
    DEFB 43,0,54,43,55,56,46,48,50,54,43,49,0,81,81,81,81,81,81,0,42,46,43,0,54,52,42,42,43,49,51,0
    DEFB 81,81,81,81,81,81,0,42,46,43,0,59,40,42,56,46,43,44,38,0,81,81,81,81,0,42,46,43,0,55,48,49
    DEFB 59,0,57,48,38,38,48,47,43,0,81,81,81,0,42,46,43,0,47,49,43,48,42,0,46,48,53,53,0,81,81,81
    DEFB 0,42,46,43,0,41,43,48,38,42,40,44,47,0,46,48,53,53,0,81,81,0,42,46,43,0,42,49,45,57,46,51
    DEFB 0,46,48,53,53,0,81,81,81,0,42,46,43,0,47,52,48,49,55,0,49,45,45,50,0,81,81,81,81,81,0,42
    DEFB 46,43,0,56,53,45,40,38,42,43,49,0,81,81,81,81,81,0,42,46,43,0,39,40,44,43,0,56,43,53,53,48
    DEFB 49,0,81,81,81,0,42,46,43,0,56,45,53,55,0,53,48,49,55,43,49,0,81,81,81,81,81,0,42,46,43,0
    DEFB 55,52,44,47,43,45,44,0,81,81,81,81,81,0,42,46,43,0,52,44,55,43,49,56,49,45,41,42,0,81,81,81
    DEFB 81,81,81,81,0,42,46,43,0,56,49,51,57,42,0,81,81,81,81,81,81,81,81,0,42,46,43,0,45,38,38,52
    DEFB 48,49,51,0,81,81,81,81,81,0,42,46,43,0,45,53,55,0,56,40,38,42,43,49,44,0,81,81,81,81,0,42
    DEFB 46,43,0,42,49,43,48,38,52,49,51,0,81,81,81,81,0,42,46,43,0,59,40,44,47,38,0,54,48,49,49,45
    DEFB 39,0,81,81,81,0,42,46,43,0,49,45,45,42,0,56,43,53,53,48,49,0,81,81,81,81,0,42,46,43,0,45
    DEFB 52,54,53,40,43,42,42,43,0,81,81,81,81,81,0,42,46,43,0,54,45,44,43,0,57,40,42,0,81,81,81,81
    DEFB 81,81,81,81,0,42,46,43,0,38,52,50,57,0,81,81,81,81,81,81,81,81,0,42,46,43,0,53,45,39,0,42
    DEFB 45,50,54,38,0,81,81,81,81,0,42,46,43,0,54,53,48,56,59,0,39,48,42,43,49,0,81,81,0,42,46,43
    DEFB 0,41,45,49,47,45,42,42,43,44,0,39,48,51,0,0,0,0,0,0,38,39,40,41,42,0,41,43,43,42,0,0
    DEFB 0,0,0,0,0,44,45,42,46,40,44,47,0,46,48,49,50,38,0,51,45,52,0,0,0,48,53,53,0,43,53,38
    DEFB 43,0,40,38,0,54,53,40,44,55,0,0,0,0,0,42,52,49,44,43,55,0,48,54,45,52,42,0,0,0,0,0
    DEFB 0,0,0,0,0,0,49,45,45,42,43,55,0,0,0,0,0,0,0,0,42,46,43,0,56,49,45,39,44,0,40,38
    DEFB 0,39,46,45,53,43,0,0,0,57,49,43,38,38,0,58,0,42,45,0,47,45,0,45,44,0,0,0,0,0,57,49
    DEFB 43,38,38,0,58,0,42,45,0,42,48,53,59,0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0,49,43,48
    DEFB 55,0,0,0,0,0,57,49,43,38,38,0,58,0,42,45,0,57,49,48,51,0,0,0,0,0,0,38,43,43,0,42
    DEFB 46,43,0,38,50,40,42,46,0,0,0,0,0,54,43,48,42,0,42,46,43,0,38,45,49,56,43,49,43,49,0,0
    DEFB 0,0,42,48,59,43,0,42,46,43,0,38,40,53,60,43,49,0,0,0,0,54,48,56,59,0,42,45,0,42,46,43
    DEFB 0,38,50,40,42,46,0,0,0,53,48,51,0,41,40,60,43,0,42,45,0,49,43,38,42,0,0,0,0,42,48,59
    DEFB 43,0,42,46,43,0,61,52,48,49,42,43,49,0,0,0,0,49,43,48,55,0,39,40,42,56,46,0,38,42,45,44
    DEFB 43,0,0,0,46,40,42,0,43,48,38,42,0,39,43,38,42,0,44,45,45,44,0,0,54,48,56,59,0,42,45,0
    DEFB 42,46,43,0,54,48,49,49,45,39,0,0,0,0,42,45,0,42,46,43,0,54,48,49,54,40,56,48,44,0,0,0
    DEFB 0,46,48,49,57,0,42,45,0,50,40,44,38,42,49,43,53,0,0,0,0,0,46,48,50,0,42,45,0,42,46,43
    DEFB 0,56,45,45,59,0,0,0,0,49,40,44,47,0,42,45,0,42,46,43,0,47,46,45,38,42,0,0,0,48,38,59
    DEFB 0,42,46,43,0,57,49,40,38,45,44,43,49,0,0,0,0,49,40,44,47,0,56,46,48,57,43,53,0,54,43,53
    DEFB 53,0,0,0,0,49,40,44,47,0,42,49,45,57,46,51,0,54,43,53,53,0,0,0,0,49,40,44,47,0,47,48
    DEFB 53,53,43,49,51,0,54,43,53,53,0,0,0,0,42,45,0,42,46,43,0,42,49,43,48,38,52,49,51,0,0,0
    DEFB 0,54,43,48,42,0,42,46,43,0,38,45,49,56,43,49,43,49,0,0,0,0,42,48,59,43,0,42,46,43,0,56
    DEFB 48,44,55,53,43,0,0,0,0,56,48,44,55,53,43,0,42,45,0,54,49,40,47,40,55,0,0,0,0,54,45,45
    DEFB 59,0,42,45,0,39,40,38,43,0,50,48,44,0,0,0,39,48,53,59,0,40,44,42,45,0,42,46,43,0,41,40
    DEFB 49,43,0,0,41,48,56,43,0,42,46,43,0,55,43,48,55,0,59,40,44,47,0,0,0,0,42,48,59,43,0,42
    DEFB 46,43,0,42,46,49,45,44,43,0,0,54,45,42,46,0,61,52,48,49,42,43,49,38,96,0,44,45,39,0,42,46
    DEFB 43,0,0,0,0,0,0,0,0,54,48,49,54,40,56,48,44,0,39,40,53,53,0,45,57,43,44,0,42,45,0,51
    DEFB 45,52,97,0,42,46,43,55,43,48,55,0,59,40,44,47,0,40,38,0,40,44,38,40,55,43,97,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,46,52,49,42,98,0,57,49,48,51,0,42,45,0,42,46,43,0,55,48,47,55,48,0,40,44,0,42,46
    DEFB 43,55,43,43,57,0,39,45,45,55,99,0,38,45,52,42,46,0,39,43,38,42,0,45,41,0,46,43,49,43,97,48
    DEFB 0,38,42,48,49,0,45,41,0,41,48,60,45,52,49,0,54,52,51,38,0,51,45,52,49,0,0,0,0,46,43,48
    DEFB 53,42,46,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,49,43
    DEFB 97,0,48,0,38,40,53,60,43,49,0,43,55,47,43,97,0,44,45,39,0,42,46,43,0,55,43,48,55,0,39,40
    DEFB 53,53,0,41,43,43,53,0,40,42,99,0,48,44,55,0,53,40,43,0,0,0,0,55,45,39,44,97,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,59,43,43,57,0,40,42,0,56,53,43,48,44
    DEFB 97,0,42,46,43,0,47,49,48,60,43,51,48,49,55,0,0,40,38,0,38,45,52,42,46,99,0,57,48,38,42,0
    DEFB 42,46,43,0,39,45,53,41,0,49,52,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,40,49,45,44,0,47,45,43,38,0,42,46,49,45,52,47,46,0,42,46,43
    DEFB 0,55,43,48,55,0,0,0,0,53,40,59,43,0,38,50,45,59,43,97,0,54,49,40,44,47,0,50,43,0,38,40
    DEFB 53,60,43,49,97,0,0,42,46,43,0,38,45,49,56,43,49,43,49,0,40,44,0,42,46,43,0,39,43,38,42,0
    DEFB 42,45,39,43,49,46,48,38,0,40,42,97,0,46,40,42,0,46,40,38,0,41,40,49,43,0,54,48,56,59,96,0
    DEFB 0,0,0,40,42,0,38,57,40,44,38,0,48,44,55,0,56,53,45,52,42,38,0,44,45,54,45,55,51,97,0,0
    DEFB 0,39,43,53,53,0,46,40,42,96,0,53,52,56,59,0,40,38,0,39,40,42,46,0,51,45,52,99,0,0,0,48
    DEFB 44,55,0,38,45,0,48,49,43,0,42,46,43,0,47,45,55,38,97,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,45,53,55,0
    DEFB 48,44,55,0,38,39,43,43,42,97,0,51,45,52,0,48,49,43,0,39,43,53,53,0,0,48,47,48,40,44,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,49,51,97,0,40,42,0,46,48,55,0,45
    DEFB 44,43,0,55,49,40,44,59,0,53,43,41,42,0,40,44,0,40,42,97,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,50,45,49,49,40,47,48,44,0,38,43,44,55,38,0,46,43
    DEFB 49,0,56,49,45,39,38,97,0,42,46,43,0,46,45,45,55,43,55,0,45,44,43,0,39,40,53,53,0,44,45,42
    DEFB 0,55,48,49,43,0,0,56,45,50,43,0,44,43,48,49,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,44,45,42,46,40,44,47,97,0,42,46,43,0,47,45,55,38,0,55,45,0,44,45,42,0,47,40,60,43
    DEFB 0,41,45,49,0,44,45,42,46,40,44,47,97,0,55,45,0,38,45,50,43,42,46,40,44,47,0,0,0,0,0,39
    DEFB 45,49,42,46,0,48,0,38,45,44,47,0,48,44,55,0,56,45,50,43,0,48,47,48,40,44,97,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,0,38,42
    DEFB 45,53,43,0,48,0,56,49,45,39,44,97,0,46,43,0,47,45,42,0,48,0,0,0,0,56,48,47,43,97,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,50,51,0,54,45,45,59,96,0,42,46,43,44
    DEFB 0,42,48,59,43,0,39,46,48,42,0,40,42,0,0,0,0,42,48,52,47,46,42,0,50,43,97,0,38,39,40,44
    DEFB 47,99,0,48,44,55,0,53,40,47,46,42,0,0,0,39,40,53,53,0,53,43,48,60,43,0,42,46,43,0,54,53
    DEFB 48,55,43,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,53,40,47,46,42,0,47,45,43,38,0,39,46,43,49,43,0,48,0,38,39
    DEFB 45,49,55,0,0,0,0,0,0,56,48,44,44,45,42,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,40,0,39,48,38,0,39,40,38,43,0,45,44,56,43,97,0,48,0,38,45,49,56,43,49,43,49,0,0
    DEFB 0,42,45,45,59,0,50,51,0,54,45,45,59,0,52,57,0,42,45,0,42,46,43,0,38,45,53,48,49,97,0,54
    DEFB 49,40,44,47,0,40,42,99,0,48,44,55,0,40,0,39,40,53,53,0,57,52,42,0,53,40,47,46,42,40,44,0
    DEFB 51,45,52,49,0,38,39,45,49,55,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,49,43,0
    DEFB 42,46,43,0,59,40,44,47,0,38,39,45,49,43,0,44,43,60,43,49,0,42,45,0,0,55,40,43,97,0,46,43
    DEFB 0,46,48,38,0,59,43,57,42,0,46,40,38,0,39,45,49,55,97,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,49,42,46,99,0,42,46,43,0,56,48
    DEFB 38,42,53,43,0,39,48,53,53,97,0,43,48,38,42,99,0,42,46,43,0,47,49,43,43,44,0,53,48,44,43,0
    DEFB 48,44,55,0,42,46,43,0,42,46,45,49,44,0,0,47,48,42,43,97,0,39,43,38,42,99,0,42,46,43,0,46
    DEFB 45,53,53,45,39,0,45,48,59,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,38,42,45,44,43,38,0,46,52,50,97,0,38,45,50,43,39
    DEFB 46,43,49,43,0,0,0,0,0,44,43,48,49,99,0,42,46,43,0,54,48,49,49,45,39,0,47,40,60,43,38,0
    DEFB 52,57,0,39,46,48,42,40,42,0,46,45,53,55,38,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,42,46,43,0,55,48,47,55,48,0,53,48,52,47,46,38,0,48,44,55,0,38,42,40,49,38,0,46,40
    DEFB 38,56,48,52,53,55,49,45,44,97,0,51,45,52,0,48,49,43,0,39,46,45,53,43,0,48,47,48,40,44,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,54
    DEFB 48,49,49,45,39,0,40,38,0,45,57,43,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,52,42,0,40,44,0,42,46,43,0,38,42
    DEFB 45,44,43,100,0,39,48,59,43,0,42,46,43,0,0,0,0,42,46,49,43,43,0,48,44,55,0,40,0,45,57,43
    DEFB 44,97,0,42,46,43,0,39,40,42,56,46,0,0,0,38,42,45,44,43,0,59,44,45,39,38,0,42,46,43,0,45
    DEFB 49,55,43,49,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,39,43,38,42,99,0,42,46,43,0,42,46,45,49,44,0,47,48,42,43,97
    DEFB 0,43,48,38,42,99,0,0,0,54,49,40,47,40,55,101,38,0,38,46,49,40,44,43,97,0,42,46,43,0,55,43
    DEFB 48,55,0,53,40,43,0,54,43,51,45,44,55,0,42,46,43,0,39,45,53,41,0,49,52,44,97,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,54,49,40,47,40,55,0,42,48,59,43,38,0,42,46,43,0,56,48,44,55,53,43,99,0,48,44,55,0
    DEFB 0,40,42,0,53,40,47,46,42,38,97,0,39,43,48,49,0,50,51,0,50,48,44,42,53,43,97,0,0,0,0,41
    DEFB 40,49,43,0,39,40,53,53,0,59,44,45,39,0,51,45,52,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,54,49,40,47,40
    DEFB 55,0,59,43,43,57,38,0,51,45,52,97,0,51,45,52,49,0,39,45,52,44,55,38,0,56,53,45,38,43,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,0,41,40,49,43,0,56,48,44,0,46
    DEFB 52,49,42,0,51,45,52,0,40,44,0,50,51,0,0,0,0,50,48,44,42,53,43,97,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,40,0,48,50,0,54,49,40,47,40,55,97,0,48,0,61,52,48,49,42,43
    DEFB 49,0,53,40,43,38,0,40,44,42,46,43,0,41,40,49,43,0,54,43,53,45,39,97,0,54,49,40,44,47,0,50
    DEFB 43,0,42,46,43,0,0,56,48,44,55,53,43,0,41,49,45,50,0,42,46,43,0,53,40,54,49,48,49,51,0,48
    DEFB 44,55,0,0,0,51,45,52,0,38,46,48,53,53,0,39,48,53,59,0,42,46,49,45,52,47,46,97,0,0,0,0
    DEFB 0,0,0,42,46,43,0,47,49,45,52,44,55,0,40,38,0,38,42,40,53,53,97,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,41,40,60,43,0
    DEFB 39,46,45,0,39,45,52,53,55,0,44,45,42,0,53,40,43,0,55,45,39,44,97,0,0,38,40,53,60,43,49,99
    DEFB 0,48,44,55,0,45,44,53,51,0,38,40,53,60,43,49,99,0,39,40,53,53,0,57,43,49,38,52,48,55,43,0
    DEFB 42,46,43,50,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,49,43,43,0,38,42,45,44,43,38,0
    DEFB 38,53,43,43,57,97,0,38,42,49,40,59,43,0,42,46,43,43,48,38,42,99,0,39,46,43,49,43,0,42,46,43
    DEFB 0,38,52,44,0,47,43,42,38,0,52,57,97,0,0,42,46,43,44,0,42,46,43,0,39,43,38,42,99,0,39,46
    DEFB 43,49,43,0,40,42,0,53,40,43,38,0,0,55,45,39,44,97,0,42,46,43,44,0,42,46,43,0,44,45,45,44
    DEFB 97,0,0,0,0,0,0,0,0,0,0,42,46,43,0,43,56,46,45,0,55,40,43,38,97,0,54,43,47,40,44,0
    DEFB 48,47,48,40,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,53,52,47,46,0,45,41,0,42,46,43,0,53,45,44,47,0,48,49,50,96,0,0,0,0,0,0,0,0
    DEFB 0,53,40,47,46,42,44,40,44,47,0,56,53,43,48,49,38,0,42,46,43,0,49,45,45,50,0,48,44,55,0,44
    DEFB 45,42,46,40,44,47,0,56,48,44,0,46,48,49,50,0,51,45,52,97,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,48,53,53,0,42
    DEFB 46,49,43,43,0,46,48,44,47,0,40,44,0,42,46,43,0,48,40,49,0,0,0,0,0,42,45,47,43,42,46,43
    DEFB 49,97,0,41,48,49,0,54,43,53,45,39,99,0,48,0,53,45,56,59,0,0,0,41,48,53,53,38,0,45,57,43
    DEFB 44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40,42,0,49,40,44,47,38,99,0,48,44,55
    DEFB 0,44,45,42,46,40,44,47,0,48,44,38,39,43,49,38,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,44,45,39,0,42,46,48,42,0,40,38,0,48,0,46,48,50,96,0,43,48
    DEFB 42,0,39,40,42,46,0,0,0,50,43,97,0,51,45,52,0,39,40,53,53,0,46,48,60,43,0,48,0,38,42,45
    DEFB 52,42,43,49,0,0,0,46,43,48,49,42,0,41,45,49,0,40,42,97,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,54,48,56,59,0,41,45,49,0,38,43,56,45,44,55,38,98,0,42,46,43,49,43,0,48,49,43,0,0
    DEFB 0,44,45,44,43,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,44,45,42,46,40
    DEFB 44,47,0,42,45,0,56,45,45,59,96,0,42,46,43,49,43,0,40,38,0,48,0,0,0,46,48,50,0,40,44,0
    DEFB 42,46,43,0,56,45,53,55,0,53,48,49,55,43,49,99,0,54,52,42,0,40,0,39,40,53,53,0,44,45,42,0
    DEFB 47,45,0,55,45,39,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,53,40,38,42,43,44,96,0,44,45,54,45,55
    DEFB 51,0,55,40,43,38,0,39,46,40,53,43,0,42,46,40,38,57,53,48,51,38,97,0,46,48,60,43,0,48,44,45
    DEFB 42,46,43,49,0,53,40,41,43,99,0,39,40,42,46,50,51,0,42,46,48,44,59,38,97,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,38,42,48,51,0,41,45,49,0,45,44,43,0,50,45,49,43,0,60,43,49
    DEFB 38,43,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,48,0,50,40,44,38,42,49,43,53,0,39,40,42,46,0,44,45,0,46,48,49,57,97,0,40,0,0,0
    DEFB 0,55,49,45,57,57,43,55,0,40,42,0,54,43,46,40,44,55,0,42,46,43,0,42,46,45,49,44,0,0,0,47
    DEFB 48,42,43,97,0,48,0,38,39,45,49,55,0,39,45,52,53,55,0,56,52,42,0,42,46,45,38,43,0,42,46,45
    DEFB 49,44,38,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,56,46,48,40,44
    DEFB 38,0,49,52,44,0,40,44,0,42,46,43,0,39,48,53,53,97,0,54,43,53,45,39,99,42,46,43,0,45,52,54
    DEFB 53,40,43,42,42,43,0,38,42,48,44,55,38,0,45,57,43,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,50,51,0,49,40,44,47,97,0,42,46,43,44
    DEFB 0,39,43,48,49,0,50,51,0,60,43,40,53,100,0,0,0,42,46,43,0,46,45,45,55,43,55,0,45,44,43,0
    DEFB 39,40,53,53,0,41,40,44,55,0,51,45,52,0,0,46,48,53,41,0,48,38,0,45,41,42,43,44,97,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,44,45,39,0,40,0,56,48,44,0,49,43,38,42,97,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,40,0,55,40,43,55,0,39,48,40,42,40,44,47,97,0,50,51,0,49,40,44,47,0,40,38,0,40,44
    DEFB 0,42,46,43,0,45,52,54,53,40,43,42,42,43,99,0,54,43,46,40,44,55,0,42,46,43,0,0,0,0,0,54
    DEFB 48,49,38,97,0,48,0,53,43,60,43,49,0,40,44,0,42,46,43,0,47,52,48,49,55,0,0,0,0,49,45,45
    DEFB 50,0,53,40,41,42,38,0,42,46,43,50,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,39
    DEFB 48,42,43,49,0,42,48,38,42,43,38,0,45,41,0,57,49,48,51,43,49,38,97,0,0,51,45,52,0,48,49,43
    DEFB 0,39,43,53,53,0,48,47,48,40,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,49,51,99,0,48,44,55,0,60,43,49,51
    DEFB 0,55,43,43,57,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,38,42,49,45,44,47,0,38,42,52,41,41,97,0,39,46,40,56,46,0,39
    DEFB 48,51,0,39,48,38,0,0,0,52,57,98,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,40,0,46,43,48,49,55,0,42,46,43,50,0,49,40,44,47,96,0,47,45,0,42,45,0,42,46,43,0
    DEFB 0,42,49,43,48,38,52,49,51,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,49,43,43
    DEFB 0,54,43,53,53,38,0,41,49,43,43,0,42,46,43,0,42,49,43,48,38,52,49,43,97,41,40,49,38,42,0,42
    DEFB 46,43,0,56,46,48,57,43,53,99,0,42,46,43,44,0,42,46,43,0,0,0,0,42,49,45,57,46,51,0,46,48
    DEFB 53,53,99,0,42,46,43,44,0,42,46,43,0,47,48,53,53,43,49,51,97,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,40,49,0,48,43,55,97,0,46,43,0,55
    DEFB 52,56,59,43,55,0,42,45,45,0,53,48,42,43,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,46,45,48,49,55,0,53,40,43,38,0,45,57,43,44,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,48,0,56,46,48,49,50,0,46,45,53,55,38,0,42,46,43,0,46,45,48,49,55,0,38,46,52,42,97
    DEFB 0,45,44,0,40,42,100,0,42,46,49,43,43,0,54,43,53,53,38,97,0,48,38,59,0,40,44,0,42,46,43,55
    DEFB 52,44,47,43,45,44,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,46,43,0,56,46
    DEFB 48,49,47,43,38,0,53,40,59,43,0,42,46,43,0,54,45,48,49,97,0,53,43,42,0,42,46,43,0,39,48,53
    DEFB 53,0,38,42,45,57,0,46,40,50,97,0,38,42,49,40,59,43,0,0,0,0,0,39,46,40,53,43,0,46,43,0
    DEFB 49,43,43,53,38,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,38,45,50,43,42,46,40,44,47,0,54,49,43
    DEFB 48,42,46,43,38,0,52,44,55,43,49,0,42,46,43,0,0,39,48,42,43,49,97,0,40,42,0,40,38,0,40,44
    DEFB 0,44,45,0,46,52,49,49,51,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,56,49,45,39,44,0,40,38,0,40,44,0,41,45,52,49,0
    DEFB 61,52,48,49,42,43,49,38,97,41,40,44,55,0,42,46,43,50,0,48,53,53,97,0,42,46,43,0,53,40,44,43
    DEFB 0,54,43,53,45,39,0,42,43,53,53,38,0,51,45,52,0,39,46,48,42,0,42,45,0,55,45,0,44,43,102,42
    DEFB 99,0,48,44,55,42,46,43,0,48,49,49,45,39,38,0,39,46,40,56,46,0,39,48,51,0,42,45,0,47,45,97
    DEFB 0,0,0,38,45,97,0,51,45,52,0,46,48,60,43,0,54,49,45,52,47,46,42,0,50,43,0,50,51,0,0,0
    DEFB 0,56,49,45,39,44,97,0,59,44,43,43,53,99,0,45,49,0,40,0,38,46,48,53,53,0,39,43,48,49,0,51
    DEFB 45,52,0,42,45,45,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,42,46,43,0,54
    DEFB 48,49,49,45,39,0,59,40,44,47,0,40,38,0,55,52,38,42,97,0,46,40,38,0,0,56,46,48,40,49,0,40
    DEFB 38,0,43,50,57,42,51,97,0,38,43,42,0,42,46,43,0,56,49,45,39,44,0,52,57,45,44,0,40,42,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,41,40,60,43,0,53,48,40,55,0,42,45,0
    DEFB 49,43,38,42,97,0,42,46,43,0,47,49,45,52,44,55,0,40,38,0,38,42,40,53,53,99,0,48,44,55,0,42
    DEFB 46,43,0,45,57,43,44,0,47,49,48,60,43,38,0,47,40,60,43,0,52,57,0,48,0,56,49,45,39,44,97,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,41,45,52,49,0,61,52,48,49,42,43,49,38,0,50,48,55,43,0,39,46
    DEFB 45,53,43,97,0,42,48,59,43,40,42,0,42,45,0,42,46,43,0,46,40,47,46,0,38,43,48,42,97,0,46,43
    DEFB 0,39,40,53,53,0,0,54,43,0,39,48,40,42,40,44,47,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,51,45,52,49,0,38,39,45,49,55,0,47,45,43,38,0,42,46,49,45,52,47,46,0,40,42,0,0,0
    DEFB 0,53,40,59,43,0,38,50,45,59,43,97,0,45,44,53,51,0,38,40,53,60,43,49,0,54,40,42,43,38,0,42
    DEFB 46,43,0,55,43,48,55,97,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,81,81,81,81,81
    DEFB 81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,81,0,3,3,3,4
    DEFB 0,5,5,5,0,0,0,0,0,82,83,84,85,0,0,0,0,0,0,0,28,28,33,28,29,28,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,86,87,88,89,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
    DEFB 0,0,0,0,0,8,9,3,90,0,16,0,0,0,0,9,12,7,188,2,64,0,0,0,0,12,13,7,244,1,0,0
    DEFB 125,0,0,8,11,255,189,0,0,0,0,0,5,8,11,255,141,0,0,0,0,0,6,16,11,1,94,0,0,0,0,0
    DEFB 0,44,139,7,152,8,6,0,64,14,0,8,11,255,121,1,0,0,0,0,9,8,11,255,252,0,0,0,0,0,10,8
    DEFB 11,255,224,0,0,0,0,0,11,16,11,1,189,0,0,0,0,0,0,32,11,255,44,1,32,0,16,0,0,5,8,1
    DEFB 240,0,248,255,15,0,0,5,7,1,164,1,10,0,0,0,0,11,142,1,144,1,40,0,0,5,0,24,12,1,62,0
    DEFB 0,0,2,0,0,12,137,1,76,4,216,255,0,26,0,90,14,7,54,2,0,0,0,0,0,90,14,7,168,1,0,0
    DEFB 0,0,0,90,14,7,27,1,0,0,0,0,0,40,13,3,220,5,0,0,5,0,0,40,13,3,106,4,0,0,4,0
    DEFB 0,40,13,3,243,2,0,0,3,0,0,22,12,3,176,4,30,0,75,0,0,36,141,3,64,6,246,255,200,18,0,7
    DEFB 10,255,121,1,0,0,0,0,27,7,10,255,61,1,0,0,0,0,28,7,11,255,252,0,0,0,0,0,29,7,11,255
    DEFB 189,0,0,0,0,0,30,48,12,3,126,0,0,0,0,0,0,80,143,7,40,10,14,0,75,31,0,44,9,7,220,5
    DEFB 8,0,0,0,0,15,140,1,188,2,232,255,0,9,0,20,11,3,60,0,3,0,3,0,0,26,11,3,200,0,0,0
    DEFB 30,0,0,30,12,3,220,5,216,255,10,0,0,14,14,1,110,0,251,255,2,0,0,16,141,255,150,0,40,0,0,4
    DEFB 39,28,141,1,8,7,20,0,0,28,0,10,10,255,248,1,0,0,0,0,41,10,10,255,121,1,0,0,0,0,42,36
    DEFB 11,3,252,0,0,0,0,0,0,11,10,1,170,0,247,255,0,0,0,17,11,255,40,10,136,255,22,0,0,26,143,1
    DEFB 240,10,40,0,0,30,0,18,14,3,132,3,90,0,50,0,0,50,143,255,244,1,40,0,35,16,48,90,143,7,140,10
    DEFB 8,0,0,31,0,10,11,255,27,1,0,0,0,0,50,10,11,255,212,0,0,0,0,0,51,36,12,3,141,0,0,0
    DEFB 0,0,0,26,9,255,244,1,246,255,40,0,0,15,142,1,44,1,20,0,0,3,0,44,140,255,170,0,4,0,22,9
    DEFB 0,0,41,2,19,0,18,18,20,0,2,2,20,0,14,14,19,0,31,31,21,0,38,38,22,0,42,25,23,0,25,25
    DEFB 24,0,37,37,25,0,22,22,26,7,13,13,27,6,12,12,28,5,11,11,29,0,43,28,30,0,26,28,31,0,27,28
    DEFB 32,0,28,28,33,0,39,39,34,0,19,19,35,0,3,3,35,0,15,15,36,4,10,10,37,0,40,40,38,0,33,33
    DEFB 39,0,44,44,39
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

/* Bank n at 0xC000, the 48K ROM below. Put 0 back before touching the stage. */
#define page(n) z80_outp(0x7ffd, 0x10 | (n))
#define CLEAN(cx, cy) (clean + ((uint16_t)(cy) << 8) + (cx))

/* What a cell is underfoot. */
#define FLOOR 0     /* marks here vanish under a walker */
#define KEEP  1     /* a way through that keeps its picture; creatures stay out */
#define SOLID 2
#define PRIZE 3     /* open to all, and keeps its picture */
#define QUEUE_MAX 120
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

/* Every cell of a box: put back as the room has it, or trodden on. Then queue it.
 *
 * Rows of a cell are 32 apart and cells start on a page, so an address's low
 * byte is the same in the stage and the clean room and never carries. */
uint8_t box_x0, box_x1, box_y0, box_y1;
uint8_t z_trodden, z_ink;
static void z_box(void) __naked {
__asm
    ld   a,(_box_y0)
    ld   b,a                    ; b = cy, c = cx throughout
z_box_row:
    ld   a,(_box_x0)
    ld   c,a
z_box_cell:
    ld   l,b
    ld   h,0
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    add  hl,hl
    ld   a,l
    or   c
    ld   l,a                    ; hl = which cell
    ld   a,(_z_trodden)
    or   a
    jr   nz,z_box_tread
    ld   a,h                    ; its own colour: 0x7400 to 0xdc00
    add  a,0x74
    ld   h,a
    ld   e,(hl)
    add  a,0x68
    ld   h,a
    ld   (hl),e
    jr   z_box_queue
z_box_tread:
    ld   de,0x7680              ; state
    add  hl,de
    ld   a,(hl)
    ex   af,af                  ; kept for later: 0 is floor
    ld   de,0x6580              ; on to stage_attr
    add  hl,de
    ld   a,(_z_ink)
    ld   (hl),a
z_box_queue:
    ld   de,0x0280              ; on to queued
    add  hl,de
    ld   a,(hl)
    or   a
    jr   nz,z_box_queued
    ld   a,(_queue_len)
    cp   120
    jr   nc,z_box_queued
    ld   (hl),1
    ld   l,a
    ld   h,0x7f                 ; queue_y
    ld   (hl),b
    dec  h
    set  7,l                    ; queue_x
    ld   (hl),c
    inc  a
    ld   (_queue_len),a
z_box_queued:
    ld   a,b
    add  a,0xc0
    ld   d,a
    ld   e,c                    ; de = the stage
    ld   a,(_z_trodden)
    or   a
    jr   nz,z_box_floor
    ld   a,b
    add  a,0x60
    ld   h,a
    ld   l,c                    ; hl = the clean room
    REPT 8
    ld   a,(hl)
    ld   (de),a
    ld   a,l
    add  a,32
    ld   l,a
    ld   e,a
    ENDR
    jr   z_box_next
z_box_floor:
    ex   af,af
    or   a
    jr   nz,z_box_next
    ld   l,e
    ld   h,d
    ld   de,32
    REPT 8
    ld   (hl),a
    add  hl,de
    ENDR
z_box_next:
    ld   a,(_box_x1)
    cp   c
    jr   z,z_box_row_done
    inc  c
    jp   z_box_cell
z_box_row_done:
    ld   a,(_box_y1)
    cp   b
    ret  z
    inc  b
    jp   z_box_row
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

/* cut,ink pairs onto the stage; every source byte lands across two */
static void z_draw(void) __naked {
__asm
    ld   a,(_z_shift)
    add  a,0xd4                 ; shr_tab page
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

/* Put a cell of the stage back to how the room has it. */
static void stage_cell(uint8_t cx, uint8_t cy) {
    uint16_t c = CELL(cx, cy);
    z_src = CLEAN(cx, cy);
    z_dst = STAGE(cx, cy);
    z_copy();
    stage_attr[c] = clean_attr[c];
    queue_cell(cx, cy);
}

/* Redraw a cell of the room itself. */
static void clean_char(uint8_t cx, uint8_t cy, uint16_t ch) {
    z_src = CHAR_BITS + (ch << 3);
    z_dst = CLEAN(cx, cy);
    z_char();
    clean_attr[CELL(cx, cy)] = CHAR_ATTR[ch];
}

/* The rectangle of cells a sprite touches, clipped to the stage. */
static void set_box(int16_t x, uint8_t y, uint8_t wide, uint8_t high) {
    int16_t right = x + (wide << 3) - 1;
    box_x0 = x < 0 ? 0 : (uint8_t)(x >> 3);
    box_x1 = right > 255 ? 31 : (uint8_t)(right >> 3);
    box_y0 = y >> 3;
    box_y1 = (uint8_t)(y + high - 1) >> 3;
    if (box_y1 >= PLAY_ROWS) box_y1 = PLAY_ROWS - 1;
}

static void restore(int16_t x, uint8_t y, uint8_t wide, uint8_t high) {
    set_box(x, y, wide, high);
    z_trodden = 0;
    z_box();
}

/* Underfoot the floor goes black; stone keeps its shape and takes the ink. */
static void tread(int16_t x, uint8_t y, uint8_t wide, uint8_t high, uint8_t attr) {
    set_box(x, y, wide, high);
    z_trodden = 1; z_ink = attr;
    z_box();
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

#define LEFT  1
#define RIGHT 2
#define UP    4
#define DOWN  8
#define FIRE  16

uint8_t hero_x, hero_y, hero_left, hero_step, swing, hurt, hearts, most, lives;
uint8_t keys, fire_held;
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
static uint8_t struck, told_iron;
uint8_t told_king;
uint16_t score, seed, loops, late;

/* What a flame has done to him, and for how many more steps. */
#define SWIFT  1
#define WARD   2
#define BLIND  3    /* everyone but him */
#define TURNED 4
#define ROOTED 5
uint8_t boon, boon_left, flash;

/* The stalker. It keeps no map: it comes, hunts, follows him through doors, and
 * loses interest. Walls do not stop it and nor does the sword. */
#define AWAY    0
#define FOLLOWS 1   /* he has left the room it was in */
#define HERE    2
uint8_t stalk, stalk_x, stalk_y, stalk_left, stalk_rise, stalk_step;
uint16_t stalk_wait, stalk_hunt;
uint8_t tune_here, tune_left;    /* the tune of where he is, and the one the stalker cut into */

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
    return k;
}

/* Is a 16x16 box at x,y standing in stone? `creature` keeps out of doorways too. */
static uint8_t blocked(uint8_t x, uint8_t y, uint8_t creature) {
    uint8_t cx, cy, s, x0 = x >> 3, x1 = (uint8_t)(x + 15) >> 3, y1 = (uint8_t)(y + 15) >> 3;
    const uint8_t *row;
    for (cy = y >> 3; cy <= y1; cy++) {
        row = state + ((uint16_t)cy << 5);
        for (cx = x0; cx <= x1; cx++) {
            s = row[cx];
            if (s == SOLID || (creature && s == KEEP)) return 1;
        }
    }
    return 0;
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

/* Fetch something from the bank everything shares. */
static void far_copy(uint8_t *to, const uint8_t *from, uint16_t n) {
    page(SHARED_BANK);
    memcpy(to, from, n);
    page(0);
}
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

/* Below the hearts: what he carries, the favour he has with the gods, and his powers. */
static void show_bag(void) {
    uint8_t i, k, c;
    for (i = 0; i < 6; i++) {
        k = flag[F_SILVER + i] && !flag[F_GAVE_SILVER + i] ? 1 : 0;
        c = 8 + (i << 1);
        panel_char(1 + (i << 1), 22, k ? PRIZE_CHARS[c - 6] : 0);
        panel_char(2 + (i << 1), 22, k ? PRIZE_CHARS[c - 5] : 0);
    }
    for (i = 0; i < 5; i++) panel_char(19 + i, 22, i < flag[F_FAVOUR] ? CH_FAVOUR : 0);
    for (i = 0; i < 4; i++) panel_char(26 + i, 22, flag[F_BLADE + i] ? BADGES[i] : 0);
    spot = 254;                                  /* something has happened: is there something else to do? */
}

/* Someone speaks, over the wall at the top of the room, and the world waits for 0. */
static void talk(uint8_t n) {
    uint8_t cx, cy, k = 0;
    far_copy(speech, FAR_SPEECH + (uint16_t)(n - 1) * (SPEECH_WIDE * SPEECH_HIGH), SPEECH_WIDE * SPEECH_HIGH);
    for (cx = 0; cx < 32; cx++) { panel_char(cx, 0, CH_RULE); panel_char(cx, 5, CH_RULE); }
    for (cy = 1; cy < 5; cy++) {
        panel_char(0, cy, 0); panel_char(31, cy, 0);
        for (cx = 1; cx < 31; cx++) { panel_char(cx, cy, speech[k]); k++; }
        if (sfx_left == 0) sfx_request = SFX_TALK;   /* a mutter to each line */
        intrinsic_halt();
    }
    say(SAY_ON);
    while (read_keys() & FIRE) intrinsic_halt();
    while (!(read_keys() & FIRE)) intrinsic_halt();
    spot = 254;                                  /* near_spots() puts the line back */
    for (cy = 0; cy < 6; cy++) { for (cx = 0; cx < 32; cx++) queue_cell(cx, cy); intrinsic_halt(); flush(); }
    fire_held = 1; grace = 25;
    talked = 1;                                  /* the clock ran on: play() starts it afresh */
}

/* --- rooms -------------------------------------------------------------- */
#define FAR_TABLE(n) (*(const uint8_t * const *)(0xc000 + (n) * 2))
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
    page(0);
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
static uint8_t prize_here(void) { return ROOM_PRIZE && !flag[ROOM_PRIZE_FLAG] && (ROOM_PRIZE_WHEN == 0 || flag[ROOM_PRIZE_WHEN]); }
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
    flag[ROOM_PRIZE_FLAG] = 1;
    for (i = 0; i < 2; i++) {
        to = CLEAN(cx + i, cy);
        for (y = 0; y < 8; y++) { to[(uint16_t)y << 5] = under[n]; n++; }
        clean_attr[CELL(cx + i, cy)] = under[n]; n++;
        state[CELL(cx + i, cy)] = room_id == ROOM_KINGS_ID ? KEEP : FLOOR;
        stage_cell(cx + i, cy);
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
        flush();
        for (n = 0; n < 30; n++) intrinsic_halt();
    }
    score += 5000; show_score();
    say(SAY_WHOLE);
    song_request = TUNE_TITLE;
    for (n = 0; n < 150; n++) intrinsic_halt();
    while (read_keys() & FIRE) intrinsic_halt();
    while (!(read_keys() & FIRE)) intrinsic_halt();
}

/* --- shrine-flames ------------------------------------------------------
 * A lit brazier does something to whoever touches it, for good or ill, and is
 * then cold. As he goes from room to room others catch and gutter.
 */
static const uint8_t FLAME_ROLL[8] = { SWIFT, SWIFT, WARD, WARD, BLIND, TURNED, TURNED, ROOTED };
static const uint8_t BOON_STEPS[6] = { 0, 200, 200, 175, 125, 45 };
static const uint8_t BOON_INK[6] = { 7, 5, 6, 7, 3, 4 };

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
}

/* --- creatures ----------------------------------------------------------
 * Traffic, not hunters. A boar ambles, a hound or wolf runs and rests, a guard
 * walks a long beat, bones shamble after noise, and crow and bat cross
 * everything on the slant. Which one he meets is drawn afresh each time.
 */
static const uint8_t ROSTER[16] = {
    BOAR, WOLF, CROW, BOAR,     /* the grounds */
    CROW, BOAR, WOLF, GUARD,    /* the walls */
    HOUND, GUARD, BAT, MAGE,    /* the castle */
    BAT, BONES, HOUND, BONES,   /* below it */
};
static const uint8_t FOE_ATTR[8] = { 2 | BRIGHT, 2 | BRIGHT, 7, 2 | BRIGHT, 5 | BRIGHT, 0, 5 | BRIGHT, 2 | BRIGHT };
static const uint8_t FOE_HIGH[8] = { 16, 16, 16, 24, 24, 24, 10, 9 };
static const uint8_t FOE_DROP[8] = { 8, 8, 8, 0, 0, 0, 11, 11 };    /* top of the drawing, below y - 8 */
static const uint16_t FOE_ART[16] = {
    BOAR_A, BOAR_B, HOUND_A, HOUND_B, HOUND_A, HOUND_B, GUARD_A, GUARD_B, BONES_A, BONES_B, MAGE_A, MAGE_B, CROW_A, CROW_B, BAT_A, BAT_B,
};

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
static const uint8_t SPELL_INK[5] = { 2 | BRIGHT, 5 | BRIGHT, 3 | BRIGHT, 4 | BRIGHT, 7 | BRIGHT };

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
uint8_t king_does, king_left, king_hp, king_safe;
static uint8_t king_waits(void) { return room_id == ROOM_HIGHSEAT_ID && pieces == 15 && !flag[F_KING]; }
static void show_king(void) {
    uint8_t i;
    for (i = 0; i < COLUMNS; i++) title[i] = i >= 6 && i < 6 + king_hp ? CH_SKULL : 0;
    show_title(23);
}

/* Somewhere on open floor, well away from where he has just come in. */
static void place_foe(void) {
    uint8_t n, x, y, feet = hero_y + 8;
    foe_step = 0; foe_stun = 0; foe_gone = 0; foe_left = 1; foe_cast = 40; bolt = 0;
    if (king_waits()) {
        foe_kind = KING; foe_x = 112; foe_y = 64;
        king_does = PACES; king_left = 60; king_safe = 0;
        show_king();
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

static void walk_foe(void) {
    uint8_t luck;
    if (foe_gone) {
        if (foe_gone != 255) { foe_gone--; if (foe_gone == 0) place_foe(); }
        return;
    }
    if (foe_kind == KING) { if (boon != BLIND) walk_king(); return; }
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
    else if (foe_step & 1) return;               /* half the hero's pace */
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
    uint8_t feet = hero_y + 8;
    if (stalk != HERE) {
        if (bolt || (stalk_wait == 1 && !foe_gone && (foe_kind == MAGE || foe_kind == KING))) return;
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
    if (boon == BLIND || stalk_step % 3 == 0) return;        /* two steps to his three */
    if (stalk_x < hero_x) { stalk_x += 2; stalk_left = 0; }
    else if (stalk_x > hero_x) { stalk_x -= 2; stalk_left = 1; }
    if (stalk_y < feet) stalk_y += 2;
    else if (stalk_y > feet) stalk_y -= 2;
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

    /* Dark first, then the picture, then the light: a flick, not a wipe. */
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
    at = king_waits() ? TUNE_KING : ROOM_REGION < 2 ? TUNE_GROUNDS : TUNE_CASTLE;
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
        if (lives) { hero_x = entry_x; hero_y = entry_y; swing = 0; hurt = 0; grace = 50; }
        stalker_goes();                          /* or it would be stood where he comes back */
    }
    show_hearts();
}

/* Something has struck what is in the room: his blade, or a bolt. */
static void strike(uint8_t dir, uint8_t magic) {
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
}

static void fly_bolt(void) {
    uint8_t cx, cy, mx = bolt_x, my = bolt_y + 2, w = foe_kind == KING;      /* my: against a pair of feet */
    if (!bolt) return;
    if (bolt == HIS) {
        if (!foe_gone && foe_stun == 0 && apart(mx, w ? foe_x + 8 : foe_x) < (w ? 20 : 14) && apart(my, foe_y) < 14) { bolt = 0; strike(bolt_dir, 1); return; }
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
            if (bolt_spell == HOLLOW) { hero_x = entry_x; hero_y = entry_y; grace = 25; return; }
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
    if (foe_kind == KING) { x += 8; w = 34; }
    if (swing == 11) struck = 0;
    if (swing > 6 && !struck && !foe_gone && foe_stun == 0 && apart(foe_y, feet) < 16) {
        reach = hero_left ? hero_x - x : x - hero_x;
        if ((hero_left ? hero_x >= x : x >= hero_x) && reach < w) { struck = 1; strike(hero_left ? LEFT : RIGHT, 0); }
    }
    if (hurt) { hurt--; return; }
    if (grace) { grace--; return; }
    if (boon == WARD || boon == BLIND) return;
    if (stalk == HERE && stalk_rise == 0 && apart(stalk_x, hero_x) < 12 && apart(stalk_y, feet) < 12) {
        stalker_goes();                          /* it takes what it came for */
        harm();
    } else if (!foe_gone && foe_stun == 0 && apart(x, hero_x) < (w == 34 ? 20 : 12) && apart(foe_y, feet) < 12 && (foe_kind != KING || king_does != REELS)) harm();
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
        case ACT_SHIELD: if (foe_kind != KING) foe_gone = 255; bolt = 0; boon = WARD; boon_left = 250; flash = 8; z80_outp(0xfe, 7); break;
        case ACT_UNSET: flag[rule[3]] = 0; flag[rule[3] + 1] = 0; break;
        case ACT_DRUNK: boon = TURNED; boon_left = 125; break;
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
/* Returns 1 if 0 has been spent on something other than a swing. */
static uint8_t near_spots(uint8_t k) {
    uint8_t i, s, how, pad, now = 255, feet = hero_y + 8;
    for (i = 0; i < ROOM_SPOT_COUNT; i++) {
        s = i << 3;
        how = spots[s + 4];
        pad = how == HOW_HIT ? 26 : how == HOW_BURN ? 18 : 20;           /* 16 is a touch */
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
        else if (now != 255) say(SAY_PRESS + spots[now + 4]);
        else if (foe_kind == KING && !foe_gone) show_king();
        else say(SAY_GOAL + goal);
    }
    if (now == 255 || !(k & FIRE) || fire_held || swing) return 0;
    fire_held = 1;
    use_spot(now);
    return 1;
}

static void play(void) {
    int16_t hx, old_hx;
    uint8_t hy, hw, fx, fy, fh, fw, fv, sx, sy, sv, sh, old_hy, old_hw, old_fx, old_fy, old_fh, old_fw, old_fv, old_sx, old_sy, old_sv, old_sh, k, i, foe_ink, hood_ink, hero_ink;
    uint16_t next, art;
    const uint8_t *hero, *foe, *hood;

    hearts = most = 4; lives = 3; pieces = 0; score = 0; gate_open = 0;
    boon = 0; flash = 0; bolt = 0; king_hp = 8; king_fell = 0; told_iron = 0; told_king = 0; talked = 0; redrawn = 0;
    memset(flag, 0, 64);
    flag[F_ALWAYS] = 1; flag[F_FAVOUR] = 1;
    loops = 0; late = 0; fire_held = 1;
    for (i = 0; i < ROOM_COUNT; i++) flame_lit[i] = (rnd() >> 3) & 1;
    stalk = AWAY; stalker_goes();
    room_id = ROOM_CURTAIN_ID;
    hero_x = entry_x = START_X; hero_y = entry_y = START_Y;
    hero_left = 0; hero_step = 0; swing = 0; hurt = 0;
    draw_panel();
    look_up_room();
    enter_room();
    place_foe();
    talk(LINE_BEGIN);
    old_hw = 0; old_sv = 0; old_fv = 0;          /* nobody drawn yet */
    next = tick_count + 2;

    while (lives) {
        k = keys = read_keys();
        if (boon == TURNED) k = (k & FIRE) | (k & LEFT ? RIGHT : 0) | (k & RIGHT ? LEFT : 0) | (k & UP ? DOWN : 0) | (k & DOWN ? UP : 0);
        else if (boon == ROOTED) k &= FIRE;
        if (swing) swing--;
        near_spots(k);
        if (k & FIRE) {
            if (!fire_held && !swing) {
                swing = 12; sfx_request = SFX_SWING;
                if (flag[F_LIGHT] && !bolt && stalk != HERE) loose(HIS, SHINE, hero_x, hero_y + 8, hero_left ? LEFT : RIGHT);
            }
            fire_held = 1;
        } else fire_held = 0;
        if (swing < 7 && (walk_hero(k) || (boon == SWIFT && walk_hero(k)))) {   /* planted while the blade is out */
            old_hw = 0; old_sv = 0; old_fv = 0;
            next = tick_count + 2;
            continue;
        }
        walk_foe();
        walk_stalker();
        fight();
        fly_bolt();
        take_prize();
        work_gate();
        work_flame();

        /* one reading of each position, so what is drawn is what gets erased */
        fv = !foe_gone; fw = 2;
        fx = foe_x;
        if (foe_kind == KING) {
            fy = foe_y - 16; fh = 32; fw = 4;
            art = foe_step & 8 ? KING_B : KING_A;
            foe_ink = 3 | BRIGHT;
            if (king_does == REELS && (king_left > 20 || (king_left & 2))) foe_ink = 5 | BRIGHT;     /* flickers as he comes to */
            else if (king_does == GATHERS && (king_left & 2)) foe_ink = 7 | BRIGHT;
            if (king_safe & 2) foe_ink = 7 | BRIGHT;
        } else {
            fy = foe_y - 8 + FOE_DROP[foe_kind]; fh = FOE_HIGH[foe_kind];
            i = foe_kind << 1;
            if (foe_kind == MAGE) { if (foe_cast < 12 || bolt) i++; }
            else if (foe_step & (foe_kind >= CROW ? 4 : 8)) i++;
            art = FOE_ART[i];
            foe_ink = foe_kind == MAGE ? SPELL_INK[foe_spell] : FOE_ATTR[foe_kind];
        }
        foe = foe_left ? sprites + art : mirrored + art;
        if (boon == BLIND) foe_ink = 1 | BRIGHT;

        if (bolt) {
            sx = bolt_x; sy = bolt_y; sh = 8; sv = 1;
            art = BOLT; hood_ink = SPELL_INK[bolt_spell];
            hood = bolt_dir == LEFT ? sprites + art : mirrored + art;
        } else {
            sx = stalk_x; sy = stalk_y - 8; sh = HERO_H;
            sv = stalk == HERE && !(stalk_rise & 2);
            art = stalk_step & 8 ? STALKER_B : STALKER_A;
            hood_ink = boon == BLIND ? 1 | BRIGHT : 3 | BRIGHT;
            hood = stalk_left ? sprites + art : mirrored + art;
        }

        hx = hero_x; hy = hero_y; hw = 2;
        if (swing > 6) {
            hw = 3;
            art = HERO_SWING;
            if (hero_left) hx -= 8;
        } else switch ((hero_step >> 2) & 3) {
            case 1:  art = HERO_PASS; break;
            case 3:  art = HERO_STRIDE; break;
            default: art = HERO_STAND; break;
        }
        hero = hero_left ? mirrored + art : sprites + art;
        i = boon && (boon_left > 25 || (boon_left & 2)) ? boon : 0;     /* it flickers as it goes */
        hero_ink = BOON_INK[i] | BRIGHT;

        /* the whole cast off, then the whole cast on */
        if (redrawn) { redrawn = 0; old_hw = 0; old_sv = 0; old_fv = 0; }       /* a fresh room has nobody in it */
        if (old_hw) restore(old_hx, old_hy, old_hw, HERO_H);
        if (old_fv) restore(old_fx, old_fy, old_fw, old_fh);
        if (old_sv) restore(old_sx, old_sy, 2, old_sh);
        if (fv) tread(fx, fy, fw, fh, foe_ink);
        if (sv) tread(sx, sy, 2, sh, hood_ink);
        if (!(hurt & 2)) tread(hx, hy, hw, HERO_H, hero_ink);
        if (fv) draw(fx, fy, fw, fh, foe);
        if (sv) draw(sx, sy, 2, sh, hood);
        if (!(hurt & 2)) draw(hx, hy, hw, HERO_H, hero);
        old_hx = hx; old_hy = hy; old_hw = hw; old_fx = fx; old_fy = fy; old_fh = fh; old_fw = fw; old_fv = fv;
        old_sx = sx; old_sy = sy; old_sv = sv; old_sh = sh;

        /* 25 steps a second. `late` counts the ones that missed their frame. */
        if (talked) { talked = 0; next = tick_count + 1; }
        if ((int16_t)(tick_count - next) >= 0) { late++; next = tick_count + 1; }
        while ((int16_t)(tick_count - next) < 0) intrinsic_halt();
        next += 2;
        flush();
        loops++;

        if (foe_kind == KING && !told_king) { told_king = 1; talk(LINE_KING_WAKES); }
        if (king_fell == 2) { king_fell = 0; talk(LINE_KING_FALLS); }
        if (king_fell) king_fell = 2;            /* a step later, so he is seen to be gone */
        if (at_heart()) { crown_him(); break; }
    }
    z80_outp(0xfe, 0);
}

static void game(void) {
    z80_outp(0xfe, 0);              /* black border */
    build_tables();
    far_copy(CHAR_BITS, FAR_CELLS, CELL_COUNT * 9);
    far_copy(sounds, FAR_SOUNDS, SOUND_TABLE_BYTES + GOAL_TABLE_BYTES);
    far_copy(clean, FAR_SPRITES, SPRITE_BYTES);      /* by way of the clean room, which no bank hides */
    memcpy(sprites, clean, SPRITE_BYTES);
    mirror_rows(0, NARROW_ROWS, 2);
    mirror_rows(NARROW_ROWS << 2, WIDE_ROWS, 3);
    mirror_rows((NARROW_ROWS << 2) + WIDE_ROWS * 6, KING_ROWS, 4);
    music_start();
    install_im2();
    intrinsic_ei();

    for (;;) {
        on_title = 0;
        song_request = TUNE_TITLE;
        title_screen();
        on_title = 1;
        while (read_keys() & FIRE) intrinsic_halt();
        while (!(read_keys() & FIRE)) intrinsic_halt();
        on_title = 0;
        seed = tick_count | 1;      /* no two games alike: it is when he pressed the key */
        song_request = tune_here = TUNE_GROUNDS;
        play();
    }
}

int main(void) {
    intrinsic_di();
    __asm__("\tld\tsp,0xc000\n");   /* STACK_TOP: below anything a bank can hide */
    game();
    return 0;
}
