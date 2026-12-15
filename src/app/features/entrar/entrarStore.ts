import { create } from 'zustand'

/** DISC-11: whether the Entrar window is open over the current page. */
export const useEntrarStore = create<{ isOpen: boolean; openEntrar: () => void; closeEntrar: () => void }>((set) => ({
  isOpen: false,
  openEntrar: () => set({ isOpen: true }),
  closeEntrar: () => set({ isOpen: false }),
}))
