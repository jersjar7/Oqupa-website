// DISC-12 — the help centre's content and search.
import { describe, it, expect } from 'vitest'
import data from '../articles.es.json'
import {
  ARTICLES, CONTACT_TOPICS, TOPICS, TOPIC_LINES, articleById, articlesOf, contactTopicFor, fold, isPlainEmail,
  photoProblem, searchArticles, webBody,
} from '../helpModel'

const allText = (a: (typeof ARTICLES)[number]) => [a.title, ...a.body.map((b) => JSON.stringify(b))].join(' ')

describe('help content', () => {
  it('is the approved DISC-30 file, unchanged (schema 1, approved, six topics)', () => {
    const d = data as { schemaVersion: number; locale: string; status: string; topics: unknown[]; articles: unknown[] }
    expect(d.schemaVersion).toBe(1)
    expect(d.locale).toBe('es-PE')
    expect(d.status).toMatch(/aprobad|approved/i)
    expect(d.topics.length).toBe(6)
    expect(d.articles.length).toBe(32)
  })

  it('has no payments topic and no article about paying', () => {
    expect(TOPICS.map((t) => t.id)).toEqual(['buscar', 'contactar', 'publicar', 'guardados', 'privacidad', 'cuenta'])
    expect(TOPICS.some((t) => /pago|reembolso|destac/i.test(fold(t.title)))).toBe(false)
    for (const a of ARTICLES) expect(fold(allText(a))).not.toMatch(/destacar|reembolso|boost|stripe/)
    expect(CONTACT_TOPICS.some((t) => /pago/i.test(t.label))).toBe(false)
  })

  it('shows only the articles that apply on the website', () => {
    expect(articleById('contactar-bloquear')).toBeUndefined()
    expect(articleById('cuenta-notificaciones')).toBeUndefined()
    expect(articleById('privacidad-cookies')).toBeTruthy()
    expect(ARTICLES.length).toBe(30)
    for (const t of TOPICS) {
      expect(articlesOf(t.id).length).toBeGreaterThan(0)
      expect(TOPIC_LINES[t.id]).toBeTruthy()
    }
  })

  it('keeps only the web line of a per-platform block', () => {
    expect(webBody([
      { type: 'platforms', app: 'En la app…', web: 'En oqupa.com…' },
      { type: 'platforms', app: 'Solo app', web: null },
      { type: 'p', text: 'Texto' },
    ])).toEqual([{ type: 'platforms', app: 'En la app…', web: 'En oqupa.com…' }, { type: 'p', text: 'Texto' }])
    for (const a of ARTICLES) {
      for (const b of a.body) if (b.type === 'platforms') expect(b.web).toBeTruthy()
    }
  })
})

describe('searchArticles', () => {
  it('finds a question without its accents', () => {
    expect(searchArticles('contrasena')[0]?.id).toBe('cuenta-contrasena')
    expect(searchArticles('CONTRASEÑA')[0]?.id).toBe('cuenta-contrasena')
  })

  it('puts a match in the question first, and every word must match', () => {
    expect(searchArticles('eliminar cuenta')[0]?.id).toBe('cuenta-eliminar')
    expect(searchArticles('¿cómo elimino mi cuenta?')[0]?.id).toBe('cuenta-eliminar')
    expect(searchArticles('sms')[0]?.id).toBe('cuenta-sms')
    expect(searchArticles('zzzz')).toEqual([])
    expect(searchArticles('   ')).toEqual([])
  })

  it('matches the start of a word', () => {
    expect(searchArticles('guard').map((a) => a.topic)).toContain('guardados')
  })
})

describe('Escríbenos', () => {
  it('sends only the server\'s topic ids', () => {
    // oqupa/functions/lib/support-messages.js TOPICS
    const server = ['cuenta', 'publicar', 'buscar', 'contactar', 'problema', 'otro']
    expect(CONTACT_TOPICS.map((t) => t.id).sort()).toEqual([...server].sort())
    expect(contactTopicFor('publicar')).toBe('publicar')
    expect(contactTopicFor('guardados')).toBe('buscar')
    expect(contactTopicFor('privacidad')).toBe('cuenta')
    expect(contactTopicFor(undefined)).toBeNull()
  })

  it('checks the address and the photos as the server does', () => {
    expect(isPlainEmail('ana@correo.com')).toBe(true)
    expect(isPlainEmail('Ana <ana@correo.com>')).toBe(false)
    expect(isPlainEmail('a@b.com, c@d.com')).toBe(false)
    expect(photoProblem({ type: 'image/jpeg', size: 1000 })).toBeNull()
    expect(photoProblem({ type: 'application/pdf', size: 1000 })).toMatch(/Solo fotos/)
    expect(photoProblem({ type: 'image/png', size: 11 * 1024 * 1024 })).toMatch(/10 MB/)
  })
})
