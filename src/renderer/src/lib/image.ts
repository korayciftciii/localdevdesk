/** Görseli ortadan kare kırpıp küçültür. */
export async function squareImage(file: File, size: number, type: 'image/jpeg' | 'image/png'): Promise<string> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL(type, 0.9)
}

/** Görseli en boy oranını koruyarak en fazla "max" piksele küçültür. */
export async function fitImage(file: Blob, max: number): Promise<{ src: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return { src: canvas.toDataURL('image/webp', 0.9), width: canvas.width, height: canvas.height }
}
