"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";

import { cn } from "@/lib/utils";
import type { EmulatorHandle } from "@/components/Emulator";
import { fromText, isOver, readSave, toText, withSave } from "@/lib/barrowkeepSave";

const Emulator = dynamic(
  () => import("@/components/Emulator").then((m) => m.Emulator),
  { ssr: false },
);

type Status = "booting" | "running" | "error";

const SNAPSHOT = "/barrowkeep.sna";
const SAVE_KEY = "barrowkeep.save";

// Storage can be turned off in the browser. The game plays the same without it.
function storedSave(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

function store(save: string | null) {
  try {
    if (save === null) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, save);
  } catch {}
}

/**
 * The game's front door.
 *
 * Unlike the Player, this boots a snapshot committed to the repo rather than
 * compiling on load: the page needs no z88dk, so it works anywhere it is
 * served. In development a rebuild button recompiles games/barrowkeep.c and
 * swaps the running image, which is the only reason /api/compile is touched
 * here at all.
 *
 * Progress is kept in the browser: the game shows its save in every frame, out
 * of sight, and the last one seen is put into the snapshot on the next visit.
 */
export function Barrowkeep({ canRebuild }: { canRebuild: boolean }) {
  const [status, setStatus] = useState<Status>("booting");
  const [message, setMessage] = useState("Loading the keep…");
  const emulatorRef = useRef<EmulatorHandle | null>(null);
  const busyRef = useRef(false);
  const keptRef = useRef<string | null>(null);

  const keep = useCallback((frame: Uint8Array) => {
    const save = readSave(frame);
    if (!save) return;
    const text = toText(save);
    if (text === keptRef.current) return;
    keptRef.current = text;
    store(isOver(save) ? null : text);
  }, []);

  const load = useCallback(async (bytes: Uint8Array, note: string) => {
    if (!emulatorRef.current) return;
    await emulatorRef.current.load(withSave(bytes, fromText(storedSave())), "barrowkeep.sna");
    emulatorRef.current.focus();
    setStatus("running");
    setMessage(note);
  }, []);

  const boot = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const res = await fetch(SNAPSHOT, { cache: "no-store" });
      if (!res.ok) throw new Error(`No snapshot at ${SNAPSHOT} (${res.status})`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      await load(bytes, `${(bytes.byteLength / 1024).toFixed(0)}K snapshot — running.`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      busyRef.current = false;
    }
  }, [load]);

  const rebuild = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus("booting");
    setMessage("Compiling games/barrowkeep.c…");
    try {
      const res = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: "barrowkeep.c", format: "sna", machine: 128 }),
      });
      if (!res.ok) {
        const ct = res.headers.get("content-type") ?? "";
        const detail = ct.includes("application/json")
          ? ((await res.json()).error ?? `Compile failed (${res.status})`)
          : ((await res.text()) || `Compile failed (${res.status})`);
        throw new Error(detail);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      await load(bytes, `Rebuilt — ${(bytes.byteLength / 1024).toFixed(0)}K running.`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      busyRef.current = false;
    }
  }, [load]);

  useEffect(() => {
    if (!canRebuild) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void rebuild();
      }
    };
    // Capture phase: JSSpeccy claims keydown for the Spectrum keyboard.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [canRebuild, rebuild]);

  return (
    <div className="flex h-screen w-full flex-col bg-black text-zinc-100">
      <header className="flex items-baseline gap-3 border-b border-zinc-900 px-5 py-3">
        <h1 className="font-mono text-sm font-semibold tracking-[0.3em] text-amber-400">
          BARROWKEEP
        </h1>
        <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-zinc-400">
          128K · AY
        </span>
        <span className="hidden text-xs text-zinc-600 sm:inline">
          The crown lies in four
        </span>

        {canRebuild && (
          <button
            onClick={() => void rebuild()}
            disabled={status === "booting"}
            className={cn(
              "ml-auto flex items-center gap-1.5 rounded-md border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400",
              "hover:border-zinc-700 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50",
            )}
            title="Recompile games/barrowkeep.c (⌘/Ctrl-Enter)"
          >
            {status === "booting" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Rebuild
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1">
        <Emulator ref={emulatorRef} machine={128} onReady={() => void boot()} onFrame={keep} />
      </div>

      <footer className="flex items-center gap-4 border-t border-zinc-900 px-5 py-3 text-xs">
        <span className="flex items-center gap-2 text-zinc-400">
          <kbd className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">
            ← ↑ ↓ →
          </kbd>
          walk
        </span>
        <span className="flex items-center gap-2 text-zinc-400">
          <kbd className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">
            Space
          </kbd>
          sword
        </span>
        <span className="flex items-center gap-2 text-zinc-400">
          <kbd className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">
            0
          </kbd>
          talk, pray, read, use
        </span>
        <span className="flex items-center gap-2 text-zinc-400">
          <kbd className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">
            P
          </kbd>
          pause
        </span>
        <span className="hidden text-zinc-500 lg:inline">follow the arrows under the picture · progress is kept in this browser</span>
        <span
          className={cn(
            "ml-auto truncate font-mono text-[11px]",
            status === "error" ? "text-red-400" : "text-zinc-600",
          )}
        >
          {message}
        </span>
      </footer>
    </div>
  );
}
