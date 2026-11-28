import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES, processImage, UploadError } from "../lib/uploads/image";
import { assetPath } from "../lib/validation/schemas";

const png = (w = 40, h = 40) => sharp({ create: { width: w, height: h, channels: 3, background: "#16b8a6" } }).png().toBuffer();

describe("processImage", () => {
  it("re-encodes a PNG to WebP and issues a random path in the right folder", async () => {
    const r = await processImage(await png(), "candidate-photo");
    expect((await sharp(r.data).metadata()).format).toBe("webp");
    expect(assetPath.safeParse(r.path).success).toBe(true);
    expect(r.path.startsWith("candidate-photo/")).toBe(true);
  });
  it("strips EXIF metadata such as GPS and copyright", async () => {
    const withExif = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#000" } })
      .jpeg().withExif({ IFD0: { Copyright: "secret-location" } }).toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const out = await processImage(withExif, "candidate-photo");
    expect((await sharp(out.data).metadata()).exif).toBeUndefined();
    expect(out.data.toString("latin1")).not.toContain("secret-location");
  });
  it("downsizes large images but never enlarges small ones", async () => {
    expect((await sharp((await processImage(await png(2000, 1000), "house-logo")).data).metadata()).width).toBe(800);
    expect((await sharp((await processImage(await png(2000, 1000), "election-banner")).data).metadata()).width).toBe(1600);
    expect((await sharp((await processImage(await png(40, 40), "house-logo")).data).metadata()).width).toBe(40);
  });
  it("rejects SVG, GIF, text and garbage regardless of what the filename says", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } }).gif().toBuffer();
    for (const bad of [svg, gif, Buffer.from("hello"), Buffer.from("%PDF-1.4 fake")]) {
      await expect(processImage(bad, "candidate-photo")).rejects.toBeInstanceOf(UploadError);
    }
  });
  it("rejects empty and oversized files", async () => {
    await expect(processImage(Buffer.alloc(0), "house-logo")).rejects.toThrow(/empty/);
    await expect(processImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1), "house-logo")).rejects.toThrow(/2 MB/);
  });
  it("rejects decompression-bomb dimensions", async () => {
    const huge = await sharp({ create: { width: 6000, height: 6000, channels: 3, background: "#fff" } }).png({ compressionLevel: 9 }).toBuffer();
    if (huge.length <= MAX_UPLOAD_BYTES) await expect(processImage(huge, "candidate-photo")).rejects.toBeInstanceOf(UploadError);
  });
});

describe("assetPath", () => {
  it("only accepts paths this server issued", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(assetPath.safeParse(`house-logo/${id}.webp`).success).toBe(true);
    for (const bad of ["https://evil.example/x.webp", `../house-logo/${id}.webp`, `house-logo/${id}.svg`, `other/${id}.webp`, `house-logo/${id}.webp?x=1`]) {
      expect(assetPath.safeParse(bad).success).toBe(false);
    }
  });
});
