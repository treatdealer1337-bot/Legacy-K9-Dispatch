import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PricingPage } from './PricingPage'
import './client.css'
import './pricing.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PricingPage />
  </StrictMode>,
)
