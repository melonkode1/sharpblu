import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { NotificationProvider } from './components/NotificationProvider';
import { LocationProvider } from './components/LocationProvider';
import { ThemeProvider } from './components/ThemeProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { Toaster } from 'sonner';
import { Button } from './components/ui/button';

// Pages
import Login from './pages/Login';
import CustomerDashboard from './pages/CustomerDashboard';
import ProviderDashboard from './pages/ProviderDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Profile from './pages/Profile';
import BookingDetails from './pages/BookingDetails';
import MyBookings from './pages/MyBookings';
import Explore from './pages/Explore';
import MyServices from './pages/MyServices';
import ServiceDetails from './pages/ServiceDetails';

function AppRoutes() {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      
      <Route path="/" element={
        <ProtectedRoute>
          <Layout>
            {profile?.role === 'customer' && <CustomerDashboard />}
            {profile?.role === 'provider' && <ProviderDashboard />}
            {profile?.role === 'admin' && <AdminDashboard />}
            {!profile?.role && (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-4">
                <h2 className="text-2xl font-bold mb-2">Welcome to ServiceHub</h2>
                <p className="text-muted-foreground mb-6">Your profile is being set up. Please wait a moment or try logging in again.</p>
                <Button onClick={() => window.location.reload()}>Refresh Page</Button>
              </div>
            )}
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/profile" element={
        <ProtectedRoute>
          <Layout>
            <Profile />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/my-bookings" element={
        <ProtectedRoute allowedRoles={['customer']}>
          <Layout>
            <MyBookings />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/explore" element={
        <ProtectedRoute allowedRoles={['customer']}>
          <Layout>
            <Explore />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/services/:id" element={
        <ProtectedRoute allowedRoles={['customer']}>
          <Layout>
            <ServiceDetails />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/my-services" element={
        <ProtectedRoute allowedRoles={['provider']}>
          <Layout>
            <MyServices />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="/bookings/:bookingId" element={
        <ProtectedRoute>
          <Layout>
            <BookingDetails />
          </Layout>
        </ProtectedRoute>
      } />

      {/* Role specific routes can be added here */}
      <Route path="/admin" element={
        <ProtectedRoute allowedRoles={['admin']}>
          <Layout>
            <AdminDashboard />
          </Layout>
        </ProtectedRoute>
      } />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <NotificationProvider>
            <LocationProvider>
              <AppRoutes />
              <Toaster position="top-center" richColors />
            </LocationProvider>
          </NotificationProvider>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}
