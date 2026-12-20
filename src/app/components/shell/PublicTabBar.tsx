import { useAuthStore } from '@/stores/authStore'
import { PublicBottomTabs } from './BottomTabs'

/** VAR-01 — the public tab bar with the visitor's signed-in state (Publicar and Tú depend on it). */
export default function PublicTabBar({ tuActive = false }: { tuActive?: boolean }) {
  const { firebaseUser } = useAuthStore()
  return <PublicBottomTabs signedIn={Boolean(firebaseUser)} tuActive={tuActive} />
}
