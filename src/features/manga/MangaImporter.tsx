"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminStyles } from "@/components/admin/styles";
import { mangaImportLimits } from "@/config/media";
import { useHydrated } from "@/lib/react/use-hydrated";
import type { PageRule, ReportItem } from "@/lib/manga/model";
import { finalizeMangaImport, prepareMangaImport } from "./actions";
import { convertManga, type ConvertResult } from "./import/convert";
import { MangaPage } from "./MangaPage";

/*
 * Choose an HTML or SVG manga file, convert it in this browser (inert: nothing in it runs),
 * look at the report and the converted pages, and, in a chapter, import it. In "check" mode
 * (the dry run, owner decision D5) nothing is uploaded, stored or sent anywhere.
 */

const RULE_LABELS: Record<PageRule, string> = {
  "data-page": "Elements marked data-page",
  containers: "Containers that each hold one drawing",
  svg: "Each top-level SVG drawing",
  "standalone-svg": "The whole SVG file (one page)",
};

type Phase =
  | { kind: "idle" }
  | { kind: "working"; message: string; done: number; total: number }
  | { kind: "done"; message: string }
  | { kind: "failed"; message: string };

const encoder = new TextEncoder();
const jsonBlob = (value: unknown) =>
  new Blob([JSON.stringify(value)], { type: "application/json" });

export function ReportList({ items }: { items: ReportItem[] }) {
  const warnings = items.filter((item) => item.level === "warning");
  const info = items.filter((item) => item.level === "info");
  return (
    <div className="space-y-2 text-sm">
      {warnings.length > 0 ? (
        <>
          <h3 className="font-semibold">Warnings ({warnings.length}): please review</h3>
          <ul className="list-disc pl-5" data-testid="import-warnings">
            {warnings.map((item) => (
              <li key={item.code + item.message}>
                {item.message}
                {item.count > 1 ? ` (${item.count.toLocaleString("en")}×)` : ""}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p data-testid="import-warnings">No warnings.</p>
      )}
      {info.length > 0 ? (
        <>
          <h3 className="font-semibold">Handled by the site</h3>
          <ul className="list-disc pl-5" data-testid="import-info">
            {info.map((item) => (
              <li key={item.code + item.message}>
                {item.message}
                {item.count > 1 ? ` (${item.count.toLocaleString("en")}×)` : ""}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export function MangaImporter({
  mode,
  fontClass,
  workId,
  sectionId,
  version,
  hasPages = false,
}: {
  mode: "check" | "import";
  fontClass: string;
  workId?: string;
  sectionId?: string;
  version?: number;
  hasPages?: boolean;
}) {
  const router = useRouter();
  // Until React is attached a chosen file would be ignored, so the input waits for it.
  const hydrated = useHydrated();
  const [file, setFile] = useState<{ file: File; text: string; format: "html" | "svg" } | null>(
    null,
  );
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  function convert(text: string, format: "html" | "svg", rule?: PageRule) {
    setResult(convertManga(text, format, rule));
    setPageIndex(0);
    setPhase({ kind: "idle" });
  }

  async function choose(chosen: File | undefined) {
    setResult(null);
    setFile(null);
    if (!chosen) return;
    if (chosen.size > mangaImportLimits.originalMaxBytes) {
      setPhase({ kind: "failed", message: "The file is larger than 5 MB." });
      return;
    }
    const text = await chosen.text();
    const head = text.replace(/^﻿/, "").trimStart().slice(0, 1024).toLowerCase();
    const format =
      /\.svg$/i.test(chosen.name) ||
      head.startsWith("<svg") ||
      (head.startsWith("<?xml") && head.includes("<svg"))
        ? "svg"
        : "html";
    setFile({ file: chosen, text, format });
    convert(text, format);
  }

  async function upload(
    base: string,
    auth: { apikey: string; token: string },
    path: string,
    body: Blob,
    type: string,
  ) {
    const response = await fetch(base + path, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.token}`,
        apikey: auth.apikey,
        "Content-Type": type,
        "Cache-Control": "no-cache",
        "x-upsert": "false",
      },
      body,
    });
    if (!response.ok) throw new Error("upload");
  }

  async function importPages() {
    if (!file || !result?.ok || !workId || !sectionId || !version) return;
    if (
      hasPages &&
      !window.confirm(
        "Replace this chapter's pages with the pages of this file? Earlier versions stay in the history.",
      )
    ) {
      return;
    }
    const pageJson = result.pages.map((page) => JSON.stringify(page));
    const total = pageJson.length + 2;
    setPhase({ kind: "working", message: "Preparing…", done: 0, total });
    const prepared = await prepareMangaImport({
      workId,
      sectionId,
      format: file.format,
      bytes: file.file.size,
      pageBytes: pageJson.map((json) => encoder.encode(json).length),
      styleBytes: encoder.encode(JSON.stringify(result.style)).length,
    });
    if (!prepared.ok) return setPhase({ kind: "failed", message: prepared.error });
    try {
      const auth = prepared.upload;
      setPhase({ kind: "working", message: "Uploading the original file…", done: 0, total });
      // The original exactly as chosen (byte for byte), never the decoded text.
      await upload(
        auth.base,
        auth,
        prepared.originalPath,
        file.file,
        file.format === "svg" ? "image/svg+xml" : "text/html",
      );
      for (const [index, page] of prepared.pages.entries()) {
        setPhase({
          kind: "working",
          message: `Uploading page ${index + 1} of ${prepared.pages.length}…`,
          done: index + 1,
          total,
        });
        await upload(
          auth.base,
          auth,
          page.path,
          new Blob([pageJson[index]!], { type: "application/json" }),
          "application/json",
        );
      }
      await upload(
        auth.base,
        auth,
        prepared.style.path,
        jsonBlob(result.style),
        "application/json",
      );
    } catch {
      // Whatever was uploaded is removed by finalize, which then reports the missing file.
    }
    setPhase({ kind: "working", message: "Checking and saving…", done: total, total });
    const request = {
      workId,
      sectionId,
      expectedVersion: version,
      format: file.format,
      filename: file.file.name,
      originalId: prepared.originalId,
      pageIds: prepared.pages.map((page) => page.id),
      styleId: prepared.style.id,
      rule: result.rule,
      report: result.report,
    };
    let finished = await finalizeMangaImport(request);
    for (let attempt = 0; !finished.ok && finished.busy && attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      finished = await finalizeMangaImport(request);
    }
    if (!finished.ok) return setPhase({ kind: "failed", message: finished.error });
    setPhase({
      kind: "done",
      message: `Imported ${finished.pages} page${finished.pages === 1 ? "" : "s"} in ${(finished.ms / 1000).toFixed(1)} s. Review them below and confirm the appearance.`,
    });
    setFile(null);
    setResult(null);
    router.refresh();
  }

  const working = phase.kind === "working";
  const technical =
    result && result.ok
      ? JSON.stringify(
          {
            format: result.format,
            rule: result.rule,
            rules: result.rules,
            stats: result.stats,
            report: result.report,
          },
          null,
          2,
        )
      : result
        ? JSON.stringify({ error: result.error, report: result.report }, null, 2)
        : "";

  return (
    <div className="space-y-4" data-testid="manga-importer">
      <div className="flex flex-col gap-1">
        <label htmlFor={`manga-file-${mode}`} className="font-medium">
          HTML or SVG manga file
        </label>
        <input
          id={`manga-file-${mode}`}
          type="file"
          accept=".html,.htm,.svg,text/html,image/svg+xml"
          disabled={working || !hydrated}
          onChange={(event) => void choose(event.target.files?.[0])}
          className="text-sm"
        />
        <p className="text-sm text-ink-muted">
          {mode === "check"
            ? "The file is read in this browser only: nothing is uploaded, stored or sent. Its scripts do not run."
            : "The file is converted in this browser (its scripts do not run), then checked again on the server. The original is kept unchanged and private."}
        </p>
      </div>

      {result && !result.ok ? (
        <div
          role="alert"
          className="space-y-2 rounded border border-danger p-3 text-danger"
          data-testid="import-error"
        >
          <p>{result.error}</p>
        </div>
      ) : null}

      {result && result.ok ? (
        <section
          aria-labelledby={`report-${mode}`}
          className="space-y-3 rounded border border-parchment p-4"
          data-testid="import-result"
        >
          <h2 id={`report-${mode}`} className="font-semibold">
            Found {result.stats.pages} page{result.stats.pages === 1 ? "" : "s"}
          </h2>
          {result.rules.length > 1 && file ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`rule-${mode}`} className="text-sm font-medium">
                How pages were found
              </label>
              <select
                id={`rule-${mode}`}
                value={result.rule}
                onChange={(event) =>
                  convert(file.text, file.format, event.target.value as PageRule)
                }
                className="w-fit rounded border border-parchment p-1 text-sm"
              >
                {result.rules.map((rule) => (
                  <option key={rule} value={rule}>
                    {RULE_LABELS[rule]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-sm">Pages found by: {RULE_LABELS[result.rule]}</p>
          )}
          <ReportList items={result.report} />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={adminStyles.small}
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((i) => i - 1)}
              >
                Previous page
              </button>
              <span className="text-sm" aria-live="polite">
                Page {pageIndex + 1} of {result.pages.length}
              </span>
              <button
                type="button"
                className={adminStyles.small}
                disabled={pageIndex >= result.pages.length - 1}
                onClick={() => setPageIndex((i) => i + 1)}
              >
                Next page
              </button>
            </div>
            <div className="max-w-xl border border-parchment">
              <MangaPage
                key={`${result.rule}-${pageIndex}`}
                page={result.pages[pageIndex]!}
                style={result.style}
                scope={`check-${mode}`}
                fontClass={fontClass}
                label={`Converted page ${pageIndex + 1} of ${result.pages.length}`}
              />
            </div>
          </div>
          {mode === "import" ? (
            <button
              type="button"
              className={adminStyles.primary}
              disabled={working}
              onClick={() => void importPages()}
            >
              Import {result.pages.length} page{result.pages.length === 1 ? "" : "s"} into this
              chapter
            </button>
          ) : null}
        </section>
      ) : null}

      {result ? (
        <details className="text-sm">
          <summary className="cursor-pointer">
            Technical report (no text of the work; safe to share)
          </summary>
          <pre
            data-testid="import-report"
            className="mt-2 max-h-96 overflow-auto rounded border border-parchment p-2 text-xs whitespace-pre-wrap"
          >
            {technical}
          </pre>
        </details>
      ) : null}

      {phase.kind === "working" ? (
        <div role="status" className="space-y-1 text-sm">
          <p>{phase.message}</p>
          <progress max={phase.total} value={phase.done} className="w-64" />
        </div>
      ) : null}
      {phase.kind === "done" ? (
        <p role="status" className="text-sm font-medium" data-testid="import-done">
          {phase.message}
        </p>
      ) : null}
      {phase.kind === "failed" ? (
        <p role="alert" className="text-sm text-danger" data-testid="import-failed">
          {phase.message}
        </p>
      ) : null}
    </div>
  );
}
