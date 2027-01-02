import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { RecoveryCopyEnv } from "@/lib/env";

/**
 * The private place outside this project where the sealed files go: Backblaze B2, a bucket in the
 * European Union (owner, 2026-12-31: for development and tests; no account exists before Phase 8).
 * Three requests of its own API: sign in, ask for an upload address, upload. The first two are kept
 * for some hours, so a note normally costs one.
 *
 * The server's key may add files and nothing else. A key with any other right, also one that is not known
 * here, that is not for exactly the bucket of the settings, or that belongs to another region is not used at
 * all: then nothing is sent, and the Studio says so.
 */
const HOURS = 3_600_000;
/** Backblaze gives both for 24 hours. */
const KEPT = 20 * HOURS;

/** Its addresses are its own: nothing is sent anywhere else, whatever an answer says. */
const isItsOwn = (address: string, env: RecoveryCopyEnv) => {
  const { protocol, hostname, origin } = new URL(address);
  if (env.url.startsWith("http:")) return origin === env.url;
  return protocol === "https:" && /\.(backblazeb2|backblaze)\.com$/.test(hostname);
};

const signedIn = z.object({
  authorizationToken: z.string().min(1),
  apiInfo: z.object({
    storageApi: z.object({
      apiUrl: z.url(),
      s3ApiUrl: z.string().regex(/^https:\/\/s3\.eu-central-\d+\.backblazeb2\.com$/),
      allowed: z.object({
        buckets: z.array(z.object({ id: z.string().min(1) })).length(1),
        capabilities: z.tuple([z.literal("writeFiles")]),
        namePrefix: z.string().max(0).nullish(),
      }),
    }),
  }),
});
const upload = z.object({ uploadUrl: z.url(), authorizationToken: z.string().min(1) });

type Account = { whose: string; api: string; bucket: string; token: string; since: number };
type Address = { account: Account; url: string; token: string };
let account: Account | null = null;
/** Upload addresses that are not in use: one may take many files, but one after the other. */
let free: Address[] = [];

const ask = (url: string, authorization: string, signal: AbortSignal, init: RequestInit = {}) =>
  fetch(url, {
    ...init,
    headers: { ...init.headers, authorization },
    cache: "no-store",
    redirect: "error",
    signal,
  });
const whoseIs = (env: RecoveryCopyEnv) =>
  createHash("sha256").update(`${env.url}|${env.bucket}|${env.tokenId}|${env.token}`).digest("hex");

const usable = (one: Account, env: RecoveryCopyEnv) =>
  one.whose === whoseIs(env) && Date.now() - one.since < KEPT;

async function signIn(env: RecoveryCopyEnv, signal: AbortSignal): Promise<Account | null> {
  const basic = Buffer.from(`${env.tokenId}:${env.token}`).toString("base64");
  const response = await ask(`${env.url}/b2api/v4/b2_authorize_account`, `Basic ${basic}`, signal);
  const said = response.ok ? signedIn.safeParse(await response.json()) : null;
  if (!said?.success) return null;
  const { apiUrl, allowed } = said.data.apiInfo.storageApi;
  if (allowed.buckets[0]!.id !== env.bucket || !isItsOwn(apiUrl, env)) return null;
  return {
    whose: whoseIs(env),
    api: apiUrl,
    bucket: env.bucket,
    token: said.data.authorizationToken,
    since: Date.now(),
  };
}

async function newAddress(env: RecoveryCopyEnv, signal: AbortSignal): Promise<Address | null> {
  if (!account || !usable(account, env)) account = await signIn(env, signal);
  const from = account;
  if (!from) return null;
  const response = await ask(
    `${from.api}/b2api/v4/b2_get_upload_url?bucketId=${encodeURIComponent(from.bucket)}`,
    from.token,
    signal,
  );
  const said = response.ok ? upload.safeParse(await response.json()) : null;
  if (!said?.success || !isItsOwn(said.data.uploadUrl, env)) return null;
  return {
    account: from,
    url: said.data.uploadUrl,
    token: said.data.authorizationToken,
  };
}

async function tryOnce(env: RecoveryCopyEnv, name: string, body: Buffer, signal: AbortSignal) {
  free = free.filter((one) => usable(one.account, env));
  const address = free.pop() ?? (await newAddress(env, signal));
  if (!address) return false;
  const sha1 = createHash("sha1").update(body).digest("hex");
  const response = await ask(address.url, address.token, signal, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bz-file-name": encodeURIComponent(name),
      "x-bz-content-sha1": sha1,
    },
    body: new Uint8Array(body),
  });
  if (!response.ok) return false;
  // "Yes" is not enough: the place has to name the very file it has stored, its bucket and its sum.
  const stored = z
    .object({
      action: z.literal("upload"),
      bucketId: z.literal(address.account.bucket),
      fileName: z.literal(name),
      contentSha1: z.literal(sha1),
    })
    .safeParse(await response.json());
  if (!stored.success) return false;
  free.push(address);
  return true;
}

/**
 * Stores one file; true only when the place has confirmed that very file. A second try, with a new
 * sign-in and address, is the provider's own rule: an address may be refused at any time. The first
 * may have arrived all the same; then the file is there twice, with the same content.
 */
export async function store(
  env: RecoveryCopyEnv,
  name: string,
  text: string,
  milliseconds: number,
): Promise<boolean> {
  const signal = AbortSignal.timeout(milliseconds);
  const body = Buffer.from(text, "utf8");
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
    if (await tryOnce(env, name, body, signal).catch(() => false)) return true;
    account = null;
    free = [];
  }
  return false;
}
