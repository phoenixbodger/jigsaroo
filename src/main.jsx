import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

// GitHub Pages only serves index.html for the repo root — a direct hit on a
// sub-route (e.g. /jigsaroo/setup/classic) first loads public/404.html, which
// stashes the intended URL here and redirects. Restore it before the router
// reads location.
const redirect = sessionStorage.getItem('jigsaroo:redirect')
if (redirect) {
  sessionStorage.removeItem('jigsaroo:redirect')
  window.history.replaceState(null, '', redirect)
}

// Vite's `base` ('/jigsaroo/' on GitHub Pages) only rewrites asset URLs, so the
// router must be told about it too — otherwise it matches the unprefixed
// routes against location.pathname ('/jigsaroo/…'), falls through to the '*'
// route, and rewrites the address bar to the domain root.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)