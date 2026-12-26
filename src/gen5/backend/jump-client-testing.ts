// A model of Black 2's near client for the specs of the jump to a turn (#223): what each server
// command that the backend writes does to it, by the C of the command's handler in pokebw2's
// src/battle/btl_client.c, btl_field.c and btl_main.c. It stands apart from the jump's own tables,
// so that a rule read wrong there shows here. A Pokémon's part is in jump-mon-testing.ts, the
// screen's in jump-view-testing.ts. A command it does not know throws by name.
import type { ServerCommand } from '../server-cmd.ts'
import { battlePos } from '../battle-mons.ts'
import type { BattleSetup } from '../bw2-numbers.ts'
import { battleConstant } from './effect-scene.ts'
import { type ModelMon, MonRules } from './jump-mon-testing.ts'
import { ClientView } from './jump-view-testing.ts'
import { gen5Ability } from './names.ts'
import type { Gen5Replay, ReplayNumbers } from './replay.ts'
import { ILLUSION } from './ruled-set.ts'
import { clientOf, frontCount, monIdOf, PARK_SIDES, setupOf } from './slots.ts'

/** The displays that change nothing the client keeps or the screen holds on to. */
const PASSING = new Set([
  ...['SC_MSG_STD', 'SC_MSG_SET', 'SC_MSG_STD_SE', 'SC_MOVE_MSG', 'SC_RECALL_MSG'],
  ...['SC_HIDE_MSG_WINDOW', 'SC_MOVE_ANIM', 'SC_STAT_UP_EFFECT', 'SC_STAT_DOWN_EFFECT'],
  ...['SC_USE_HELD_ITEM', 'SC_EFFECT', 'SC_EFFECT_BY_POS', 'SC_EFFECT_BETWEEN_POS'],
  ...['SC_DAMAGE_EFFECT', 'SC_ABILITY_POPUP_IN', 'SC_ABILITY_POPUP_OUT'],
])

type Handler = (args: readonly number[], command: ServerCommand) => void

export class ClientModel {
  readonly mons = new Map<number, ModelMon>()
  /** Each client's party in its order. */
  readonly parties = new Map<number, ModelMon[]>()
  readonly view: ClientView
  private readonly numbers: ReplayNumbers
  private readonly setup: BattleSetup
  private readonly rules: MonRules
  private weather = { kind: NaN, turns: 0 }
  private field: Record<number, { value: number; mons: number[] }> = {}
  /** The front Pokémon's HP at the last send-out, which a single's recall line reads. */
  private savedHp: number | undefined

  constructor(numbers: ReplayNumbers, replay: Pick<Gen5Replay, 'style' | 'parties'>) {
    this.numbers = numbers
    this.rules = new MonRules(numbers)
    this.setup = setupOf(numbers.battle, replay.style === 'double')
    this.weather.kind = this.constant('BTL_WEATHER_NONE')
    for (const side of ['near', 'far'] as const) {
      const client = clientOf(this.setup, side)
      const party = replay.parties[PARK_SIDES[side]].map(
        ({ hp, maxHp, item, ability, moves }, slot): ModelMon => ({
          ...{ id: monIdOf(numbers.battle.monIds, client, slot), hp, maxHp, item, consumed: 0 },
          ...{ ownAbility: ability, ability, substitute: 0, stages: {}, conditions: {} },
          // A Pokémon has four slots, the ones past its moves empty.
          moves: [0, 1, 2, 3].map((at) => {
            const { move } = moves[at] ?? { move: 0 }
            return { own: move, now: move }
          }),
          ...{ flags: [], used: [], appeared: undefined, disguise: undefined, transformed: false },
        }),
      )
      this.parties.set(client, party)
      for (const mon of party) this.mons.set(mon.id, mon)
      this.disguise(client, 0)
    }
    this.view = new ClientView((mon) => this.rules.major(mon))
    for (const client of this.parties.keys()) {
      for (const [index, mon] of this.front(client).entries()) {
        this.view.add(battlePos(this.setup, client, index), mon, 'the start')
      }
    }
  }

  /** Follows the commands in their order; throws on one it does not know. */
  follow(commands: readonly ServerCommand[]): this {
    for (const command of commands) {
      const handler = this.handlers[command.command]
      if (handler) handler(command.args, command)
      else if (!PASSING.has(command.command)) {
        throw new Error(`the model knows no ${command.command}`)
      }
    }
    return this
  }

  /** All that the client keeps, for a comparison. */
  state() {
    const { weather, field, savedHp, view } = this
    const orders = [...this.parties].map(([client, party]) => ({
      client,
      ids: party.map(({ id }) => id),
    }))
    return structuredClone({
      ...{ weather, field, savedHp, orders, mons: [...this.mons.values()] },
      ...{ sprites: view.sprites, gauges: view.gauges },
    })
  }

  private readonly constant = (name: string) => battleConstant({ numbers: this.numbers }, name)

  private mon(id: number | undefined): ModelMon {
    const mon = this.mons.get(id ?? NaN)
    if (mon === undefined) throw new Error('the model holds no such Pokémon')
    return mon
  }

  private front(client: number): ModelMon[] {
    return (this.parties.get(client) ?? []).slice(0, frontCount(this.setup))
  }

  /** MonIDToBattlePos: undefined for a Pokémon that is not in place. */
  private posOf(id: number): number | undefined {
    for (const client of this.parties.keys()) {
      const index = this.front(client).findIndex((mon) => mon.id === id)
      if (index !== -1) return battlePos(this.setup, client, index)
    }
    return undefined
  }

  private swap(client: number, first: number, second: number): ModelMon {
    const party = this.parties.get(client) ?? []
    const [a, b] = [party[first], party[second]]
    if (a === undefined || b === undefined) throw new Error('the model holds no such party slot')
    party[first] = b
    party[second] = a
    return b
  }

  /** UpdatePartyIllusionDisguises for the members from `from` on. */
  private disguise(client: number, from: number) {
    const party = this.parties.get(client) ?? []
    const last = party.findLastIndex((mon) => mon.hp > 0)
    party.forEach((mon, at) => {
      if (at < from || mon.ability !== gen5Ability(ILLUSION)) return
      mon.disguise = at < last ? party[last]?.id : undefined
    })
  }

  private readonly drawBar: Handler = ([id]) => {
    const mon = this.mon(id)
    this.view.drawBar(this.posOf(mon.id), mon.hp)
  }

  private readonly silent: Record<string, Handler> = {
    SC_OP_SUBTRACT_HP: ([id, by = 0]) => {
      const mon = this.mon(id)
      mon.hp = Math.max(0, mon.hp - by)
    },
    SC_OP_ADD_HP: ([id, by = 0]) => {
      const mon = this.mon(id)
      mon.hp = Math.min(mon.maxHp, mon.hp + by)
    },
    SC_OP_ZERO_HP: ([id]) => {
      this.mon(id).hp = 0
    },
    SC_OP_RAISE_STAT_STAGE: (args) => {
      this.rules.raise(this.mon(args[0]), args, 1)
    },
    SC_OP_LOWER_STAT_STAGE: (args) => {
      this.rules.raise(this.mon(args[0]), args, -1)
    },
    SC_OP_SET_CONDITION: ([id, condition = NaN, value = NaN]) => {
      this.rules.setCondition(this.mon(id), condition, value)
    },
    SC_OP_CURE_CONDITION: ([id]) => {
      this.rules.cureMajor(this.mon(id))
    },
    SC_OP_CURE_MOVE_CONDITION: ([id, condition = NaN]) => {
      Reflect.deleteProperty(this.mon(id).conditions, condition)
    },
    // BattleMon_CureConditionsFromMon reads the holder out of each value; ours are a trap's and a
    // bind's.
    SC_OP_CURE_MON_DEPENDENT_CONDITIONS: ([id]) => {
      for (const name of ['CONDITION_MEAN_LOOK', 'CONDITION_BIND']) {
        Reflect.deleteProperty(this.mon(id).conditions, this.constant(name))
      }
    },
    SC_OP_CONDITION_TURN_CHECK: ([count = 0, , packed = 0]) => {
      const size = 2 ** this.numbers.effects.turnCheck.monIdBits
      for (let slot = 0; slot < count; slot += 1) {
        const mon = this.mon(Math.floor(packed / size ** slot) % size)
        if (mon.hp > 0) this.rules.tick(mon)
      }
    },
    SC_OP_SET_CONDITION_FLAG: ([id, flag = NaN]) => {
      const mon = this.mon(id)
      mon.flags = [...new Set([...mon.flags, flag])].toSorted((a, b) => a - b)
    },
    SC_OP_CREATE_SUBSTITUTE: ([id, hp = 0]) => {
      this.mon(id).substitute = hp
      Reflect.deleteProperty(this.mon(id).conditions, this.constant('CONDITION_BIND'))
    },
    SC_OP_DELETE_SUBSTITUTE: ([id]) => {
      this.mon(id).substitute = 0
    },
    SC_OP_SET_ITEM: ([id, item = NaN]) => {
      this.mon(id).item = item
    },
    SC_OP_CONSUME_ITEM: ([id, item = NaN]) => {
      Object.assign(this.mon(id), { consumed: item, item: 0 })
    },
    SC_OP_CHANGE_ABILITY: ([id, ability = NaN]) => {
      this.mon(id).ability = ability
    },
    SC_OP_UPDATE_MOVE: ([id, slot = NaN, , known, move = NaN]) => {
      const mon = this.mon(id)
      mon.moves[slot] = { own: known ? move : (mon.moves[slot]?.own ?? 0), now: move }
    },
    SC_OP_UPDATE_USED_MOVE: ([id, ...used]) => {
      this.mon(id).used = used
    },
  }

  private readonly moving: Record<string, Handler> = {
    SC_OP_SETUP_ILLUSION: ([client = NaN]) => {
      this.disguise(client, frontCount(this.setup))
    },
    SC_OP_CLEAR_FOR_SWITCH: ([id]) => {
      const mon = this.mon(id)
      this.rules.clear(mon)
      if (!mon.flags.includes(this.numbers.flow.batonPassFlag)) this.rules.calm(mon)
    },
    SC_OP_SEND_IN: ([client = NaN, index = NaN, slot = NaN, turn]) => {
      const mon =
        index === slot ? this.parties.get(client)?.[index] : this.swap(client, index, slot)
      if (mon === undefined) throw new Error('the model holds no such party slot')
      Object.assign(mon, { appeared: turn, used: [], ability: mon.ownAbility })
      this.rules.calm(mon)
    },
    SC_OP_BATON_PASS: ([from, to]) => {
      this.rules.passOn(this.mon(from), this.mon(to))
    },
    SC_SEND_OUT: ([client = NaN, index = NaN]) => {
      const mon = this.parties.get(client)?.[index]
      this.view.add(battlePos(this.setup, client, index), this.mon(mon?.id), 'SC_SEND_OUT')
      if (frontCount(this.setup) > 1) return
      this.savedHp = this.front(clientOf(this.setup, 'near'))[0]?.hp
    },
    SC_RECALL: ([pos]) => {
      this.view.take(pos, 'SC_RECALL')
    },
    SC_FAINT: ([id]) => {
      const mon = this.mon(id)
      this.view.take(this.posOf(mon.id), 'SC_FAINT')
      this.rules.clear(mon)
      mon.conditions = {}
      this.rules.calm(mon)
    },
    SC_SWAP_POS: ([client = NaN, first = NaN, second = NaN]) => {
      const places = [0, 1].map((index) => battlePos(this.setup, client, index))
      this.swap(client, places.indexOf(first), places.indexOf(second))
      this.view.swap([first, second], (pos) => this.front(client)[places.indexOf(pos)])
    },
    SC_ILLUSION_BREAK: ([id]) => {
      const mon = this.mon(id)
      mon.disguise = undefined
      const pos = this.posOf(mon.id)
      if (pos !== undefined) this.view.change(pos, mon)
    },
    // The picture comes from the target's party data, whether TransformSet took the rest or not.
    SC_TRANSFORM: ([id, into]) => {
      const [mon, target] = [this.mon(id), this.mon(into)]
      this.rules.turnInto(mon, target)
      this.view.set(this.posOf(mon.id), { look: target.id }, 'SC_TRANSFORM')
    },
  }

  private readonly shown: Record<string, Handler> = {
    SC_UPDATE_HP_GAUGE: this.drawBar,
    SC_CONFUSION_DAMAGE: this.drawBar,
    SC_FAINT_HP_GAUGE: this.drawBar,
    SC_DAMAGE_PLURAL: (_, command) => {
      for (const id of command.bytes ?? []) this.drawBar([id], command)
    },
    SC_SET_GAUGE_STATUS: ([id = NaN, icon]) => {
      this.view.drawIcon(this.posOf(id), icon)
    },
    SC_SUBSTITUTE_CREATE: ([pos]) => {
      this.view.set(pos, { doll: true }, 'SC_SUBSTITUTE_CREATE')
    },
    SC_SUBSTITUTE_DELETE: ([pos]) => {
      this.view.set(pos, { doll: false }, 'SC_SUBSTITUTE_DELETE')
    },
    // BtlvCore_SetMonVisible passes over a position with no sprite; its flag hides.
    SC_SET_MON_VISIBLE: ([id = NaN, hides]) => {
      const pos = this.posOf(id)
      if (pos !== undefined && this.view.sprites[pos]) {
        this.view.set(pos, { hidden: hides === 1 }, 'SC_SET_MON_VISIBLE')
      }
    },
    SC_CHANGE_ABILITY: ([id, ability = NaN]) => {
      this.mon(id).ability = ability
    },
    SC_WEATHER_START: ([kind = NaN, turns = NaN]) => {
      this.weather = { kind, turns }
    },
    SC_WEATHER_END: () => {
      this.weather = { kind: this.constant('BTL_WEATHER_NONE'), turns: 0 }
    },
    SC_OP_ADD_FIELD_EFFECT: ([effect = NaN, value = NaN]) => {
      const { imprison } = this.numbers.effects.moveConditions
      const user = effect === imprison.effect ? [(value - imprison.base) / imprison.perMon] : []
      this.field[effect] ??= { value, mons: user }
    },
    SC_OP_ADD_FIELD_EFFECT_DEPEND_MON: ([effect = NaN, id = NaN]) => {
      const held = this.field[effect]
      if (held && !held.mons.includes(id)) held.mons.push(id)
    },
    SC_OP_REMOVE_FIELD_EFFECT: ([effect = NaN]) => {
      Reflect.deleteProperty(this.field, effect)
    },
    SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON: ([id = NaN]) => {
      for (const [effect, held] of Object.entries(this.field)) {
        if (!held.mons.includes(id)) continue
        held.mons = held.mons.filter((one) => one !== id)
        if (held.mons.length === 0) Reflect.deleteProperty(this.field, effect)
      }
    },
  }

  private readonly handlers: Partial<Record<string, Handler>> = {
    ...this.silent,
    ...this.moving,
    ...this.shown,
  }
}
