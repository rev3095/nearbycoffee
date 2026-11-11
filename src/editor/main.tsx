import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Editor from './Editor.tsx'
import './editor.css'

createRoot(document.getElementById('editor-root')!).render(
  <StrictMode>
    <Editor />
  </StrictMode>,
)
