// The frame's measurements, on their own so that anything may ask for them.
// screen.ts passes them on, and is where the rest of the engine gets them.

export const SCREEN_W = 256;
export const SCREEN_H = 192;

/** Rows 0..HORIZON-1 are sky; the ground plane starts just below. */
export const HORIZON = 60;
/** First row of the HUD strip; the scene owns rows above it. */
export const HUD_TOP = 152;
