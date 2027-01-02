import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A stand-in for Backblaze B2 on this computer: the six requests the site and the owner's script use,
 * with the names, rights and refusals of its documentation (v4, read on 2026-12-31). Nothing of it
 * leaves the computer. It never says whether the real service behaves in every point like this: that
 * is checked with the real bucket before the launch (docs/plans/phase-8-activation-checklist.md).
 */
export type StoredFile = {
  fileId: string;
  fileName: string;
  action: "upload" | "hide";
  body: string;
  contentSha1: string;
};
export const BUCKET = "4a48fe8875c6214145260818";
export const WRITE = { id: "0030000000000000000000001", key: "K003placeholder-write-only-key" };
export const READ = { id: "0030000000000000000000002", key: "K003placeholder-read-only-key0" };

export class Place {
  files: StoredFile[] = [];
  seen: { method: string; what: string; authorization: string }[] = [];
  /** What each key may do. */
  rights: Record<string, string[]> = {
    [WRITE.id]: ["writeFiles"],
    [READ.id]: ["listBuckets", "listFiles", "readFiles"],
  };
  region = "eu-central-003";
  buckets = [{ id: BUCKET, name: "placeholder" }];
  /** The next answers to a request of that name: a status to refuse with. */
  refuse: { what: string; status: number; stored?: boolean }[] = [];
  /** It answers nothing useful until this is false again. */
  down = false;
  /** Every request waits that long. */
  slow = 0;
  /** What it says after an upload, instead of the truth. */
  receipt: ((file: StoredFile) => unknown) | undefined;
  /** What it says when it is asked for the names, how many at once, and whether it knows pages. */
  listing: unknown;
  most = 1000;
  paged = true;
  hidden = "none";
  /** One of its answers names an address somewhere else. */
  elsewhere: "api" | "upload" | undefined;
  private tokens = new Map<string, string>();
  private server: Server;

  constructor() {
    this.server = createServer((request, response) => {
      void this.answer(request).then(([status, body]) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(typeof body === "string" ? body : JSON.stringify(body));
      });
    });
  }

  async listen(port = 0): Promise<string> {
    await new Promise<void>((done) => this.server.listen(port, "127.0.0.1", done));
    return this.url;
  }
  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }
  close() {
    this.server.closeAllConnections();
    return new Promise<void>((done) => this.server.close(() => done()));
  }

  /** Puts a file there as the site would have, or by hand. */
  put(fileName: string, body: string) {
    const file: StoredFile = {
      fileId: `4_z${BUCKET}_f${randomBytes(6).toString("hex")}`,
      fileName,
      action: "upload",
      body,
      contentSha1: createHash("sha1").update(body).digest("hex"),
    };
    this.files.push(file);
    return file;
  }
  /** What the lifecycle rule does after a day: a newer version that hides the file. It can still be read. */
  hide(fileName: string) {
    this.put(fileName, "").action = "hide";
  }
  names(kind = "") {
    return this.files.filter((one) => one.fileName.startsWith(kind)).map((one) => one.fileName);
  }

  private give(id: string) {
    const token = `4_${randomBytes(12).toString("hex")}`;
    this.tokens.set(token, id);
    return token;
  }

  private async answer(request: IncomingMessage): Promise<[number, unknown]> {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part as Buffer);
    const body = Buffer.concat(parts);
    const { pathname, searchParams } = new URL(request.url ?? "/", this.url);
    const what = pathname.split("/")[3] ?? "";
    const authorization = request.headers.authorization ?? "";
    this.seen.push({ method: request.method ?? "", what, authorization });
    if (this.slow) await new Promise((done) => setTimeout(done, this.slow));
    if (this.down) return [503, { code: "service_unavailable" }];
    const at = this.refuse.findIndex((one) => one.what === what);
    const refused = at < 0 ? undefined : this.refuse.splice(at, 1)[0];
    if (refused && !refused.stored) return [refused.status, { code: "placeholder" }];
    const no: [number, unknown] = [401, { code: "unauthorized", status: 401 }];

    if (what === "b2_authorize_account") {
      const given = Buffer.from(authorization.replace(/^Basic /, ""), "base64").toString();
      const id = [WRITE, READ].find((one) => given === `${one.id}:${one.key}`)?.id;
      if (!id) return no;
      return [
        200,
        {
          accountId: "placeholder",
          authorizationToken: this.give(id),
          apiInfo: {
            storageApi: {
              apiUrl: this.elsewhere === "api" ? "http://127.0.0.1:9" : this.url,
              downloadUrl: this.url,
              s3ApiUrl: `https://s3.${this.region}.backblazeb2.com`,
              allowed: { buckets: this.buckets, capabilities: this.rights[id], namePrefix: null },
            },
          },
        },
      ];
    }
    const id = this.tokens.get(authorization);
    const may = (right: string) => id !== undefined && this.rights[id]?.includes(right);
    if (what === "b2_get_upload_url") {
      if (!may("writeFiles") || searchParams.get("bucketId") !== BUCKET) return no;
      return [
        200,
        {
          bucketId: BUCKET,
          uploadUrl: `${this.elsewhere === "upload" ? "http://127.0.0.1:9" : this.url}/b2api/v4/b2_upload_file/${BUCKET}/c003`,
          authorizationToken: this.give(id!),
        },
      ];
    }
    if (what === "b2_upload_file") {
      if (!may("writeFiles")) return no;
      const sum = createHash("sha1").update(body).digest("hex");
      if (request.headers["x-bz-content-sha1"] !== sum || !request.headers["content-length"])
        return [400, { code: "bad_request" }];
      const file = this.put(
        decodeURIComponent(String(request.headers["x-bz-file-name"])),
        body.toString(),
      );
      if (refused) return [refused.status, { code: "placeholder" }];
      const { fileId, fileName, action, contentSha1 } = file;
      return [
        200,
        this.receipt
          ? this.receipt(file)
          : { fileId, fileName, action, contentSha1, bucketId: BUCKET },
      ];
    }
    if (what === "b2_list_file_versions") {
      if (!may("listFiles") || searchParams.get("bucketId") !== BUCKET) return no;
      if (this.listing !== undefined) return [200, this.listing];
      // By name, and of one name the newest first.
      const all = this.files
        .map((file, order) => ({ ...file, order }))
        .filter((one) => !one.fileName.includes(this.hidden))
        .sort((a, b) =>
          a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : b.order - a.order,
        );
      const from = this.paged
        ? Math.max(
            0,
            all.findIndex((one) => one.fileId === searchParams.get("startFileId")),
          )
        : 0;
      const page = all.slice(
        from,
        from + Math.min(this.most, Number(searchParams.get("maxFileCount"))),
      );
      const next = all[from + page.length];
      return [
        200,
        {
          files: page.map(({ fileId, fileName, action, contentSha1 }) => ({
            fileId,
            fileName,
            action,
            contentSha1: action === "hide" ? null : contentSha1,
          })),
          nextFileName: next?.fileName ?? null,
          nextFileId: next?.fileId ?? null,
        },
      ];
    }
    if (what === "b2_download_file_by_id") {
      if (!may("readFiles")) return no;
      const file = this.files.find((one) => one.fileId === searchParams.get("fileId"));
      return file ? [200, file.body] : [404, { code: "not_found" }];
    }
    return [400, { code: "bad_request" }];
  }
}
