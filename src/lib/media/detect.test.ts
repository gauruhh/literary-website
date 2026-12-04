import { describe, expect, it } from "vitest";
import { buildPdf, photoLike } from "../../../tests/support/media-fixtures";
import { detectFileType } from "./detect";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("detectFileType: by content, never by name or declared type", () => {
  it("recognises the accepted formats", async () => {
    expect(detectFileType(await photoLike(8, 8, "jpeg"))).toEqual({ ok: true, mime: "image/jpeg" });
    expect(detectFileType(await photoLike(8, 8, "png"))).toEqual({ ok: true, mime: "image/png" });
    expect(detectFileType(await photoLike(8, 8, "webp"))).toEqual({ ok: true, mime: "image/webp" });
    expect(detectFileType(await photoLike(8, 8, "avif"))).toEqual({ ok: true, mime: "image/avif" });
    expect(detectFileType(buildPdf())).toEqual({ ok: true, mime: "application/pdf" });
  });

  it("refuses HTML and SVG, including when disguised", () => {
    expect(detectFileType(bytes("<!DOCTYPE html><html><script>x</script>"))).toEqual({
      ok: false,
      looksLike: "html",
    });
    expect(detectFileType(bytes("﻿  <script>alert(1)</script>"))).toEqual({
      ok: false,
      looksLike: "html",
    });
    expect(
      detectFileType(bytes('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg">')),
    ).toEqual({
      ok: false,
      looksLike: "svg",
    });
    // HTML saved as "photo.png" (the name and the declared type are never looked at).
    expect(detectFileType(bytes("<html><body onload=alert(1)>"))).toMatchObject({ ok: false });
  });

  it("refuses other formats", () => {
    expect(detectFileType(bytes("GIF89a......"))).toEqual({ ok: false, looksLike: "gif" });
    expect(detectFileType(bytes("PK\u0003\u0004 zip"))).toEqual({ ok: false, looksLike: "zip" });
    expect(detectFileType(bytes("BM.."))).toEqual({ ok: false, looksLike: "bmp" });
    const heic = new Uint8Array(24);
    heic.set([0, 0, 0, 24], 0);
    heic.set(bytes("ftypheic"), 4);
    expect(detectFileType(heic)).toEqual({ ok: false, looksLike: "heic" });
    expect(detectFileType(new Uint8Array(0))).toEqual({ ok: false, looksLike: "unknown" });
    expect(detectFileType(bytes("just text"))).toEqual({ ok: false, looksLike: "unknown" });
  });

  it("accepts a PDF header only at the very start", () => {
    expect(detectFileType(bytes("junk%PDF-1.7"))).toMatchObject({ ok: false });
  });
});
