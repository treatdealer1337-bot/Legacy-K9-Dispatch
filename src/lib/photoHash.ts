/** Difference hash (dHash) — 64-bit perceptual fingerprint for near-duplicate detection. */

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not decode image'))
    }
    img.src = url
  })
}

function toGray(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): Float32Array {
  const { data } = ctx.getImageData(0, 0, width, height)
  const gray = new Float32Array(width * height)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
  }
  return gray
}

/** 16-char hex dHash (64 bits). Nearby poses / framing usually land within Hamming ≤ 8. */
export async function computeDHash(file: Blob): Promise<string> {
  const img = await loadImage(file)
  const canvas = document.createElement('canvas')
  canvas.width = 9
  canvas.height = 8
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(img, 0, 0, 9, 8)
  const gray = toGray(ctx, 9, 8)

  let bits = 0n
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = gray[y * 9 + x]
      const right = gray[y * 9 + x + 1]
      bits = (bits << 1n) | (left > right ? 1n : 0n)
    }
  }
  return bits.toString(16).padStart(16, '0')
}

export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buf)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function hammingHex64(a: string, b: string): number {
  if (!a || !b || a.length < 16 || b.length < 16) return 64
  const x = BigInt(`0x${a.slice(0, 16)}`) ^ BigInt(`0x${b.slice(0, 16)}`)
  let n = 0
  let v = x
  while (v > 0n) {
    n += Number(v & 1n)
    v >>= 1n
  }
  return n
}

export async function probeImageSize(
  file: Blob,
): Promise<{ width: number; height: number }> {
  const img = await loadImage(file)
  return { width: img.naturalWidth, height: img.naturalHeight }
}
