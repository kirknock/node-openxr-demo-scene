import { lazy, Suspense } from 'react'

// Lazy so each page's CSS only loads on its own route.
// From @kirknock/node-openxr-headless, built into this client (its CSS comes with it).
const KeyboardPage = lazy(() => import('@kirknock/node-openxr-headless/web/keyboard.js'))
const TablePage = lazy(() => import('./table/TablePage.tsx'))
const TestPage = lazy(() => import('./test/TestPage.tsx'))

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '')

  if (path === '/keyboard') {
    return (
      <Suspense>
        <KeyboardPage />
      </Suspense>
    )
  }

  if (path === '/table') {
    return (
      <Suspense>
        <TablePage />
      </Suspense>
    )
  }

  if (path === '/test') {
    return (
      <Suspense>
        <TestPage />
      </Suspense>
    )
  }

  return null
}
