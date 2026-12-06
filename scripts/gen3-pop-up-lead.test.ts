// The counter of the commands between a battle script's pause and its pop-up (#172, plan D4), on
// scripts written here in the shape of battle_scripts_1.s, so it runs without the tree.
import { describe, expect, it } from 'vitest'

import { commandsToPopUp } from './gen3-pop-up-lead.ts'

const SOURCE = `
BattleScript_Plain::
	pause B_WAIT_TIME_SHORT
	call BattleScript_AbilityPopUp
	printstring STRINGID_PLAIN
	end3

BattleScript_OneBefore::
	pause B_WAIT_TIME_SHORT
	copybyte sSAVED_BATTLER, sBATTLER @ a comment
	call BattleScript_AbilityPopUp
	end3

BattleScript_Scripting::
	pause 5
	call BattleScript_AbilityPopUpScripting
	end3

BattleScript_Branch::
	pause B_WAIT_TIME_SHORT
	jumpifability BS_TARGET, ABILITY_DAMP, BattleScript_Plain
	call BattleScript_AbilityPopUp
	end3

BattleScript_NoPause::
	call BattleScript_AbilityPopUp
	end3

BattleScript_Ends::
	pause B_WAIT_TIME_SHORT
	end3

BattleScript_Lost::
	pause B_WAIT_TIME_SHORT
	goto BattleScript_Nowhere

BattleScript_AbilityPopUpScripting:
	copybyte gBattlerAbility, sBATTLER
	goto BattleScript_AbilityPopUp

BattleScript_AbilityPopUp::
	tryactivateabilityshield BS_ABILITY_BATTLER
	showabilitypopup
	pause B_WAIT_TIME_SHORT
	return
`

describe('commandsToPopUp', () => {
  it('counts the call and the command before showabilitypopup for a plain call', () => {
    expect(commandsToPopUp(SOURCE, 'BattleScript_Plain')).toBe(2)
  })

  it('counts a command between the pause and the call, and skips a comment', () => {
    expect(commandsToPopUp(SOURCE, 'BattleScript_OneBefore')).toBe(3)
  })

  it('follows call and goto through BattleScript_AbilityPopUpScripting', () => {
    expect(commandsToPopUp(SOURCE, 'BattleScript_Scripting')).toBe(4)
  })

  it('says what keeps a script from a count', () => {
    expect(commandsToPopUp(SOURCE, 'BattleScript_Branch')).toBe(
      'a branch stands between its pause and its pop-up: jumpifability BS_TARGET, ABILITY_DAMP, BattleScript_Plain',
    )
    expect(commandsToPopUp(SOURCE, 'BattleScript_NoPause')).toBe(
      'leaves for BattleScript_AbilityPopUp before any pause',
    )
    expect(commandsToPopUp(SOURCE, 'BattleScript_Ends')).toBe('ends at end3 before its pop-up')
    expect(commandsToPopUp(SOURCE, 'BattleScript_Lost')).toBe(
      'battle_scripts_1.s does not define BattleScript_Nowhere',
    )
    expect(commandsToPopUp(SOURCE, 'BattleScript_Missing')).toBe(
      'battle_scripts_1.s does not define BattleScript_Missing',
    )
  })
})
