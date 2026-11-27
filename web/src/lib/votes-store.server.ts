import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type VoteRecord = { address: string; choice: string; weight: number; signature: string; issued: string; at: number };

/**
 * Where votes are kept: Upstash Redis (or Vercel KV, same REST API) when its URL and token are set, which is what a
 * serverless deploy needs; otherwise a JSON file on the server's disk (VOTES_FILE, default .data/votes.json).
 * One record per address per round: voting again replaces the earlier vote.
 */
const kvUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const kvToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const file = process.env.VOTES_FILE || path.join(process.cwd(), ".data", "votes.json");

async function kv(command: (string | number)[]): Promise<unknown> {
  const r = await fetch(kvUrl!, {
    method: "POST",
    headers: { authorization: `Bearer ${kvToken}`, "content-type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`vote store ${r.status}`);
  return ((await r.json()) as { result: unknown }).result;
}

type FileShape = Record<string, Record<string, VoteRecord>>;
let writing: Promise<void> = Promise.resolve();

async function readAll(): Promise<FileShape> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as FileShape;
  } catch {
    return {};
  }
}

export async function saveVote(round: string, v: VoteRecord): Promise<void> {
  if (kvUrl && kvToken) {
    await kv(["HSET", `votes:${round}`, v.address, JSON.stringify(v)]);
    return;
  }
  // Serialise writes in this process and replace the file atomically.
  writing = writing.then(async () => {
    const all = await readAll();
    (all[round] ??= {})[v.address] = v;
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(all));
    await rename(`${file}.tmp`, file);
  });
  await writing;
}

export async function listVotes(round: string): Promise<VoteRecord[]> {
  if (kvUrl && kvToken) {
    const flat = ((await kv(["HGETALL", `votes:${round}`])) as string[] | null) ?? [];
    const out: VoteRecord[] = [];
    for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i]) as VoteRecord);
    return out;
  }
  return Object.values((await readAll())[round] ?? {});
}
