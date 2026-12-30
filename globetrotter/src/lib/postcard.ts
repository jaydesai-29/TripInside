import type { DestinationTemplate } from "../types";

/**
 * Generates and downloads a real 1200×760 PNG digital travel postcard on HTML5 Canvas.
 */
export function downloadDestinationPostcard(dest: DestinationTemplate, travelerName = "Traveler") {
  const w = 1200;
  const h = 760;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Frame
  ctx.fillStyle = "#FAF8F5";
  ctx.fillRect(0, 0, w, h);

  // Inner scenic card
  const grad = ctx.createLinearGradient(48, 48, w - 48, h - 180);
  grad.addColorStop(0, "#0F1D2B");
  grad.addColorStop(0.55, "#0B6E99");
  grad.addColorStop(1, "#D97706");
  ctx.fillStyle = grad;
  ctx.fillRect(48, 48, w - 96, h - 220);

  // Subtle decorative compass arcs
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w - 220, 260, 170, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - 220, 260, 220, 0, Math.PI * 2);
  ctx.stroke();

  // Badge top-left
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(92, 92, 230, 38);
  ctx.fillStyle = "#FEF3C7";
  ctx.font = "700 15px Inter, system-ui, sans-serif";
  ctx.fillText(`TRIPINSIDE ATLAS • ${dest.region.toUpperCase()}`, 108, 117);

  // Main title
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 84px Plus Jakarta Sans, Inter, system-ui, sans-serif";
  ctx.fillText(dest.name, 92, 340);

  ctx.fillStyle = "rgba(241,245,249,0.92)";
  ctx.font = "600 30px Inter, system-ui, sans-serif";
  ctx.fillText(`${dest.country}  •  Best Season: ${dest.bestSeason}`, 92, 396);

  ctx.fillStyle = "rgba(226,232,240,0.9)";
  ctx.font = "400 22px Inter, system-ui, sans-serif";
  ctx.fillText(dest.tagline.slice(0, 74), 92, 448);

  // Postage stamp seal (bottom-right)
  ctx.strokeStyle = "#0B6E99";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(w - 220, h - 148, 164, 96);
  ctx.setLineDash([]);
  ctx.fillStyle = "#0B6E99";
  ctx.font = "700 14px Inter, system-ui, sans-serif";
  ctx.fillText("DIGITAL STAMP", w - 198, h - 108);
  ctx.font = "600 13px monospace";
  ctx.fillText(`${dest.lat.toFixed(2)}°N ${dest.lng.toFixed(2)}°E`, w - 208, h - 80);

  // Footer postcard text
  ctx.fillStyle = "#0F1D2B";
  ctx.font = "700 22px Plus Jakarta Sans, Inter, system-ui, sans-serif";
  ctx.fillText(`Wish you were here — ${travelerName}`, 64, h - 102);
  ctx.fillStyle = "#4B6075";
  ctx.font = "500 15px Inter, system-ui, sans-serif";
  ctx.fillText(`Generated on TripInside • Ideal Stay: ${dest.suggestedDays} days • ${new Date().toLocaleDateString()}`, 64, h - 72);

  const link = document.createElement("a");
  link.download = `tripinside-postcard-${dest.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
