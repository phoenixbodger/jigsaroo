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

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)