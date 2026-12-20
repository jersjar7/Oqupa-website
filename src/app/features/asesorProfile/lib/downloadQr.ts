// PRO-16 — «Descargar QR»: the asesor's QR as a PNG (ink on white, level M, the
// printed QR's style), drawn here from his page address; nothing is uploaded.
export async function downloadQrPng(text: string, filename: string): Promise<boolean> {
  try {
    const q = await import('qrcode')
    const url = await q.toDataURL(text, { type: 'image/png', margin: 2, width: 1024, errorCorrectionLevel: 'M', color: { dark: '#1A1A1A', light: '#FFFFFF' } })
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  } catch {
    return false
  }
}
