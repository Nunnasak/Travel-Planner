import type { ImageStorage } from "@/core/ports/image-storage";
import { LocalImageStorage } from "./local-image-storage";
import { SupabaseImageStorage } from "./supabase-image-storage";

// Vercel's filesystem is read-only and not shared between instances, so photos can't live on disk there.
export class UnconfiguredImageStorage implements ImageStorage {
  async save(): Promise<string> {
    throw new Error("Photo storage isn't configured: set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  }

  async read() {
    return null;
  }
}

type Env = Record<string, string | undefined>;

// Supabase Storage when it's configured, local disk otherwise (development and Docker).
export function createImageStorage(env: Env = process.env): ImageStorage {
  const url = env.SUPABASE_URL;
  const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && secretKey) {
    return new SupabaseImageStorage({ url, secretKey, bucket: env.SUPABASE_STORAGE_BUCKET || "uploads" });
  }
  if (env.VERCEL) return new UnconfiguredImageStorage();
  return new LocalImageStorage(env.UPLOAD_DIR ?? "uploads");
}
