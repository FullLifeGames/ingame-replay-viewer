// The picture on a tile of the sceneries' panel (#273): its address and the size that shows the top
// screen, with bytes of our own.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { pictureOn } from './scenery-picture.ts'

/** A PNG as far as the tile reads it: the width at its place. */
function png(width: number): Uint8Array {
  const bytes = new Uint8Array(24)
  new DataView(bytes.buffer).setUint32(16, width)
  return bytes
}

function surface() {
  const classes = new Set<string>(['sceneries-empty'])
  return {
    style: { backgroundImage: '', backgroundSize: '' },
    classes,
    classList: {
      toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
    },
  }
}

const released: string[] = []

const stubAddresses = () => {
  let made = 0
  released.length = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${String((made += 1))}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((address) => {
    released.push(address)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the picture on a tile', () => {
  it('shows the top screen of each layout, and releases the address of a picture that goes', () => {
    stubAddresses()
    const tile = surface()
    const show = pictureOn(tile)
    const wide = png(512)
    show(wide)
    show(wide)
    expect(tile.style).toEqual({ backgroundImage: 'url("blob:1")', backgroundSize: '200% auto' })
    expect([...tile.classes]).toEqual([])
    show(png(256))
    expect(tile.style).toEqual({ backgroundImage: 'url("blob:2")', backgroundSize: '100% auto' })
    expect(released).toEqual(['blob:1'])
    show(undefined)
    expect(tile.style).toEqual({ backgroundImage: '', backgroundSize: '' })
    expect([...tile.classes]).toEqual(['sceneries-empty'])
    expect(released).toEqual(['blob:1', 'blob:2'])
  })

  it('takes a picture too short to say its width for one of the top screen', () => {
    stubAddresses()
    const tile = surface()
    pictureOn(tile)(new Uint8Array(8))
    expect(tile.style.backgroundSize).toBe('100% auto')
  })
})
