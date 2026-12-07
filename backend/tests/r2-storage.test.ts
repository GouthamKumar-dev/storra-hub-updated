import assert from "node:assert/strict";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";

Object.assign(process.env, {
  NODE_ENV: "test", MONGO_URL: "mongodb://localhost/test", JWT_SECRET: "test",
  STORAGE_PROVIDER: "r2", R2_ACCOUNT_ID: "test-account", R2_ACCESS_KEY_ID: "test-key",
  R2_SECRET_ACCESS_KEY: "test-secret", R2_BUCKET_NAME: "test-bucket",
  R2_PUBLIC_DOMAIN: "https://media.example.com/assets", CLOUDINARY_CLOUD_NAME: "test-cloud",
  R2_MEDIA_PREFIX: "storra-media/test-store",
});
delete process.env.ENV_FILE;

async function main() {
  const calls: any[] = [];
  (S3Client.prototype as any).send = async (command: any) => { calls.push(command); return {}; };
  const { uploadImage, deleteImage, isManagedImageUrl } = await import("../src/config/storage");
  const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
  const url = await uploadImage(image, "products/SKU 1");
  assert.match(url, /^https:\/\/media\.example\.com\/assets\/storra-media\/test-store\/products\/SKU%201\/.+\.webp$/);
  assert.ok(calls[0] instanceof PutObjectCommand);
  assert.equal(calls[0].input.ContentType, "image/webp");
  assert.equal((await sharp(calls[0].input.Body).metadata()).format, "webp");
  assert.ok(isManagedImageUrl(url));
  await deleteImage(url);
  assert.ok(calls[1] instanceof DeleteObjectCommand);
  assert.equal(calls[1].input.Key, decodeURIComponent(new URL(url).pathname.slice("/assets/".length)));
  await deleteImage("https://other.example.com/assets/products/file.webp");
  await deleteImage("https://media.example.com/assets-evil/products/file.webp");
  await deleteImage("https://media.example.com/assets/backups/test-store/backup.gz");
  await deleteImage("https://media.example.com/assets/storra-media/another-store/products/file.webp");
  await deleteImage("https://res.cloudinary.com/other/image/upload/v123/foo.jpg");
  assert.equal(calls.length, 2);
  assert.ok(isManagedImageUrl("https://res.cloudinary.com/test-cloud/image/upload/f_auto,q_auto/v123/products/item.jpg"));
  assert.equal(isManagedImageUrl("https://res.cloudinary.com.evil.example/test-cloud/image/upload/v123/a.jpg"), false);
  await assert.rejects(() => uploadImage(image, "../other"), /Invalid image folder/);
  console.log("R2 storage tests passed");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
