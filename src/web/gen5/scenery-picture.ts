// The picture on a tile of the sceneries' panel (#273): the core's own PNG, shown through CSS. The
// top screen is the upper left 256 x 192 of it in every layout of the screens, so the PNG is as wide
// as it is and no canvas reads it. The address of a picture that goes is released.
const TOP_WIDTH = 256
/** Where a PNG holds its width: the first field of its IHDR chunk. */
const WIDTH_AT = 16

function widthOf(png: Uint8Array): number {
  if (png.length < WIDTH_AT + 4) return TOP_WIDTH
  return new DataView(png.buffer, png.byteOffset).getUint32(WIDTH_AT)
}

/** What a tile's picture part takes. */
interface Surface {
  readonly style: { backgroundImage: string; backgroundSize: string }
  readonly classList: { toggle(name: string, on: boolean): unknown }
}

/** Shows on `surface` what the returned call is given, and nothing for no picture. */
export function pictureOn(surface: Surface): (png: Uint8Array | undefined) => void {
  let shown: Uint8Array | undefined
  let address: string | undefined
  return (png) => {
    if (png === shown) return
    if (address !== undefined) URL.revokeObjectURL(address)
    shown = png
    address = png && URL.createObjectURL(new Blob([png.slice()], { type: 'image/png' }))
    surface.classList.toggle('sceneries-empty', address === undefined)
    surface.style.backgroundImage = address === undefined ? '' : `url("${address}")`
    surface.style.backgroundSize =
      png === undefined ? '' : `${String((widthOf(png) / TOP_WIDTH) * 100)}% auto`
  }
}
