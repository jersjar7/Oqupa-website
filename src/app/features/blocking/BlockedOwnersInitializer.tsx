// BLK-01: reads the signed-in account's blocked list (the app's too) while
// the `accountBlocks` switch is on. Signed out or off, nobody is hidden.
import { useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACCOUNT_BLOCKS_SWITCH, blockedOwnersStore } from './blockedOwnersStore'

export default function BlockedOwnersInitializer() {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const on = useCapabilitySwitch(ACCOUNT_BLOCKS_SWITCH)
  useEffect(() => {
    if (uid && on) blockedOwnersStore.start(uid)
    else blockedOwnersStore.stop()
  }, [uid, on])
  return null
}
