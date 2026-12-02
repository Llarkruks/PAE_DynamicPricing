
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate
} from "react-router-dom";

import Sidebar from "./Sidebar";
import Dashboard from "./pages/Dashboard";
import Simulator from "./pages/Simulator";
import Multisport from "./pages/Multisport";
import Validation from "./pages/Validation";
import History from "./pages/History";
import Auth from "./pages/Auth";
import { loadCurrentUser, logout } from "./auth";

import "./App.css";

function AppContent() {
  const [user, setUser] = useState(undefined);
  const [authError, setAuthError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    loadCurrentUser()
      .then(setUser)
      .catch(() => {
        setAuthError("No se pudo conectar con el backend. Comprueba que esté iniciado.");
        setUser(null);
      });
  }, []);

  if (user === undefined) {
    return (
      <main className="app-loading">
        <span className="material-symbols-outlined">hourglass_top</span>
        <p>Cargando STADIUM IQ...</p>
      </main>
    );
  }
  if (!user) {
    return (
      <Auth
        onAuthenticated={authenticatedUser => {
          setAuthError("");
          setUser(authenticatedUser);
        }}
        initialError={authError}
      />
    );
  }

  async function handleLogout() {
    let logoutError = "";
    try {
      await logout();
    } catch {
      logoutError = "La sesión se cerró en este dispositivo, pero no se pudo notificar al servicio.";
    } finally {
      setAuthError(logoutError);
      setUser(null);
      navigate("/login", { replace: true });
    }
  }

  return (
    <div className="stadium-app">
      <Sidebar user={user} onLogout={handleLogout} />

      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/login" element={<Navigate to="/" replace />} />

        <Route
          path="/multisport"
          element={<Multisport />}
        />

        <Route
          path="/simulator"
          element={<Simulator />}
        />

        <Route
          path="/validation"
          element={<Validation />}
        />

        <Route
          path="/history"
          element={<History />}
        />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
