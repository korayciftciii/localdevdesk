/** Görseli ortadan kare kırpıp küçültür. */
export async function squareImage(file: File, size: number, type: 'image/jpeg' | 'image/png'): Promise<string> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL(type, 0.9)
}
