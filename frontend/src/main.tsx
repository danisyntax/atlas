import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { installUndoManager } from './undo'
import './styles.css'
import './pages.css'

// Cmd/Ctrl+Z and the usual redo chords work in every text field on every device.
installUndoManager()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
