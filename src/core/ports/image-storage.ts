export interface ImageStorage {
  /** Stores a new image under `name` and returns the URL to save with the record. */
  save(name: string, data: Buffer, contentType: string): Promise<string>;
  /** Returns the image's bytes, or null when there is no such image. */
  read(name: string): Promise<Buffer | null>;
}
