// PE-01 (concept D21): while Paso 3's pin is across Peru's border, SIGUIENTE
// is off until the pin is moved back. Not part of the draft.
import { create } from 'zustand'

export const usePinOutside = create<{ outside: boolean; setOutside: (v: boolean) => void }>((set) => ({
  outside: false,
  setOutside: (outside) => set({ outside }),
}))
