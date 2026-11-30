// Packs the ground's pictures into one coded file, read back by unpackImages() in src/scene/pack.ts (which says why).
// usage: node scripts/pack-ground.mjs public/assets/models/ground.bin COLOUR.jpg NORMAL.jpg
//
// The pictures were made from the CGTrader texture set (textures.rar: text_Albedo, text_AO, text_Normal, 4096 px):
// the colour at 1024 px with the ambient occlusion folded in at half strength (JPEG quality 80), the normal map at
// 512 px (JPEG quality 88). Keep them out of public/: only the packed file goes on the site.
import { readFileSync, writeFileSync } from 'node:fs'

const [out, ...files] = process.argv.slice(2)
if (!out || files.length === 0) throw new Error('usage: node scripts/pack-ground.mjs OUT.bin PICTURE.jpg ...')
const parts = files.map((f) => readFileSync(f))
const head = Buffer.alloc(8 + 4 * parts.length)
head.writeUInt32LE(0x3130474b, 0) // 'KG01'
head.writeUInt32LE(parts.length, 4)
parts.forEach((p, i) => head.writeUInt32LE(p.length, 8 + 4 * i))
const b = new Uint8Array(Buffer.concat([head, ...parts]))
let s = 0x6b617369 // the same keystream as codeBytes() in src/scene/pack.ts
for (let i = 0; i < b.length; i += 4) {
  s ^= s << 13
  s ^= s >>> 17
  s ^= s << 5
  for (let k = 0; k < 4 && i + k < b.length; k++) b[i + k] ^= (s >>> (k * 8)) & 255
}
writeFileSync(out, b)
console.log(out, b.length, 'bytes,', parts.length, 'pictures')
