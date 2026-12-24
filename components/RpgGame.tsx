"use client";

import { useEffect, useRef, useState } from "react";

import { Game, emptyInput, type InputState, type Leaf } from "@/lib/rpg/game";
import { LOOK, setLook, sixteenBit, swapMachine } from "@/lib/rpg/look";
import type { Keeper } from "@/lib/rpg/saved";
import { Conductor } from "@/lib/rpg/score";
import { SCREEN_H, SCREEN_W, Screen } from "@/lib/rpg/screen";
import { SoundPlayer } from "@/lib/rpg/sound";
import { TUNES, TUNE_IDS } from "@/lib/rpg/tunes";

const STEP = 1 / 60;

/** The game is written down in this browser, and nowhere else. */
const SAVED_AS = "moor-rpg";
const keeper: Keeper = {
  read() {
    try {
      return localStorage.getItem(SAVED_AS);
    } catch {
      return null;
    }
  },
  write(text) {
    try {
      if (text === null) localStorage.removeItem(SAVED_AS);
      else localStorage.setItem(SAVED_AS, text);
      return true;
    } catch {
      return false;
    }
  },
};

/** Largest integer zoom of the 256x192 frame that fits the container. */
function fittingZoom(width: number, height: number): number {
  return Math.max(1, Math.min(Math.floor(width / SCREEN_W), Math.floor(height / SCREEN_H)));
}

export function RpgGame() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // CRT glass is part of the adopted Relief look; C still toggles it off.
  const [crt, setCrt] = useState(true);
  const crtRef = useRef(true);
  const [zoom, setZoom] = useState(4);
  // What is on the glass depends on which machine is plugged into it.
  const [sixteen, setSixteen] = useState(sixteenBit);

  useEffect(() => {
    const host = hostRef.current;
    const display = canvasRef.current;
    if (!host || !display) return;

    const buffer = document.createElement("canvas");
    buffer.width = SCREEN_W;
    buffer.height = SCREEN_H;
    const bufferCtx = buffer.getContext("2d");
    const displayCtx = display.getContext("2d");
    if (!bufferCtx || !displayCtx) return;

    const screen = new Screen(bufferCtx);
    let game = new Game(keeper);
    const input = emptyInput();
    const sound = new SoundPlayer();
    // Which tune to play. None to begin with, for now: the user asked for the
    // music off. T brings on whatever suits the place, then each by itself.
    const conductor = new Conductor();
    const choices = ["none", "suits", ...TUNE_IDS] as const;
    let choice = 0;

    // Dev escape hatch: the browser pane throttles hidden tabs and swallows
    // scripted key events unreliably, so verification sessions teleport the
    // camera through this handle instead of driving the arrows.
    const handle = () => {
      if (process.env.NODE_ENV === "development") {
        (window as unknown as { __rpg?: unknown }).__rpg = { game, sound };
      }
    };
    handle();

    type HeldKey = {
      [K in keyof InputState]: InputState[K] extends boolean ? K : never;
    }[keyof InputState];

    const keymap: Record<string, HeldKey> = {
      KeyW: "forward",
      ArrowUp: "forward",
      KeyS: "back",
      ArrowDown: "back",
      KeyA: "slideLeft",
      ArrowLeft: "left",
      KeyD: "slideRight",
      ArrowRight: "right",
      ShiftLeft: "boost",
      ShiftRight: "boost",
    };

    // The same keys turn the map over, a sheet to a press.
    const leaves: Partial<Record<HeldKey, Leaf>> = {
      forward: "up",
      back: "down",
      left: "left",
      right: "right",
      slideLeft: "left",
      slideRight: "right",
    };

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      // A browser stays silent until the player does something.
      if (down) sound.wake();
      if (down && !e.repeat && e.code === "KeyX") {
        // Said, or there is no telling a quiet place from no sound at all.
        game.say(sound.toggle() ? "SOUND OFF   X FOR SOUND" : "SOUND ON");
        return;
      }
      // Round the tunes and off, for choosing between them.
      if (down && !e.repeat && e.code === "KeyT" && sixteenBit()) {
        choice = (choice + 1) % choices.length;
        const to = choices[choice];
        game.say(to === "suits" ? "MUSIC TO SUIT THE PLACE" : to === "none" ? "NO MUSIC" : `TUNE ${choice - 1}   ${TUNES[to].name}`);
        return;
      }
      // V drops back to the four-step ramps the Relief look shipped with,
      // for comparing the shading against itself without a rebuild. It belongs
      // to the Spectrum version; the main game has no coarse look to drop to.
      if (down && e.code === "KeyV") {
        if (!LOOK.sixteen) setLook({ shades: !LOOK.shades });
        return;
      }
      if (down && e.code === "KeyC") {
        setCrt((v) => {
          crtRef.current = !v;
          return !v;
        });
        return;
      }
      // The Spectrum version of the game, picture and sound, and back.
      if (down && !e.repeat && e.code === "KeyB") {
        swapMachine();
        setSixteen(sixteenBit());
        return;
      }
      // The key the world is lit by. LOOK is read afresh every frame, so
      // flipping it here is the whole of the switch.
      if (down && !e.repeat && e.code === "KeyN") {
        setLook({ key: LOOK.key === "day" ? "moonlit" : "day" });
        return;
      }
      // Commands are edge-triggered: the game consumes them and key-repeat
      // must not turn one press into several actions.
      if (e.code === "Space") {
        // A press looses a bolt; kept down it gathers, and letting go strikes.
        if (down && !e.repeat) input.fire = true;
        input.charge = down;
        e.preventDefault();
        return;
      }
      if (e.code === "KeyE" || e.code === "Enter") {
        if (down && !e.repeat) input.interact = true;
        e.preventDefault();
        return;
      }
      // The scrolls, on the keys the panel numbers them by.
      if (/^(Digit|Numpad)[1-4]$/.test(e.code)) {
        if (down && !e.repeat) input.cast = Number(e.code.slice(-1));
        e.preventDefault();
        return;
      }
      if (e.code === "KeyQ") {
        if (down && !e.repeat) input.lock = true;
        return;
      }
      // Off the ground.
      if (e.code === "KeyF" && !e.metaKey && !e.ctrlKey) {
        if (down && !e.repeat) input.jump = true;
        return;
      }
      // Set about something else: the compass points to that instead.
      if (e.code === "KeyG") {
        if (down && !e.repeat) input.other = true;
        return;
      }
      // What there is to do.
      if (e.code === "KeyJ" && !e.metaKey && !e.ctrlKey) {
        if (down && !e.repeat) input.missions = true;
        return;
      }
      // The area map. Escape closes it too, but only closes.
      if (e.code === "KeyM" || e.code === "Escape") {
        if (down && !e.repeat) input.toggleMap = true;
        e.preventDefault();
        return;
      }
      // Only the map listens for this one, and it asks twice.
      if (e.code === "KeyR" && !e.metaKey && !e.ctrlKey) {
        if (down && !e.repeat) input.again = true;
        return;
      }
      const bind = keymap[e.code];
      if (bind) {
        input[bind] = down;
        if (down && !e.repeat && leaves[bind]) input.leaf = leaves[bind];
        e.preventDefault();
      }
    };
    const onKeyDown = onKey(true);
    const onKeyUp = onKey(false);

    // A key let go in another window is never heard to come up.
    const onBlur = () => Object.assign(input, emptyInput());

    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    const onClick = () => sound.wake();
    // Coming back to the tab wakes it again only if it had been woken before.
    let heard = false;
    const onVisibility = () => {
      if (document.hidden) {
        heard = sound.playing;
        sound.rest();
      } else if (heard) sound.wake();
    };
    window.addEventListener("pointerdown", onClick);
    document.addEventListener("visibilitychange", onVisibility);

    const observer = new ResizeObserver((entries) => {
      const box = entries[0].contentRect;
      setZoom(fittingZoom(box.width, box.height));
    });
    const initialResizeRaf = requestAnimationFrame(() => {
      setZoom(fittingZoom(host.clientWidth, host.clientHeight));
    });
    observer.observe(host);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      const passed = Math.min(0.25, (now - last) / 1000);
      acc += passed;
      last = now;
      while (acc >= STEP) {
        game.update(STEP, input);
        acc -= STEP;
        if (!game.over) continue;
        game = new Game(keeper);
        handle();
      }
      sound.setSampled(sixteenBit());
      for (const cue of game.takeCues()) sound.play(cue);
      for (const c of game.takeCalls()) sound.play(c.cry, c.level, c.side, c.pitch);
      sound.rehearse();
      sound.setAir(game.air());
      const pick = choices[choice];
      if (!sixteenBit() || pick === "none") sound.setTune(null);
      else if (pick === "suits") {
        conductor.listen(game.scene(), sound.rounds(conductor.tune), passed);
        sound.setTune(conductor.tune, game.music(), conductor.fade, conductor.soon());
      } else sound.setTune(pick, game.music());
      sound.setMotion("glide", game.motion("glide"));
      sound.setMotion("storm", game.motion("storm"));
      game.render(screen);
      screen.present();
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.drawImage(buffer, 0, 0, display.width, display.height);
      // Phosphor bleed: the frame again, nudged one device pixel right at
      // low alpha, so cell edges smear the way a shadow-mask smears them.
      // The scanline overlay is CSS; this is the half the overlay can't do.
      if (crtRef.current && !LOOK.sixteen) {
        displayCtx.globalAlpha = 0.3;
        displayCtx.drawImage(buffer, 1, 0, display.width, display.height);
        displayCtx.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(initialResizeRaf);
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onClick);
      document.removeEventListener("visibilitychange", onVisibility);
      sound.close();
    };
  }, []);

  return (
    <div className="flex h-dvh bg-black">
      {/* min-w-0: without it the canvas props its own container open, and the
          zoom measured from that container can grow but never shrink. */}
      <div ref={hostRef} className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
        <div className="relative" style={{ width: SCREEN_W * zoom, height: SCREEN_H * zoom }}>
          <canvas
            ref={canvasRef}
            width={SCREEN_W * zoom}
            height={SCREEN_H * zoom}
            className="block"
            style={{ imageRendering: "pixelated" }}
          />
          {crt && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                // One darkened line per logical pixel row, whatever the zoom,
                // so the scanlines belong to the picture rather than beat
                // against it. At 1x there is no room for lines — glass only.
                background: `${
                  zoom >= 2
                    ? `repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0) ${zoom - 1}px, rgba(0,0,0,${sixteen ? 0.1 : 0.3}) ${zoom}px), `
                    : ""
                }radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(0,0,0,${sixteen ? 0.16 : 0.35}) 100%)`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
