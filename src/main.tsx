import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { StaffPinGate } from './components/StaffPinGate'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StaffPinGate>
      <App />
    </StaffPinGate>
  </StrictMode>,
)
