import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createHashRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from './App'
import { useIdentity } from './features/identity/identity'
import './index.css'
import { startTheme } from './theme/theme'

const stopTheme = startTheme()
if (import.meta.hot) import.meta.hot.dispose(stopTheme)

const routes = [{ path: '*', element: <App /> }]
// Code cũ: const router = import.meta.env.VITE_ROUTER_MODE === 'hash'
const router = (import.meta.env.VITE_ROUTER_MODE ?? 'hash') === 'hash'
  ? createHashRouter(routes)
  : createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
useIdentity.subscribe((next, previous) => {
  if (next.remoteUser?.id !== previous.remoteUser?.id || next.remoteStatus !== previous.remoteStatus) {
    queryClient.clear()
  }
})

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>,
)
