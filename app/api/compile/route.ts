import { NextRequest, NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { resolveGame } from "@/lib/games";
import { toSna128 } from "@/lib/sna128";
import { startupArgs } from "@/lib/zccStartup";

export const runtime = "nodejs";
export const maxDuration = 60;

type CompileResult =
  | { ok: true; binary: Buffer; log: string }
  | { ok: false; error: string; log: string };

// A .tap goes through the emulated tape deck, which costs ten seconds of
// loading screen per run. A .sna is a RAM image the emulator restores in one
// go — 49K on the wire instead of 4K, and worth it for the iteration loop.
// .tap is still what you'd hand to a real Spectrum, so it stays available.
type Format = "sna" | "tap";

// The AY-3-8912 only exists on a 128. zcc writes a 128K snapshot only when the
// program has data in the spare banks, so otherwise a caller wanting one gets
// the ordinary 48K build rewritten into a 128K container (see lib/sna128.ts).
type Machine = 48 | 128;

const MAX_SOURCE_BYTES = 1_000_000;

function runProcess(
  cmd: string,
  args: string[],
  cwd: string,
  stdin?: string,
): Promise<{ code: number | null; stdout: string; stderr: string; err?: NodeJS.ErrnoException }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (err) => resolve({ code: null, stdout, stderr, err }));
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    if (stdin !== undefined) {
      child.stdin.write(stdin);
      child.stdin.end();
    }
  });
}

// `-subtype=sna` is the only difference between the two outputs; everything
// else about the build is identical, bar a program that names its own startup
// code (see lib/zccStartup.ts).
function zccArgs(outBase: string, srcPath: string, format: Format, source: string): string[] {
  return [
    "+zx",
    "-vn",
    "-SO3",
    "-clib=sdcc_iy",
    ...(format === "sna" ? ["-subtype=sna"] : []),
    ...startupArgs(source),
    "-o",
    outBase,
    srcPath,
    "-create-app",
  ];
}

async function compileWithLocalZcc(
  source: string,
  dir: string,
  label: string,
  format: Format,
): Promise<CompileResult | null> {
  const zcc = process.env.ZCC ?? "zcc";
  const srcPath = join(dir, "game.c");
  const outBase = join(dir, "game");

  await writeFile(srcPath, source);

  const { code, stdout, stderr, err } = await runProcess(
    zcc,
    zccArgs(outBase, srcPath, format, source),
    dir,
  );

  if (err && (err.code === "ENOENT" || err.code === "EACCES")) {
    return null;
  }

  const log = `${stdout}\n${stderr}`.trim();

  if (code !== 0) {
    return { ok: false, error: parseFirstError(log, srcPath, label) ?? `Compilation failed (exit ${code})`, log };
  }

  try {
    const binary = await readFile(`${outBase}.${format}`);
    return { ok: true, binary, log };
  } catch {
    return { ok: false, error: `Compiled, but no .${format} output produced`, log };
  }
}

async function compileWithDocker(
  source: string,
  dir: string,
  label: string,
  format: Format,
): Promise<CompileResult | null> {
  const srcPath = join(dir, "game.c");
  await writeFile(srcPath, source);

  // `docker --version` succeeds off the CLI binary alone, so it cannot tell a
  // stopped daemon from a missing install. `docker info` needs the daemon.
  const probe = await runProcess("docker", ["info"], dir);
  if (probe.err || probe.code !== 0) return null;

  const { code, stdout, stderr } = await runProcess(
    "docker",
    [
      "run",
      "--rm",
      // The z88dk image is published for linux/amd64 only; be explicit so
      // Apple Silicon hosts emulate it instead of warning on every build.
      "--platform",
      "linux/amd64",
      "-v",
      `${dir}:/src`,
      "-w",
      "/src",
      "z88dk/z88dk:latest",
      "zcc",
      ...zccArgs("game", "game.c", format, source),
    ],
    dir,
  );

  const log = `${stdout}\n${stderr}`.trim();

  if (code !== 0) {
    return { ok: false, error: parseFirstError(log, srcPath, label) ?? `Docker z88dk failed (exit ${code})`, log };
  }

  try {
    const binary = await readFile(join(dir, `game.${format}`));
    return { ok: true, binary, log };
  } catch {
    return { ok: false, error: `Compiled, but no .${format} output produced`, log };
  }
}

// Pull the first diagnostic-looking line out of compiler output. Both back
// ends build a file called game.c in a scratch dir; rewrite that back to the
// caller's own filename so errors point at something they can open.
function parseFirstError(log: string, srcPath: string, label: string): string | null {
  const lines = log.split("\n");
  for (const line of lines) {
    if (/error:/i.test(line) || /^\s*[^:]+:\d+:\d+: /.test(line)) {
      return line.replaceAll(srcPath, label).replaceAll("game.c", label).trim();
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  let body: { source?: unknown; path?: unknown; format?: unknown; machine?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Two callers: the studio POSTs its editor buffer as `source`, the /play
  // runner names a file in games/ as `path`.
  let source: string;
  let label = "game.c";

  if (typeof body.path === "string") {
    const found = await resolveGame(body.path);
    if (!found.ok) {
      return NextResponse.json({ error: found.error }, { status: found.status });
    }
    try {
      source = await readFile(found.path, "utf8");
    } catch {
      return NextResponse.json(
        { error: `Could not read games/${found.name}` },
        { status: 404 },
      );
    }
    label = found.name;
  } else if (typeof body.source === "string" && body.source.length > 0) {
    source = body.source;
  } else {
    return NextResponse.json(
      { error: "Missing 'source' string or 'path'" },
      { status: 400 },
    );
  }

  if (source.length > MAX_SOURCE_BYTES) {
    return NextResponse.json({ error: "Source too large" }, { status: 413 });
  }

  if (body.format !== undefined && body.format !== "sna" && body.format !== "tap") {
    return NextResponse.json({ error: "format must be 'sna' or 'tap'" }, { status: 400 });
  }
  const format: Format = body.format === "tap" ? "tap" : "sna";

  if (body.machine !== undefined && body.machine !== 48 && body.machine !== 128) {
    return NextResponse.json({ error: "machine must be 48 or 128" }, { status: 400 });
  }
  const machine: Machine = body.machine === 128 ? 128 : 48;
  if (machine === 128 && format !== "sna") {
    return NextResponse.json(
      { error: "machine 128 is only available for snapshots" },
      { status: 400 },
    );
  }

  const dir = await mkdtemp(join(tmpdir(), "spectrum-build-"));

  try {
    let result = await compileWithLocalZcc(source, dir, label, format);
    if (result === null) {
      result = await compileWithDocker(source, dir, label, format);
    }
    if (result === null) {
      return NextResponse.json(
        {
          error:
            "No z88dk toolchain. Install zcc and put it on PATH (or set ZCC), " +
            "or start Docker so the z88dk/z88dk image can be used.",
        },
        { status: 503 },
      );
    }

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, log: result.log },
        { status: 422 },
      );
    }

    let binary = result.binary;
    if (machine === 128) {
      try {
        binary = toSna128(binary);
      } catch (err) {
        return NextResponse.json(
          { error: `128K conversion failed: ${(err as Error).message}`, log: result.log },
          { status: 500 },
        );
      }
    }

    return new NextResponse(new Uint8Array(binary), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${label.replace(/\.c$/, "")}.${format}"`,
        "X-Spectrum-Format": format,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
