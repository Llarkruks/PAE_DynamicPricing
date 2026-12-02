import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authenticate } from "../auth";
import "./Auth.css";

export default function Auth({ onAuthenticated, initialError = "" }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const user = await authenticate(mode === "login" ? "login" : "register", {
        email,
        password
      });
      onAuthenticated(user);
      navigate("/", { replace: true });
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? "La contraseña debe tener al menos 6 caracteres."
          : detail ||
            (!requestError.response
              ? "No se pudo conectar con el backend. Comprueba que esté iniciado."
              : "No se pudo completar la operación.")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="STADIUM IQ">
        <div className="auth-brand">
          <span className="material-symbols-outlined" aria-hidden="true">stadium</span>
          <strong>STADIUM<span>IQ</span></strong>
        </div>

        <div className="auth-story-copy">
          <div className="auth-eyebrow">SPORTS REVENUE INTELLIGENCE</div>
          <h1>Inteligencia de precios <span>para el deporte.</span></h1>
          <p>
            Predice la demanda, optimiza tus ingresos y toma mejores decisiones
            de precio para cada evento.
          </p>
        </div>

        <svg
          className="auth-illustration"
          viewBox="0 0 760 420"
          role="img"
          aria-label="Ilustración original de un campo deportivo y un estadio"
        >
          <defs>
            <linearGradient id="pitch-glow" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#8d7cff" stopOpacity=".4" />
              <stop offset="1" stopColor="#35d2b0" stopOpacity=".12" />
            </linearGradient>
          </defs>
          <path d="M45 338 130 82h500l85 256Z" fill="url(#pitch-glow)" stroke="#8c81d8" strokeOpacity=".6" />
          <path d="m93 338 58-218h400l58 218M130 82l99 256m401-256L531 338M130 82l250 130 250-130M93 338l287-126 287 126" fill="none" stroke="#b6adff" strokeOpacity=".45" strokeWidth="2" />
          <ellipse cx="380" cy="212" rx="72" ry="38" fill="none" stroke="#c6bdff" strokeOpacity=".55" strokeWidth="2" />
          <circle cx="380" cy="212" r="5" fill="#70e0c3" />
          <path d="M180 64c35-30 90-46 200-46s165 16 200 46M142 51c50-39 127-58 238-58s188 19 238 58" fill="none" stroke="#9185e6" strokeOpacity=".5" strokeWidth="3" />
          <path d="M237 171c55 17 95 39 143 41s93-4 143-24" fill="none" stroke="#66dfc2" strokeLinecap="round" strokeWidth="4" strokeDasharray="2 12" />
          <circle cx="237" cy="171" r="7" fill="#d8d1ff" />
          <circle cx="523" cy="188" r="7" fill="#70e0c3" />
        </svg>

        <div className="auth-story-footer">
          <span><i /> Predicción de demanda</span>
          <span><i /> Optimización de precios</span>
          <span><i /> Evaluación de escenarios</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-form-content">
          <div className="auth-mobile-brand">
            <span className="material-symbols-outlined" aria-hidden="true">stadium</span>
            <strong>STADIUM<span>IQ</span></strong>
          </div>
          <div className="auth-eyebrow">ACCESO A LA PLATAFORMA</div>
          <h2>{mode === "login" ? "Bienvenido de nuevo" : "Crea tu cuenta"}</h2>
          <p className="auth-intro">
            {mode === "login"
              ? "Accede a tus eventos y recomendaciones guardadas."
              : "Crea tu cuenta para empezar a analizar tus eventos."}
          </p>

          <form onSubmit={submit}>
            <label htmlFor="auth-email">Correo electrónico</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="nombre@club.com"
            />
            <label htmlFor="auth-password">Contraseña</label>
            <div className="auth-password-field">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={mode === "register" ? 6 : undefined}
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder={mode === "register" ? "Mínimo 6 caracteres" : "Introduce tu contraseña"}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="auth-submit" type="submit" disabled={loading}>
              {loading
                ? "Validando acceso..."
                : mode === "login"
                  ? "Iniciar sesión"
                  : "Crear cuenta"}
              {!loading && <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>}
            </button>
          </form>
          <div className="auth-switch-row">
            <span>{mode === "login" ? "¿Aún no tienes cuenta?" : "¿Ya tienes una cuenta?"}</span>
            <button type="button" className="auth-switch" onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}>
              {mode === "login" ? "Crear cuenta" : "Iniciar sesión"}
            </button>
          </div>
          <p className="auth-caveat">
            Las recomendaciones son estimaciones experimentales basadas en datos sintéticos.
          </p>
        </div>
      </section>
    </main>
  );
}
