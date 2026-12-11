import type { ImageStorage } from "@/core/ports/image-storage";
import { UPLOAD_NAME_PATTERN, UPLOAD_PATH } from "@/core/schema/image.schema";
import { MAX_UPLOAD_BYTES } from "@/core/service/image-upload.service";

export type SupabaseStorageConfig = {
  url: string;
  /** A secret (service role) key: the bucket is private, so only the server can read and write it. */
  secretKey: string;
  bucket: string;
};

type StorageError = { statusCode?: string; error?: string; message?: string };

// Stores photos in a private Supabase Storage bucket through its REST API.
// The app keeps serving them at /api/uploads/<name>, so stored URLs don't depend on where the bytes live.
export class SupabaseImageStorage implements ImageStorage {
  private readonly baseUrl: string;

  constructor(
    private readonly config: SupabaseStorageConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.baseUrl = `${config.url.replace(/\/+$/, "")}/storage/v1`;
  }

  async save(name: string, data: Buffer, contentType: string) {
    if (!UPLOAD_NAME_PATTERN.test(name)) throw new Error(`Invalid upload name: ${name}`);

    let response = await this.upload(name, data, contentType);
    if (!response.ok) {
      const error = await readError(response);
      if (!isBucketMissing(response, error)) throw storageError("upload", response, error);
      await this.createBucket();
      response = await this.upload(name, data, contentType);
      if (!response.ok) throw storageError("upload", response, await readError(response));
    }
    return `${UPLOAD_PATH}${name}`;
  }

  async read(name: string) {
    if (!UPLOAD_NAME_PATTERN.test(name)) return null;
    const response = await this.request(`/object/${this.config.bucket}/${name}`, { method: "GET" });
    if (response.ok) return Buffer.from(await response.arrayBuffer());

    const error = await readError(response);
    if (isNotFound(response, error)) return null;
    throw storageError("read", response, error);
  }

  private upload(name: string, data: Buffer, contentType: string) {
    return this.request(`/object/${this.config.bucket}/${name}`, {
      method: "POST",
      // x-upsert false: names are random, so never overwrite an existing photo.
      headers: { "Content-Type": contentType, "x-upsert": "false", "Cache-Control": "max-age=31536000" },
      body: new Uint8Array(data),
    });
  }

  // First upload on a new project: make the private bucket instead of asking for a manual setup step.
  private async createBucket() {
    const response = await this.request("/bucket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: this.config.bucket,
        name: this.config.bucket,
        public: false,
        file_size_limit: MAX_UPLOAD_BYTES,
        allowed_mime_types: ["image/webp"],
      }),
    });
    if (response.ok) return;
    const error = await readError(response);
    // Another request may have created it a moment ago.
    if (response.status === 409 || error.statusCode === "409") return;
    throw storageError("create bucket", response, error);
  }

  private request(path: string, init: RequestInit) {
    return this.fetchFn(`${this.baseUrl}${path}`, {
      ...init,
      cache: "no-store",
      headers: { ...init.headers, ...authHeaders(this.config.secretKey) },
    });
  }
}

// New secret keys (sb_secret_...) go on the apikey header only; legacy service_role JWTs also need Authorization.
function authHeaders(key: string): Record<string, string> {
  const isJwt = key.split(".").length === 3;
  return isJwt ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}

async function readError(response: Response): Promise<StorageError> {
  try {
    return (await response.json()) as StorageError;
  } catch {
    return {};
  }
}

// Supabase Storage reports some errors as HTTP 400 with the real status in the body.
function isNotFound(response: Response, error: StorageError) {
  return response.status === 404 || error.statusCode === "404" || /not.?found/i.test(`${error.error} ${error.message}`);
}

function isBucketMissing(response: Response, error: StorageError) {
  return isNotFound(response, error) && /bucket not found/i.test(`${error.error} ${error.message}`);
}

function storageError(action: string, response: Response, error: StorageError) {
  return new Error(
    `Supabase Storage ${action} failed: HTTP ${response.status} ${error.statusCode ?? ""} ${error.message ?? error.error ?? ""}`.trim(),
  );
}
