import { useEffect, useState } from 'react'
import './TestPage.css'
import { closePane, hidePane, showPane } from '@kirknock/node-openxr-headless/web/pane-channel.js'

/** How long Hide keeps the pane hidden before the page shows it again. */
const HIDE_MS = 3000

/** A keyboard event as one line of text: its type, key, code and what was held. */
function describe(event: KeyboardEvent): string {
  const modifiers = [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Meta',
    event.getModifierState('CapsLock') && 'CapsLock',
  ].filter(Boolean)
  return [
    event.type,
    `key=${JSON.stringify(event.key)}`,
    `code=${event.code || '""'}`,
    `keyCode=${event.keyCode}`,
    modifiers.length > 0 ? `+${modifiers.join('+')}` : '',
    event.repeat ? 'repeat' : '',
    event.isTrusted ? '' : 'untrusted',
  ]
    .filter(Boolean)
    .join(' ')
}

export default function TestPage() {
  const [lastEvent, setLastEvent] = useState('')

  // Every key event the page gets, wherever the focus is (the text area included).
  useEffect(() => {
    const show = (event: KeyboardEvent) => setLastEvent(describe(event))
    window.addEventListener('keydown', show, true)
    window.addEventListener('keyup', show, true)
    return () => {
      window.removeEventListener('keydown', show, true)
      window.removeEventListener('keyup', show, true)
    }
  }, [])

  return (
    <main className="test-page">
      <h1>Test Keyboard</h1>
      {/* The page's own pane (xr_pane): a hidden page runs on, so it shows itself again. */}
      <div className="test-page-pane">
        <button
          type="button"
          onClick={() => {
            hidePane()
            setTimeout(showPane, HIDE_MS)
          }}
        >
          Hide pane for {HIDE_MS / 1000} s
        </button>
        <button type="button" onClick={closePane}>
          Close pane
        </button>
      </div>
      <label className="test-page-field">
        Last keyboard event
        <output className="test-page-event">{lastEvent || 'none yet: press a key'}</output>
      </label>
      <label className="test-page-field test-page-grow">
        Text (click here, then type)
        <textarea className="test-page-text" spellCheck={false} />
      </label>
    </main>
  )
}
