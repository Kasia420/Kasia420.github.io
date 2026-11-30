/**
 * Pictures packed into one coded file and unpacked in memory. The ground's scanned texture (CGTrader, Royalty Free) may
 * be used in a 3D scene only if visitors cannot simply download it (licence 21A.3), so it is not served as a picture:
 * scripts/pack-ground.mjs packs the JPEGs into one .bin scrambled with this keystream, and the page unscrambles it here,
 * cuts it back into pictures and decodes them, never writing them anywhere a visitor could save them from.
 */
const MAGIC = 0x3130474b // 'KG01', little-endian

/** Scrambles or unscrambles (the same operation) the bytes in place with a fixed xorshift32 keystream. */
export function codeBytes<T extends Uint8Array>(b: T): T {
  let s = 0x6b617369
  for (let i = 0; i < b.length; i += 4) {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    for (let k = 0; k < 4 && i + k < b.length; k++) b[i + k] ^= (s >>> (k * 8)) & 255
  }
  return b
}

/** Fetches a packed file and gives back its pictures, decoded, in the order they were packed. */
export async function unpackImages(url: string): Promise<HTMLImageElement[]> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const b = codeBytes(new Uint8Array(await res.arrayBuffer()))
  const v = new DataView(b.buffer)
  if (v.getUint32(0, true) !== MAGIC) throw new Error(`${url}: not a packed file`)
  const n = v.getUint32(4, true)
  let at = 8 + 4 * n
  const out: HTMLImageElement[] = []
  for (let i = 0; i < n; i++) {
    const len = v.getUint32(8 + 4 * i, true)
    const src = URL.createObjectURL(new Blob([b.subarray(at, at + len)], { type: 'image/jpeg' }))
    at += len
    const img = new Image()
    img.src = src
    try {
      await img.decode()
    } finally {
      URL.revokeObjectURL(src) // decoded: the address goes at once
    }
    out.push(img)
  }
  return out
}
