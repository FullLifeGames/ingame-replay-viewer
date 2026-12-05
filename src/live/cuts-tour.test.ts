import { REPLAYS } from '../script/testing'
import { describeCuts } from './cuts-testing'

describeCuts(REPLAYS.filter(({ id }) => id.startsWith('smogtours-')))
