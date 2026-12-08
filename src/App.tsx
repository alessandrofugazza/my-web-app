import './App.css'

import Container from 'react-bootstrap/Container'
import { Navigate, Route, Routes } from 'react-router-dom'

import AppFooter from './components/AppFooter'
import AppNavbar from './components/AppNavbar'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './AuthContext'
import Home from './pages/Home'
import BackgroundMusic from './pages/BackgroundMusic'
import Progress from './pages/Progress'
import Books from './pages/Books'
import Warehouse from './pages/Warehouse'
import SmokingRecovery from './pages/SmokingRecovery'
import ExtensionData from './pages/ExtensionData'
import TodoList from './pages/TodoList'
import WindowsTopics from './pages/WindowsTopics'
import Life from './pages/Life'
import SiteMap from './pages/SiteMap'
import SiteSearch from './pages/SiteSearch'
import PlannerSettings from './pages/PlannerSettings'

function App() {
  return (
    <AuthProvider>
      <div className="d-flex flex-column min-vh-100">
        <AppNavbar />
        <Container className="flex-grow-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<ProtectedRoute><SiteSearch /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><PlannerSettings /></ProtectedRoute>} />
            <Route
              path="/bg-music"
              element={
                <ProtectedRoute>
                  <BackgroundMusic />
                </ProtectedRoute>
              }
            />
            <Route
              path="/progress"
              element={
                <ProtectedRoute>
                  <Progress />
                </ProtectedRoute>
              }
            />
            <Route
              path="/books"
              element={
                <ProtectedRoute>
                  <Books />
                </ProtectedRoute>
              }
            />
            <Route
              path="/warehouse"
              element={
                <ProtectedRoute>
                  <Warehouse />
                </ProtectedRoute>
              }
            />
            <Route
              path="/smoking-recovery"
              element={
                <ProtectedRoute>
                  <SmokingRecovery />
                </ProtectedRoute>
              }
            />
            <Route
              path="/extension-data"
              element={
                <ProtectedRoute>
                  <ExtensionData />
                </ProtectedRoute>
              }
            />
            <Route
              path="/todo"
              element={
                <ProtectedRoute>
                  <TodoList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/note-keeping"
              element={
                <ProtectedRoute>
                  <WindowsTopics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/life"
              element={
                <ProtectedRoute>
                  <Life />
                </ProtectedRoute>
              }
            />
            <Route path="/site-map" element={<SiteMap />} />
            <Route path="/windows-topics" element={<Navigate to="/note-keeping" replace />} />
          </Routes>
        </Container>
        <AppFooter />
      </div>
    </AuthProvider>
  )
}

export default App
