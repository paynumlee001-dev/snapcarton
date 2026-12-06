export interface PreparedImage {
  dataUrl: string
  width: number
  height: number
  name: string
  approxBytes: number
}

export type ImageErrorCode = 'unsupported' | 'too_large' | 'decode'

export class ImageError extends Error {
  readonly code: ImageErrorCode

  constructor(code: ImageErrorCode) {
    super(code)
    this.name = 'ImageError'
    this.code = code
  }
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const MAX_EDGE = 1600
const JPEG_QUALITY = 0.9

const ACCEPTED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

export function isAcceptedType(type: string): boolean {
  if (!type) return true // some pickers hand over an empty type; let the decoder decide
  return ACCEPTED.includes(type.toLowerCase())
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      }
    } catch {
      /* fall through to <img> decoding */
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new ImageError('decode'))
      element.src = url
    })
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      cleanup: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error instanceof ImageError ? error : new ImageError('decode')
  }
}

/**
 * Downscales a photo to at most 1600px on the long edge and re-encodes it as
 * JPEG, which keeps the serverless payload well under Vercel's body limit.
 */
export async function prepareImage(file: File, maxEdge = MAX_EDGE): Promise<PreparedImage> {
  if (!isAcceptedType(file.type)) throw new ImageError('unsupported')
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError('too_large')

  const { source, width, height, cleanup } = await decode(file)
  try {
    if (!width || !height) throw new ImageError('decode')
    const scale = Math.min(1, maxEdge / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const context = canvas.getContext('2d')
    if (!context) throw new ImageError('decode')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, targetWidth, targetHeight)
    context.drawImage(source, 0, 0, targetWidth, targetHeight)

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
    if (!dataUrl.startsWith('data:image/')) throw new ImageError('decode')

    return {
      dataUrl,
      width: targetWidth,
      height: targetHeight,
      name: file.name || 'photo.jpg',
      approxBytes: Math.round((dataUrl.length * 3) / 4),
    }
  } finally {
    cleanup()
  }
}
