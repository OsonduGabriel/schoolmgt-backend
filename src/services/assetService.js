import { SchoolAsset } from "../models/index.js";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const ASSET_KINDS = ["logo", "crest", "signature", "stamp", "other"];
const SINGLE = new Set(["logo", "crest", "signature", "stamp"]); // one per school; a new upload replaces it

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

// The type is read from the file's first bytes, never from what the client claims.
// SVG is refused on purpose (it can carry scripts).
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.toString("latin1", 0, 4) === "GIF8") return "image/gif";
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

const meta = (a) => ({ id: a.id, kind: a.kind, name: a.name, mime: a.mime, size: a.size, templateId: a.templateId, ref: a.ref, createdAt: a.createdAt });

export async function listAssets() {
  const rows = await SchoolAsset.findAll({ attributes: { exclude: ["data"] }, order: [["createdAt", "ASC"]] });
  return rows.map(meta);
}

export async function createAsset({ kind, name, buffer }, options = {}) {
  if (!ASSET_KINDS.includes(kind)) throw fail(`kind must be one of: ${ASSET_KINDS.join(", ")}.`);
  if (!buffer || !buffer.length) throw fail("No image was sent.");
  if (buffer.length > MAX_IMAGE_BYTES) throw fail("The image is larger than 2 MB.", 413);
  const mime = sniffImage(buffer);
  if (!mime) throw fail("Only PNG, JPEG, GIF or WebP pictures are accepted.");
  if (SINGLE.has(kind)) await SchoolAsset.destroy({ where: { kind, templateId: null }, ...options });
  const asset = await SchoolAsset.create(
    { kind, name: name ? String(name).slice(0, 150) : null, mime, size: buffer.length, data: buffer },
    options
  );
  return meta(asset);
}

export async function getAssetContent(id) {
  const asset = await SchoolAsset.findByPk(id);
  if (!asset) throw fail("Picture not found.", 404);
  return { mime: asset.mime, data: asset.data };
}

export async function deleteAsset(id) {
  const asset = await SchoolAsset.findByPk(id, { attributes: { exclude: ["data"] } });
  if (!asset) throw fail("Picture not found.", 404);
  if (asset.templateId) throw fail("This picture belongs to a card template. Delete or re-import the template instead.");
  await asset.destroy();
}
