/** Read a pasted, dropped or chosen picture and shrink it, so it uploads quickly on mobile data. */
const MAX_SIDE = 1280

export async function shrinkPicture(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff' // see-through pictures would turn black as JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The first picture in a paste or drop, if there is one. */
export const pictureIn = (data: DataTransfer | null) => Array.from(data?.files ?? []).find((f) => f.type.startsWith('image/'))
