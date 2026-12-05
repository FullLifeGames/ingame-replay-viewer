import { DOUBLES_REPLAYS, REPLAYS } from '../script/testing'
import { describeCuts } from './cuts-testing'

describeCuts([...REPLAYS, ...DOUBLES_REPLAYS].filter(({ id }) => !id.startsWith('smogtours-')))
