// Bind MEDIA_BUCKET to the private R2 bucket. Only this application's media
// namespace is exposed; backup and other project objects are never served.
export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    let key;
    try { key = decodeURIComponent(new URL(request.url).pathname.slice(1)); }
    catch { return new Response("Not found", { status: 404 }); }
    const parts = key.split("/");
    if (parts.length < 4 || parts[0] !== "storra-media" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1]) ||
        parts.some((part) => !part || part === "." || part === ".." || /[\\\x00-\x1f]/.test(part))) {
      return new Response("Not found", { status: 404 });
    }
    const object = request.method === "HEAD" ? await env.MEDIA_BUCKET.head(key) : await env.MEDIA_BUCKET.get(key);
    if (!object || !/^image\/(webp|svg\+xml)$/i.test(object.httpMetadata?.contentType || "")) {
      return new Response("Not found", { status: 404 });
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("x-content-type-options", "nosniff");
    headers.set("content-security-policy", "default-src 'none'; sandbox");
    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  },
};
