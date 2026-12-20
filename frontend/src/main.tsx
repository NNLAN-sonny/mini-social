import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createHashRouter, RouterProvider } from 'react-router'
import { App } from './App'
import './index.css'

const routes = [{ path: '*', element: <App /> }]
// Code cũ: const router = import.meta.env.VITE_ROUTER_MODE === 'hash'
const router = (import.meta.env.VITE_ROUTER_MODE ?? 'hash') === 'hash'
  ? createHashRouter(routes)
  : createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)
