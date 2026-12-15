// NEG-22 — /app/pagina: «Tu página y QR» and /app/pagina/editar: «Editar página».
// Each page checks its own switches and that she is an admin (useTuPaginaAccess).
import { Route, Routes } from 'react-router-dom'
import TuPaginaPage from './pages/TuPaginaPage'
import EditarPaginaPage from './pages/EditarPaginaPage'

export default function TuPaginaRoutes() {
  return (
    <Routes>
      <Route index element={<TuPaginaPage />} />
      <Route path="editar" element={<EditarPaginaPage />} />
    </Routes>
  )
}
