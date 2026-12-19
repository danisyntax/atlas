import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from './theme'
import { ToastProvider } from './components/toast'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Library from './pages/Library'
import Learn from './pages/Learn'
import Lesson from './pages/Lesson'
import Practice from './pages/Practice'
import ReviewHome from './pages/ReviewHome'
import ReviewDetail from './pages/ReviewDetail'
import Tutor from './pages/Tutor'
import Grades from './pages/Grades'
import Settings from './pages/Settings'

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/library" element={<Library />} />
              <Route path="/learn" element={<Learn />} />
              <Route path="/learn/:lessonId" element={<Lesson />} />
              <Route path="/practice" element={<Practice />} />
              <Route path="/review" element={<ReviewHome />} />
              <Route path="/review/:reviewId" element={<ReviewDetail />} />
              <Route path="/tutor" element={<Tutor />} />
              <Route path="/grades" element={<Grades />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  )
}
