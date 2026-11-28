import { session } from '../game/session'

/** Settings → Reset save. Wipes Crowns, the Crown Tree, Relics, Feats, and Stats. */
export async function resetSave(): Promise<void> {
  const save = session.save
  if (!save) return
  await save.wipe()
  session.sim = null
  session.showFps = false
  session.autoTapRate = 0
}
