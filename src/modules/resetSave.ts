import { session } from '../game/session'

/** Settings → Reset save. Wipes crowns, crown tree, relics, feats, and stats. */
export async function resetSave(): Promise<void> {
  const save = session.save
  if (!save) return
  await save.wipe()
  session.sim = null
  session.showFps = false
  session.autoTapRate = 0
}
