import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PositionResult } from "./group";

// Standard PDF fonts only cover Latin-1; anything else is replaced so a name can never break the export.
const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "?");

export async function resultsPdf(electionName: string, status: string, positions: PositionResult[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 48;
  let page = doc.addPage([W, H]);
  let y = H - M;
  const ensure = (need: number) => { if (y - need < M) { page = doc.addPage([W, H]); y = H - M; } };
  const text = (t: string, x: number, size: number, f = font, color = rgb(0.09, 0.14, 0.24)) => page.drawText(safe(t), { x, y, size, font: f, color });

  text(electionName, M, 18, bold); y -= 22;
  text(`Status: ${status.replace(/_/g, " ")}   ·   Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, M, 9, font, rgb(0.33, 0.38, 0.48)); y -= 26;

  for (const p of positions) {
    ensure(40 + p.candidates.length * 16);
    text(p.name, M, 13, bold); y -= 16;
    text(`Total votes recorded: ${p.totalVotes}${p.needsReview ? "   ·   TIE NOT YET RESOLVED" : ""}`, M, 9, font, rgb(0.33, 0.38, 0.48)); y -= 16;
    for (const c of p.candidates) {
      ensure(16);
      text(String(c.rank), M, 10); text(c.name + (c.house ? ` (${c.house})` : ""), M + 28, 10, c.winner ? bold : font);
      text(c.className, M + 300, 10); text(String(c.votes), M + 400, 10);
      text(c.winner ? "Winner" : c.tied ? "Tie" : "", M + 440, 10, bold);
      y -= 15;
    }
    y -= 12;
  }
  ensure(20);
  text("Counts come from the election database. This report does not show who voted for whom.", M, 8, font, rgb(0.33, 0.38, 0.48));
  return doc.save();
}
