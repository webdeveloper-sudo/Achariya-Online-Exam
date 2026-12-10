// Makes the PNG copies of the logo for places that cannot show AVIF
// (browser tab icon, phone icon, link previews, PDFs).
// Run after replacing public/images/Achariya-Logo-01-scaled.avif:
//   node scripts/build-logo.mjs
import sharp from "sharp";

const SOURCE = "public/images/Achariya-Logo-01-scaled.avif";
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const logo = await sharp(SOURCE).trim().toColourspace("srgb").png().toBuffer();

const square = (size, file) =>
  sharp(logo).resize(size, size, { fit: "contain", background: clear }).png({ palette: true }).toFile(file);

await square(256, "src/app/icon.png");
await sharp(logo).resize(180, 180, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).png().toFile("src/app/apple-icon.png");
await square(680, "public/images/logo-pdf.png");

const mark = await sharp(logo).resize(550, 550, { fit: "inside" }).toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#ffffff" } })
  .composite([{ input: mark, gravity: "centre" }])
  .png()
  .toFile("public/images/logo-share.png");
