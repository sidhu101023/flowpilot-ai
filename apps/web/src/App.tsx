import { BrowserRouter } from 'react-router-dom';
import { AdminProvider } from '@/app/providers/AdminContext';
import { AuthProvider } from '@/app/providers/AuthContext';
import { PortalProvider } from '@/app/providers/PortalContext';
import { AppRouter } from '@/app/router/AppRouter';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortalProvider>
          <AdminProvider>
            <AppRouter />
          </AdminProvider>
        </PortalProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
