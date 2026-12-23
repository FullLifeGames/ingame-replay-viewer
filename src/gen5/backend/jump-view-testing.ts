// The screen's part of the model client (jump-client-testing.ts, #223): the sprite and the HP box
// at each battle position, by pokebw2's src/battle/btlv_scu.c, btlv_core.c and
// graphic/btlv_mcss.c. BtlvMcss_Remove checks for no sprite, so a sprite taken where none stands
// throws here, as does one added over another, which the game would keep twice.
import type { ModelMon } from './jump-mon-testing.ts'

/** A Pokémon's sprite: whose it is, whose looks it has, its doll and whether it is out of sight. */
interface Sprite {
  readonly mon: number
  readonly look: number
  readonly doll: boolean
  readonly hidden: boolean
}

/** An HP box: the HP its bar shows, and its icon, the major conditions that it read from the
 * Pokémon as it came up or what SC_SET_GAUGE_STATUS set. */
interface Gauge {
  readonly hp: number
  readonly icon: readonly number[] | number | undefined
}

export class ClientView {
  readonly sprites: (Sprite | undefined)[] = []
  readonly gauges: (Gauge | undefined)[] = []
  private readonly icons: (mon: ModelMon) => number[]

  constructor(icons: (mon: ModelMon) => number[]) {
    this.icons = icons
  }

  /** BtlvScuGauge_Show: none for a fainted Pokémon. */
  private showGauge(pos: number, mon: ModelMon | undefined) {
    this.gauges[pos] = mon && mon.hp > 0 ? { hp: mon.hp, icon: this.icons(mon) } : undefined
  }

  add(pos: number, mon: ModelMon, by: string): void {
    if (this.sprites[pos]) throw new Error(`${by} adds a sprite over another`)
    this.sprites[pos] = { mon: mon.id, look: mon.disguise ?? mon.id, doll: false, hidden: false }
    this.showGauge(pos, mon)
  }

  take(pos: number | undefined, by: string): void {
    if (pos === undefined || !this.sprites[pos]) {
      throw new Error(`${by} takes a sprite where none stands`)
    }
    this.sprites[pos] = undefined
    this.gauges[pos] = undefined
  }

  set(pos: number | undefined, to: Partial<Sprite>, by: string): void {
    const sprite = pos === undefined ? undefined : this.sprites[pos]
    if (pos === undefined || !sprite) throw new Error(`${by} needs a sprite where none stands`)
    this.sprites[pos] = { ...sprite, ...to }
  }

  /** BtlvEffect_ChangeSprite and the box anew. */
  change(pos: number, mon: ModelMon): void {
    this.set(pos, { mon: mon.id, look: mon.id }, 'SC_ILLUSION_BREAK')
    this.showGauge(pos, mon)
  }

  /** BtlvMcss_SwapPositions, which takes a position with no sprite, and both boxes anew. */
  swap(places: readonly [number, number], standing: (pos: number) => ModelMon | undefined): void {
    const [first, second] = places
    const [a, b] = [this.sprites[first], this.sprites[second]]
    this.sprites[first] = b
    this.sprites[second] = a
    for (const pos of places) this.showGauge(pos, standing(pos))
  }

  drawBar(pos: number | undefined, hp: number): void {
    const gauge = pos === undefined ? undefined : this.gauges[pos]
    if (pos !== undefined && gauge) this.gauges[pos] = { ...gauge, hp }
  }

  drawIcon(pos: number | undefined, icon: number | undefined): void {
    const gauge = pos === undefined ? undefined : this.gauges[pos]
    if (pos !== undefined && gauge) this.gauges[pos] = { ...gauge, icon }
  }
}
