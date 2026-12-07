import { Check, Copy, Globe, Phone, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

type ContactId = 'website' | 'linkedin' | 'github' | 'instagram' | 'facebook' | 'phone'

interface ContactItem {
  id: ContactId
  label: string
  href?: string
  accent: string
  icon: ReactNode
}

function LinkedInIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z" />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
    </svg>
  )
}

const CONTACTS: ContactItem[] = [
  {
    id: 'website',
    label: 'Website',
    href: 'https://www.miyuranga.tech/',
    accent: '#0ea5e9',
    icon: <Globe size={18} />,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/miyuranga-rajakaruna/',
    accent: '#0a66c2',
    icon: <LinkedInIcon />,
  },
  {
    id: 'github',
    label: 'GitHub',
    href: 'https://github.com/Miyuranga-Rajakaruna',
    accent: '#8b5cf6',
    icon: <GitHubIcon />,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    href: 'https://www.instagram.com/miyuranga_rajakaruna_/',
    accent: '#ec4899',
    icon: <InstagramIcon />,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    href: 'https://web.facebook.com/miyurangarajakaruna/',
    accent: '#1877f2',
    icon: <FacebookIcon />,
  },
  {
    id: 'phone',
    label: '0701070700',
    accent: '#10b981',
    icon: <Phone size={18} />,
  },
]

const PHONE_NUMBER = '0701070700'

export function ConnectFooter() {
  const [activeId, setActiveId] = useState<ContactId | null>(null)
  const [copiedPhone, setCopiedPhone] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleSelect = (item: ContactItem) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }

    if (activeId === item.id) {
      setActiveId(null)
      return
    }

    setActiveId(item.id)
    if (item.href) {
      timerRef.current = window.setTimeout(() => {
        setActiveId(null)
      }, 2400)
    }
  }

  const handleCopyPhone = async () => {
    await navigator.clipboard.writeText(PHONE_NUMBER)
    setCopiedPhone(true)
    window.setTimeout(() => setCopiedPhone(false), 1800)
  }

  const activeItem = CONTACTS.find((c) => c.id === activeId) ?? null

  return (
    <section className="connect-bar" aria-label="About the creator and contact links">
      <div className="connect-card">
        <div className="connect-card__glow" aria-hidden="true" />
        <div className="connect-bar__eyebrow">
          <Sparkles size={13} />
          <span>Crafted &amp; Engineered by</span>
        </div>
        <h3 className="connect-bar__name">Miyuranga Rajakaruna</h3>
        <p className="connect-bar__bio">
          Let&apos;s connect, collaborate, or build something great together.
        </p>

        <div className="connect-dock">
          {CONTACTS.map((item, idx) => {
            const isActive = activeId === item.id
            const isHidden = activeId !== null && !isActive
            const cls = [
              'connect-btn',
              isActive ? 'connect-btn--active' : '',
              isHidden ? 'connect-btn--hidden' : '',
            ]
              .filter(Boolean)
              .join(' ')

            const styleVars = {
              '--btn-accent': item.accent,
              animationDelay: `${idx * 180}ms`,
            } as React.CSSProperties

            if (item.href) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cls}
                  style={styleVars}
                  title={item.label}
                  aria-label={`${item.label} · Miyuranga Rajakaruna`}
                  onClick={() => handleSelect(item)}
                >
                  <span className="connect-btn__icon">{item.icon}</span>
                </a>
              )
            }

            return (
              <button
                key={item.id}
                type="button"
                className={cls}
                style={styleVars}
                title={`Call or copy ${PHONE_NUMBER}`}
                aria-label={`Mobile ${PHONE_NUMBER}`}
                onClick={() => handleSelect(item)}
              >
                <span className="connect-btn__icon">{item.icon}</span>
              </button>
            )
          })}

          {activeItem && (
            <div className="connect-status">
              {activeItem.id === 'phone' ? (
                <>
                  <a href={`tel:${PHONE_NUMBER}`} className="connect-status__link">
                    Call {PHONE_NUMBER}
                  </a>
                  <button
                    type="button"
                    className="connect-status__mini"
                    onClick={handleCopyPhone}
                    aria-label="Copy phone number"
                  >
                    {copiedPhone ? <Check size={13} /> : <Copy size={13} />}
                    {copiedPhone ? 'Copied' : 'Copy'}
                  </button>
                </>
              ) : (
                <span className="connect-status__text">Opening {activeItem.label}…</span>
              )}
              <button
                type="button"
                className="connect-status__close"
                onClick={() => setActiveId(null)}
                aria-label="Show all contact icons"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
