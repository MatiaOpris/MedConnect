import React from 'react'
import { Outlet } from 'react-router-dom'
import { Header } from './Header'
import { Container } from './Container'

interface AppLayoutProps {
  children?: React.ReactNode
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-muted text-foreground">
      {/* Universal Responsive Header */}
      <Header />

      {/* Main Content Area */}
      <main className="flex-1" role="main">
        <Container>
          {children || <Outlet />}
        </Container>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">MedConnect</span>
            <span>&bull;</span>
            <span>Medical Portal System &copy; {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="hover:text-slate-800 transition-colors">Privacy Policy</span>
            <span className="hover:text-slate-800 transition-colors">Terms of Service</span>
            <span className="hover:text-slate-800 transition-colors">Support & Help</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
