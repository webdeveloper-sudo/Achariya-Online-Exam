import cloudinary from "@/lib/cloudinary";

export const PAPER_FOLDER = "achariya-online-exam-portal/papers";

/**
 * Signed parameters for a direct browser → Cloudinary upload.
 * Files never pass through our API routes, so there is no request-body limit.
 */
export function signUpload(folder: string, extra: Record<string, string | number> = {}) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Cloudinary is not configured on the server.");
  const timestamp = Math.round(Date.now() / 1000);
  const params = { folder, timestamp, ...extra };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);
  return { cloudName, apiKey, signature, ...params };
}

/** Upload a buffer (TTS audio, generated picture) from the server. */
export function uploadBuffer(buffer: Buffer, resourceType: "image" | "video" | "raw", folder = PAPER_FOLDER): Promise<string> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: resourceType }, (err, res) => (err || !res ? reject(err || new Error("Upload failed")) : resolve(res.secure_url)))
      .end(buffer);
  });
}

/** True if a URL points at this app's Cloudinary account. */
export function isOwnCloudinaryUrl(value: string): boolean {
  try {
    const u = new URL(value);
    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    return u.protocol === "https:" && u.hostname === "res.cloudinary.com" && (!cloud || u.pathname.startsWith(`/${cloud}/`));
  } catch {
    return false;
  }
}

/**
 * Download a file stored in this app's Cloudinary account.
 * Cloudinary blocks public delivery of PDFs on many accounts (it answers 401),
 * so when the public URL is refused we fall back to the signed Admin download API.
 */
export async function fetchOwnAsset(url: string): Promise<Buffer> {
  const pub = await fetch(url);
  if (pub.ok) return Buffer.from(await pub.arrayBuffer());

  const m = new URL(url).pathname.match(/^\/[^/]+\/(image|video|raw)\/([^/]+)\/(?:v\d+\/)?(.+)$/);
  if (!m) throw new Error(`Could not download the file (${pub.status}).`);
  const [, resourceType, type, rest] = m;
  const path = decodeURIComponent(rest);
  // Raw files keep their extension in the public id; images and videos do not.
  let publicId = path;
  let format = "";
  if (resourceType !== "raw") {
    const dot = path.lastIndexOf(".");
    if (dot > path.lastIndexOf("/")) {
      publicId = path.slice(0, dot);
      format = path.slice(dot + 1);
    }
  }
  const signed = cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type,
    expires_at: Math.round(Date.now() / 1000) + 600,
  });
  const res = await fetch(signed);
  if (!res.ok) {
    const why = res.headers.get("x-cld-error") || (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`Could not download the file (${pub.status}, then ${res.status}${why ? `: ${why}` : ""}).`);
  }
  return Buffer.from(await res.arrayBuffer());
}
