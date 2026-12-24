/* A large copy to look at and a small one for the list and the string. Drawing them again also leaves out
   everything a camera hides in a photo, such as where it was taken. */
export interface Pictures {
  large: Blob
  small: Blob
}
const jpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail()), 'image/jpeg', quality),
  )
function draw(image: HTMLImageElement, width: number, height: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
  const paint = canvas.getContext('2d')!
  paint.fillStyle = '#fff' // a picture may have see-through parts, and a JPEG cannot
  paint.fillRect(0, 0, width, height)
  paint.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
  return canvas
}
export async function shrink(file: File): Promise<Pictures> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: w, naturalHeight: h } = image
    const scale = Math.min(1, 1600 / Math.max(w, h))
    const canvas = draw(
      image,
      Math.max(1, Math.round(w * scale)),
      Math.max(1, Math.round(h * scale)),
    )
    let large = await jpeg(canvas, 0.8)
    if (large.size > 9e5) large = await jpeg(canvas, 0.5)
    return { large, small: await jpeg(draw(image, 300, 300), 0.75) }
  } catch {
    throw Error('This photo could not be opened. Try another one.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
