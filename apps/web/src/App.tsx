import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@/app/providers/AuthContext';
import { PortalProvider } from '@/app/providers/PortalContext';
import { AppRouter } from '@/app/router/AppRouter';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PortalProvider>
          <AppRouter />
        </PortalProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
