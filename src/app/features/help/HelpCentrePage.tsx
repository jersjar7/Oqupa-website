// DISC-12 — Ayuda, the website help centre at /ayuda (concept w-x-help,
// w-x-helpcontact; m-w-help at phone width, VAR-05 folded in). Search, the
// six topics of DISC-30's approved articles (no payments topic), Escríbenos
// (DISC-08s's door) and the Libro de Reclamaciones card. Open to anyone.
// Behind the helpCentre switch (F-07): off — production — the page does not
// exist and the old Ayuda stays where it was.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  BookOpen, ChevronRight, Compass, Heart, HousePlus, Map as MapIcon, MessageCircle, Search, ShieldCheck, UserRound, X,
  type LucideIcon,
} from 'lucide-react'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { BackLink, Button } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { highlightMatch } from '@/app/components/ui/SearchBox'
import { LIBRO_PATH, LIBRO_SWITCH } from '@/app/features/libro/libroModel'
import NotFoundPage from '@/pages/NotFoundPage'
import {
  HELP_CENTRE_SWITCH, HELP_PATH, SUPPORT_EMAIL, SUPPORT_SWITCH, TOPICS, TOPIC_LINES, articleById, articlesOf,
  contactTopicFor, searchArticles, topicById, type Article, type Block,
} from './helpModel'
import ContactWindow from './ContactWindow'

// ALN-05: the icons of C35 (w-x-help-topics); Buscar is the map, as the drawing.
const TOPIC_ICON: Record<string, LucideIcon> = {
  buscar: MapIcon,
  contactar: MessageCircle,
  publicar: HousePlus,
  guardados: Heart,
  privacidad: ShieldCheck,
  cuenta: UserRound,
}

const CARD = 'rounded-2xl bg-white shadow-light inset-ring-1 inset-ring-border'
const ROW_HOVER = 'transition-colors hover:bg-surface-muted'

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-green-soft text-secondary">
      <Icon className="h-5 w-5" strokeWidth={2} />
    </span>
  )
}

/** A list of questions in one white card: each row opens its answer. */
function QuestionList({ articles, query = '', showTopic = false }: { articles: Article[]; query?: string; showTopic?: boolean }) {
  return (
    <ul className={`${CARD} overflow-hidden`}>
      {articles.map((a, i) => (
        <li key={a.id} className={i ? 'border-t border-border' : ''}>
          <Link
            to={`${HELP_PATH}?pregunta=${a.id}`}
            className={`flex min-h-14 items-center gap-3 px-4 py-3 sm:px-5 ${ROW_HOVER} ${FOCUS_RING} focus-visible:ring-inset focus-visible:ring-offset-0`}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-sans text-base leading-[22px] text-ink">{query ? highlightMatch(a.title, query) : a.title}</span>
              {showTopic && (
                <span className="mt-0.5 block font-sans text-[14px] leading-5 text-ink-secondary">{topicById(a.topic)?.title}</span>
              )}
            </span>
            <ChevronRight aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="flex flex-col gap-4 font-sans text-base leading-[26px] text-ink sm:text-[17px] sm:leading-7">
      {blocks.map((b, i) => {
        if (b.type === 'p') return <p key={i}>{b.text}</p>
        if (b.type === 'platforms') return <p key={i}>{b.web}</p>
        if (b.type === 'steps') {
          return (
            <ol key={i} className="flex flex-col gap-2.5">
              {b.items.map((s, k) => (
                <li key={k} className="flex gap-3">
                  <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-green-soft font-sans text-[13px] font-medium leading-none text-green-d">
                    {k + 1}
                  </span>
                  <span className="min-w-0">{s}</span>
                </li>
              ))}
            </ol>
          )
        }
        const internal = /^https:\/\/(www\.)?oqupa\.com(\/|$)/.test(b.url)
        const href = internal ? b.url.replace(/^https:\/\/(www\.)?oqupa\.com/, '') || '/' : b.url
        return internal ? (
          <p key={i}><Link to={href} className="font-medium text-secondary underline underline-offset-[3px] hover:text-green-d">{b.label}</Link></p>
        ) : (
          <p key={i}>
            <a href={b.url} target={b.url.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer" className="font-medium text-secondary underline underline-offset-[3px] hover:text-green-d">
              {b.label}
            </a>
          </p>
        )
      })}
    </div>
  )
}

/** «¿No la encuentras?» — the green card that opens Escríbenos. PUB-21b: «¿Tienes otra pregunta?» on C39. */
export function ContactCard({ onOpen, supportOn, title = '¿No la encuentras?' }: { onOpen: () => void; supportOn: boolean; title?: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-green-soft px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-[22px]">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <MessageCircle aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-green-d" strokeWidth={2} />
        <div className="min-w-0">
          <p className="font-sans text-base font-medium leading-[22px] text-green-d">{title}</p>
          <p className="font-sans text-[15px] leading-5 text-green-d">Te respondemos por correo.</p>
        </div>
      </div>
      {supportOn ? (
        <Button variant="main" size="sm" onClick={onOpen} className="max-sm:w-full">Escríbenos</Button>
      ) : (
        // The server's door is off: the same team inbox, by the person's own email.
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className={`inline-flex h-[46px] items-center justify-center rounded-full bg-secondary px-[18px] font-sans text-button-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d max-sm:w-full ${FOCUS_RING}`}
        >
          Escríbenos
        </a>
      )}
    </div>
  )
}

function LibroCard() {
  return (
    <Link
      to={LIBRO_PATH}
      className={`${CARD} flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-[22px] ${ROW_HOVER} ${FOCUS_RING}`}
    >
      <BookOpen aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-secondary" strokeWidth={2} />
      <span className="min-w-0 flex-1">
        <span className="block font-sans text-base font-medium leading-[22px] text-ink">Libro de Reclamaciones</span>
        <span className="block font-sans text-[15px] leading-5 text-ink-secondary">Deja un reclamo o una queja. No necesitas cuenta.</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
    </Link>
  )
}

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div role="search" className="relative mx-auto w-full max-w-[560px]">
      <div className="flex h-[50px] items-center gap-2.5 rounded-full bg-white px-4 inset-ring-1 inset-ring-separator transition-shadow focus-within:inset-ring-2 focus-within:inset-ring-secondary sm:h-[54px] sm:px-5">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
        <input
          ref={ref}
          type="search"
          aria-label="Busca una pregunta"
          placeholder="Busca una pregunta"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); onChange('') } }}
          className="h-full min-w-0 flex-1 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            aria-label="Borrar la búsqueda"
            onClick={() => { onChange(''); ref.current?.focus() }}
            className={`-mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink ${FOCUS_RING}`}
          >
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[880px] px-4 pt-24 pb-16 sm:px-6 sm:pt-32">{children}</div>
}

export default function HelpCentrePage() {
  const state = useCapabilitySwitchState(HELP_CENTRE_SWITCH)
  if (state === 'loading') return <Shell><div className="min-h-[60vh]" aria-busy="true" /></Shell>
  if (!state) return <NotFoundPage />
  return <HelpCentre />
}

function HelpCentre() {
  const [params] = useSearchParams()
  const topic = topicById(params.get('tema'))
  const article = articleById(params.get('pregunta'))
  const [query, setQuery] = useState('')
  const [contactOpen, setContactOpen] = useState(false)
  const supportOn = useCapabilitySwitch(SUPPORT_SWITCH)
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  const accountEmail = useAuthStore((s) => s.firebaseUser?.email ?? null)
  const headingId = useId()

  useDocumentMeta({
    title: article ? `${article.title} - Ayuda - Oqupa` : topic ? `${topic.title} - Ayuda - Oqupa` : 'Ayuda - Oqupa',
    description: 'Respuestas a las preguntas más comunes sobre Oqupa, y cómo escribirnos.',
  })

  // A new topic or question starts at the top, with the search cleared.
  useEffect(() => { setQuery('') }, [topic?.id, article?.id])

  const results = useMemo(() => (query.trim() ? searchArticles(query) : null), [query])
  const contactTopic = contactTopicFor(article?.topic ?? topic?.id)
  const openContact = () => setContactOpen(true)

  const footerCards = (
    <div className={`mt-5 flex flex-col gap-3 ${results ? 'mx-auto max-w-[560px]' : ''}`}>
      <ContactCard onOpen={openContact} supportOn={supportOn} />
      {libroOn && <LibroCard />}
    </div>
  )

  let body: ReactNode
  if (article) {
    const parent = topicById(article.topic)
    const related = article.related.map(articleById).filter((a): a is Article => !!a)
    body = (
      <article aria-labelledby={headingId} className="mx-auto max-w-[720px]">
        <BackLink to={`${HELP_PATH}?tema=${article.topic}`}>{parent?.title ?? 'Ayuda'}</BackLink>
        <h1 id={headingId} className="mt-4 font-serif text-[26px] font-normal leading-[1.2] text-ink sm:text-[32px]">{article.title}</h1>
        <div className={`${CARD} mt-5 px-5 py-5 sm:px-7 sm:py-6`}>
          <ArticleBody blocks={article.body} />
        </div>
        {related.length > 0 && (
          <section className="mt-8" aria-label="También te puede servir">
            <h2 className="mb-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">También te puede servir</h2>
            <QuestionList articles={related} />
          </section>
        )}
        {footerCards}
      </article>
    )
  } else if (topic) {
    body = (
      <section aria-labelledby={headingId} className="mx-auto max-w-[720px]">
        <BackLink to={HELP_PATH}>Ayuda</BackLink>
        <h1 id={headingId} className="mt-4 font-serif text-[28px] font-normal leading-tight text-ink sm:text-[36px]">{topic.title}</h1>
        <div className="mt-5"><QuestionList articles={articlesOf(topic.id)} /></div>
        {footerCards}
      </section>
    )
  } else {
    body = (
      <section aria-labelledby={headingId}>
        <h1 id={headingId} className="font-serif text-[28px] font-normal leading-tight text-ink sm:text-center sm:text-[36px]">
          ¿En qué te ayudamos?
        </h1>
        <div className="mt-4 sm:mt-5"><SearchField value={query} onChange={setQuery} /></div>

        {results ? (
          <div className="mx-auto mt-6 max-w-[560px]" aria-live="polite">
            {results.length ? (
              <>
                <p className="mb-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">
                  {results.length === 1 ? '1 pregunta' : `${results.length} preguntas`}
                </p>
                <QuestionList articles={results} query={query} showTopic />
              </>
            ) : (
              <div className={`${CARD} px-5 py-5`}>
                <p className="font-serif text-[20px] font-normal leading-[26px] text-ink">{`Sin resultados para «${query.trim()}»`}</p>
                <p className="mt-1 font-sans text-[15px] leading-5 text-ink-secondary">Prueba con otra palabra, o escríbenos.</p>
              </div>
            )}
          </div>
        ) : (
          // Phone: one list card (m-w-help). From 768 px: a card per topic (w-x-help).
          <ul
            aria-label="Temas"
            className={`mt-5 max-md:overflow-hidden max-md:rounded-2xl max-md:bg-white max-md:shadow-light max-md:inset-ring-1 max-md:inset-ring-border md:mt-7 md:grid md:grid-cols-2 md:gap-3.5 lg:grid-cols-3`}
          >
            {TOPICS.map((t, i) => (
              <li key={t.id} className={i ? 'max-md:border-t max-md:border-border' : ''}>
                <Link
                  to={`${HELP_PATH}?tema=${t.id}`}
                  className={`flex h-full items-center gap-3.5 px-4 py-3 md:rounded-2xl md:bg-white md:px-[18px] md:py-[18px] md:shadow-light md:inset-ring-1 md:inset-ring-border ${ROW_HOVER} ${FOCUS_RING} max-md:focus-visible:ring-inset max-md:focus-visible:ring-offset-0`}
                >
                  <IconTile icon={TOPIC_ICON[t.id] ?? Compass} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-sans text-base font-medium leading-[22px] text-ink">{t.title}</span>
                    <span className="block font-sans text-[15px] leading-5 text-ink-secondary">{TOPIC_LINES[t.id]}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary md:hidden" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {footerCards}
      </section>
    )
  }

  return (
    <Shell>
      {body}
      <ContactWindow
        isOpen={contactOpen}
        onClose={() => setContactOpen(false)}
        accountEmail={accountEmail}
        initialTopic={contactTopic}
      />
    </Shell>
  )
}
