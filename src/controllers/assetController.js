import * as service from "../services/assetService.js";

const wrap = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (error) { next(error); }
};

export const list = wrap(async (req, res) => res.json({ success: true, data: await service.listAssets() }));
export const create = wrap(async (req, res) => {
  const data = await service.createAsset({ kind: req.query.kind, name: req.query.name, buffer: Buffer.isBuffer(req.body) ? req.body : null });
  res.status(201).json({ success: true, message: "Picture saved.", data });
});
export const content = wrap(async (req, res) => {
  const { mime, data } = await service.getAssetContent(req.params.id);
  res.set({ "Content-Type": mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
  res.send(Buffer.from(data));
});
export const remove = wrap(async (req, res) => {
  await service.deleteAsset(req.params.id);
  res.json({ success: true, message: "Picture deleted." });
});
