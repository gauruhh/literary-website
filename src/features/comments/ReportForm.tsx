"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CommentLabels } from "./CommentThread";
import { NEVER_SERIOUS, REPORT_MAX, type ReportCategory } from "./reports";

type Report = { category: ReportCategory; serious: boolean; reason: string };

/** Reporting a comment; CommentThread fetches it when a reader presses Report. */
export function ReportForm({
  labels,
  pending,
  onSubmit,
  onCancel,
}: {
  labels: CommentLabels;
  pending: boolean;
  onSubmit: (report: Report) => void;
  onCancel: () => void;
}) {
  const [report, setReport] = useState<{ category: ReportCategory | ""; reason: string }>({
    category: "",
    reason: "",
  });
  const [serious, setSerious] = useState(false);
  const id = useId();
  const field = useRef<HTMLSelectElement>(null);
  useEffect(() => field.current?.focus(), []);
  const { category, reason } = report;
  const mayBeSerious = category !== "" && !NEVER_SERIOUS.includes(category);
  const missing = category === "" || (category === "other" && reason.trim() === "");
  return (
    <form
      className="comment-form"
      data-open=""
      data-testid="report-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (category === "" || missing) return;
        onSubmit({ category, serious: serious && mayBeSerious, reason });
      }}
    >
      <label className="comment-form-label" htmlFor={id}>
        {labels.reportReason}
      </label>
      <div className="field-box field-select">
        <select
          ref={field}
          id={id}
          value={category}
          onChange={(event) =>
            setReport({ category: event.target.value as ReportCategory | "", reason })
          }
        >
          <option value="" disabled>
            –
          </option>
          {labels.reportCategories.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {mayBeSerious ? (
        <label className="comment-serious">
          <input
            type="checkbox"
            checked={serious}
            onChange={(event) => setSerious(event.target.checked)}
          />
          <span>{labels.reportSerious}</span>
        </label>
      ) : null}
      <label className="comment-form-label" htmlFor={`${id}-words`}>
        {category === "other" ? labels.reportOther : labels.reportWords}
      </label>
      <textarea
        id={`${id}-words`}
        className="comment-field"
        rows={2}
        maxLength={REPORT_MAX}
        value={reason}
        onChange={(event) => setReport({ category, reason: event.target.value })}
      />
      <div className="comment-buttons">
        <button type="submit" className="button" disabled={pending || missing}>
          {labels.reportSend}
        </button>
        <button type="button" className="button button-quiet" onClick={onCancel}>
          {labels.cancel}
        </button>
      </div>
    </form>
  );
}
