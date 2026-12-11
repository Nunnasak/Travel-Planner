import { describe, expect, it } from "vitest";
import { LocalImageStorage } from "@/infrastructure/storage/local-image-storage";
import { SupabaseImageStorage } from "@/infrastructure/storage/supabase-image-storage";
import { createImageStorage, UnconfiguredImageStorage } from "@/infrastructure/storage/create-image-storage";

const NAME = `${"ab".repeat(16)}.webp`;
const config = { url: "https://project.supabase.co/", secretKey: "sb_secret_test", bucket: "uploads" };

type Call = { url: string; init: RequestInit };

// A fake Supabase Storage: keeps objects in a Map and answers the way the real API does.
function fakeSupabase(options: { bucketExists?: boolean; failWith?: number } = {}) {
  const objects = new Map<string, Buffer>();
  let bucketExists = options.bucketExists ?? true;
  const calls: Call[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const fetchFn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (options.failWith) return json(options.failWith, { statusCode: String(options.failWith), message: "boom" });
    const path = url.replace("https://project.supabase.co/storage/v1", "");

    if (path === "/bucket" && init.method === "POST") {
      bucketExists = true;
      return json(200, { name: "uploads" });
    }
    const upload = path.match(/^\/object\/uploads\/(.+)$/);
    if (upload && init.method === "POST") {
      if (!bucketExists) return json(400, { statusCode: "404", error: "Bucket not found", message: "Bucket not found" });
      if (objects.has(upload[1])) return json(400, { statusCode: "409", error: "Duplicate", message: "exists" });
      objects.set(upload[1], Buffer.from(init.body as Uint8Array));
      return json(200, { Key: `uploads/${upload[1]}` });
    }
    const read = path.match(/^\/object\/uploads\/(.+)$/);
    if (read && init.method === "GET") {
      const data = objects.get(read[1]);
      if (!data) return json(400, { statusCode: "404", error: "not_found", message: "Object not found" });
      return new Response(new Uint8Array(data), { status: 200 });
    }
    return json(404, { message: "unexpected request" });
  }) as typeof fetch;

  return { fetchFn, calls, objects };
}

describe("SupabaseImageStorage", () => {
  it("uploads to the private bucket with the secret key and returns the app's own URL", async () => {
    const supabase = fakeSupabase();
    const storage = new SupabaseImageStorage(config, supabase.fetchFn);

    const url = await storage.save(NAME, Buffer.from("webp bytes"), "image/webp");

    expect(url).toBe(`/api/uploads/${NAME}`);
    const [call] = supabase.calls;
    expect(call.url).toBe(`https://project.supabase.co/storage/v1/object/uploads/${NAME}`);
    expect(call.init.headers).toEqual({
      apikey: "sb_secret_test",
      "Content-Type": "image/webp",
      "x-upsert": "false",
      "Cache-Control": "max-age=31536000",
    });
  });

  it("also sends a legacy service_role JWT as a bearer token", async () => {
    const supabase = fakeSupabase();
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig";
    const storage = new SupabaseImageStorage({ ...config, secretKey: jwt }, supabase.fetchFn);

    await storage.read(NAME);

    expect(supabase.calls[0].init.headers).toEqual({ apikey: jwt, Authorization: `Bearer ${jwt}` });
  });

  it("reads back what it saved", async () => {
    const storage = new SupabaseImageStorage(config, fakeSupabase().fetchFn);
    await storage.save(NAME, Buffer.from("webp bytes"), "image/webp");

    await expect(storage.read(NAME)).resolves.toEqual(Buffer.from("webp bytes"));
  });

  it("returns null for a photo that isn't there", async () => {
    const storage = new SupabaseImageStorage(config, fakeSupabase().fetchFn);

    await expect(storage.read(NAME)).resolves.toBeNull();
  });

  it("creates the bucket on the first upload when it's missing", async () => {
    const supabase = fakeSupabase({ bucketExists: false });
    const storage = new SupabaseImageStorage(config, supabase.fetchFn);

    await storage.save(NAME, Buffer.from("webp bytes"), "image/webp");

    const bucketCall = supabase.calls.find((call) => call.url.endsWith("/bucket"));
    expect(JSON.parse(String(bucketCall?.init.body))).toMatchObject({ id: "uploads", public: false });
    expect(supabase.objects.has(NAME)).toBe(true);
  });

  it("never overwrites an existing photo", async () => {
    const storage = new SupabaseImageStorage(config, fakeSupabase().fetchFn);
    await storage.save(NAME, Buffer.from("first"), "image/webp");

    await expect(storage.save(NAME, Buffer.from("second"), "image/webp")).rejects.toThrow(/409/);
    await expect(storage.read(NAME)).resolves.toEqual(Buffer.from("first"));
  });

  it("throws when Supabase is down instead of pretending the photo is missing", async () => {
    const storage = new SupabaseImageStorage(config, fakeSupabase({ failWith: 503 }).fetchFn);

    await expect(storage.read(NAME)).rejects.toThrow(/503/);
    await expect(storage.save(NAME, Buffer.from("x"), "image/webp")).rejects.toThrow(/503/);
  });

  it.each(["../package.json", "abc.webp", "a".repeat(32) + ".png"])("refuses the name %s without a request", async (name) => {
    const supabase = fakeSupabase();
    const storage = new SupabaseImageStorage(config, supabase.fetchFn);

    await expect(storage.read(name)).resolves.toBeNull();
    await expect(storage.save(name, Buffer.from("x"), "image/webp")).rejects.toThrow(/Invalid upload name/);
    expect(supabase.calls).toEqual([]);
  });
});

describe("createImageStorage", () => {
  it("uses Supabase when its URL and secret key are set", () => {
    const env = { SUPABASE_URL: "https://project.supabase.co", SUPABASE_SECRET_KEY: "key", VERCEL: "1" };
    expect(createImageStorage(env)).toBeInstanceOf(SupabaseImageStorage);
  });

  it("accepts the service_role key name too", () => {
    const env = { SUPABASE_URL: "https://project.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "key" };
    expect(createImageStorage(env)).toBeInstanceOf(SupabaseImageStorage);
  });

  it("uses local disk in development and Docker", () => {
    expect(createImageStorage({ UPLOAD_DIR: "uploads" })).toBeInstanceOf(LocalImageStorage);
  });

  it("refuses to write to Vercel's disk when Supabase isn't configured", async () => {
    const storage = createImageStorage({ VERCEL: "1" });
    expect(storage).toBeInstanceOf(UnconfiguredImageStorage);
    await expect(storage.save(NAME, Buffer.from("x"), "image/webp")).rejects.toThrow(/SUPABASE_URL/);
  });
});
