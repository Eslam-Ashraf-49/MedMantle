import type { PhotoStore } from '../application/ports'
import { check } from '../clinic'
export class R2Photos implements PhotoStore {
  constructor(private bucket?: R2Bucket) {}
  async put(photoKey: string, file: File) {
    const bucket = this.bucket
    check(
      bucket && file && file.size > 0 && file.size <= 3 * 1024 * 1024,
      'ارفع صورة JPG أو PNG بحد أقصى 3 ميجابايت',
    )
    const bytes = new Uint8Array(await file.arrayBuffer())
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    check(
      jpg || [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b),
      'ملف الصورة غير صالح',
    )
    await bucket.put(photoKey, bytes, {
      httpMetadata: { contentType: jpg ? 'image/jpeg' : 'image/png' },
    })
  }
  async get(key: string) {
    const asset = await this.bucket?.get(key)
    check(asset, 'الصورة غير موجودة', 404)
    return {
      body: asset.body as unknown as ReadableStream,
      contentType: asset.httpMetadata?.contentType || 'application/octet-stream',
    }
  }
  async remove(key: string) {
    await this.bucket?.delete(key)
  }
}
