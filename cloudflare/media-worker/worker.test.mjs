import assert from "node:assert/strict";
import worker from "./worker.mjs";
const calls = [];
const obj = { body: "image", httpMetadata: { contentType: "image/webp" }, httpEtag: '"etag"', writeHttpMetadata(h) { h.set("content-type", "image/webp"); } };
const env = { MEDIA_BUCKET: { async get(key) { calls.push(key); return obj; }, async head(key) { calls.push(key); return obj; } } };
const get = (url, method = "GET") => worker.fetch(new Request(`https://media.test/${url}`, { method }), env);
assert.equal((await get("storra-media/shop/products/a.webp")).status, 200);
assert.equal((await get("storra-media/shop/products/a.webp", "HEAD")).status, 200);
for (const key of ["backups/shop/data.gz", "other-project/image.webp", "storra-media/shop%2F..%2F..%2Fbackups/data.gz", "storra-media/shop/%2e%2e/data.webp"]) {
  assert.equal((await get(key)).status, 404);
}
assert.equal((await get("storra-media/shop/products/a.webp", "PUT")).status, 405);
assert.equal(calls.length, 2);
console.log("Media worker tests passed");

