import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './features/auth/context/AuthContext'
import { LoginPage } from './features/auth/pages/LoginPage'
import { RegisterPage } from './features/auth/pages/RegisterPage'
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { AppLayout } from './components/layout/AppLayout'
import { RoleViewPage } from './features/dashboard/RoleViewPage'

const HomeRedirect: React.FC = () => {
  const { isAuthenticated } = useAuth()
  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Authentication Pages (Centered Layout) */}
          <Route
            path="/login"
            element={
              <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
                <LoginPage />
              </div>
            }
          />
          <Route
            path="/register"
            element={
              <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
                <RegisterPage />
              </div>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
                <ForgotPasswordPage />
              </div>
            }
          />
          <Route
            path="/reset-password"
            element={
              <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/20 to-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
                <ResetPasswordPage />
              </div>
            }
          />

          {/* Application Layout Pages (Issue #78: Header, Role-based Navigation, Container) */}
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* Patient navigation routes */}
            <Route
              path="/appointments"
              element={
                <RoleViewPage
                  title="My Appointments"
                  subtitle="Schedule and view past or upcoming medical consultations"
                  role="patient"
                  actionLabel="Book Appointment"
                />
              }
            />
            <Route
              path="/records"
              element={
                <RoleViewPage
                  title="Medical Records"
                  subtitle="Lab results, medical certificates, and diagnostic history"
                  role="patient"
                />
              }
            />
            <Route
              path="/prescriptions"
              element={
                <RoleViewPage
                  title="Prescriptions"
                  subtitle="Active and completed prescriptions prescribed by your physicians"
                  role="patient"
                />
              }
            />

            {/* Doctor navigation routes */}
            <Route
              path="/patients"
              element={
                <RoleViewPage
                  title="Patients Directory"
                  subtitle="Assigned patient roster, medical charts, and consult notes"
                  role="doctor"
                  actionLabel="New Patient Record"
                />
              }
            />
            <Route
              path="/schedule"
              element={
                <RoleViewPage
                  title="Daily Schedule"
                  subtitle="Shift times, consultation slots, and patient arrivals"
                  role="doctor"
                />
              }
            />
            <Route
              path="/consultations"
              element={
                <RoleViewPage
                  title="Consultation Orders"
                  subtitle="Active consultation notes, diagnostics, and prescriptions"
                  role="doctor"
                />
              }
            />

            {/* Admin navigation routes */}
            <Route
              path="/admin/users"
              element={
                <RoleViewPage
                  title="User Management"
                  subtitle="Manage accounts and permissions for doctors, staff, and patients"
                  role="admin"
                  actionLabel="Add New User"
                />
              }
            />
            <Route
              path="/admin/departments"
              element={
                <RoleViewPage
                  title="Clinics & Departments"
                  subtitle="Manage hospital wards, clinic branches, and medical facilities"
                  role="admin"
                />
              }
            />
            <Route
              path="/admin/analytics"
              element={
                <RoleViewPage
                  title="System Analytics"
                  subtitle="Platform telemetry, patient throughput, and system health"
                  role="admin"
                />
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
