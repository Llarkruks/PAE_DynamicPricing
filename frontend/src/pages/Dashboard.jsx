import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { API, authHeaders } from "../auth";
import "./Dashboard.css";

const sports = {
  football: "Fútbol",
  basketball: "Baloncesto",
  tennis: "Tenis",
  running: "Running"
};

const sportIcons = {
  football: "sports_soccer",
  basketball: "sports_basketball",
  tennis: "sports_tennis",
  running: "directions_run"
};

const categories = {
  general: "Entrada general",
  premium: "Entrada premium",
  vip: "Entrada VIP",
  standard: "Entrada estándar",
  premium_registration: "Inscripción premium",
  day_session: "Sesión de día",
  evening_session: "Sesión de tarde"
};

const numericValue = value => value == null || value === ""
  ? null
  : Number.isFinite(Number(value))
    ? Number(value)
    : null;

const euro = value => numericValue(value) === null
  ? "—"
  : new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency: "EUR"
    }).format(numericValue(value));

const percent = value => numericValue(value) === null
  ? "—"
  : new Intl.NumberFormat("es-ES", {
      maximumFractionDigits: 1
    }).format(numericValue(value));

function latestHistoryEntry(event) {
  const history = Array.isArray(event.history) ? [...event.history] : [];
  const sortedHistory = history.sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    if (!Number.isFinite(timeA) || !Number.isFinite(timeB)) return 0;
    return timeA - timeB;
  });
  return sortedHistory[sortedHistory.length - 1];
}

function getLatestAnalysis(event) {
  const entry = latestHistoryEntry(event);
  const custom = entry?.custom || event.custom || {};
  const recommendation = entry?.recommendedPrice
    ?? (event.lastPdeResult?.status === "ok"
      ? event.lastPdeResult.recommendation?.price
      : null)
    ?? (event.lastResult?.status === "ok"
      ? event.lastResult.optimal?.price
      : null);
  const capacity = numericValue(custom.category_capacity);
  const remaining = numericValue(custom.remaining_capacity);
  const occupancy = capacity > 0
    && remaining >= 0
    && remaining <= capacity
    ? ((capacity - remaining) / capacity) * 100
    : null;
  const hasSavedResult = Boolean(entry || event.lastPdeResult || event.lastResult);

  return {
    entry,
    custom,
    recommendation,
    occupancy,
    currentPrice: custom.current_price,
    category: entry?.ticketCategory || event.ticketCategory,
    timestamp: entry?.createdAt || (hasSavedResult ? event.updatedAt : null)
  };
}

function formatAnalysisDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("es-ES", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    axios.get(`${API}/api/v7/events`, { headers: authHeaders() })
      .then(response => {
        if (active) setEvents(Array.isArray(response.data) ? response.data : []);
      })
      .catch(() => {
        if (active) {
          setError("No se pudieron cargar los eventos guardados. Comprueba la conexión con el backend.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const eventOptions = useMemo(() => events.map(event => ({
    ...event,
    latest: getLatestAnalysis(event)
  })), [events]);
  const selectedEvent = eventOptions.find(event => event.id === selectedId);
  const recentRecommendations = useMemo(() => eventOptions
    .filter(event => numericValue(event.latest.recommendation) !== null)
    .sort((a, b) => {
      const timeA = Date.parse(a.latest.timestamp);
      const timeB = Date.parse(b.latest.timestamp);
      if (!Number.isFinite(timeA)) return Number.isFinite(timeB) ? 1 : 0;
      if (!Number.isFinite(timeB)) return -1;
      return timeB - timeA;
    })
    .slice(0, 5), [eventOptions]);

  return (
    <main className="home-page">
      <header className="home-header">
        <div>
          <div className="dashboard-eyebrow">STADIUM IQ / DECISIÓN DE PRECIO</div>
          <h1>¿Qué evento quieres <span>optimizar?</span></h1>
          <p>Selecciona un evento o crea uno nuevo para obtener una recomendación de precio.</p>
        </div>
      </header>

      <section className="home-actions" aria-label="Comenzar una decisión de precio">
        <article className="home-action-card home-action-create">
          <span className="material-symbols-outlined" aria-hidden="true">add_circle</span>
          <div>
            <h2>Crear nuevo evento</h2>
            <p>Configura el deporte, el inventario y los datos comerciales para obtener una recomendación.</p>
          </div>
          <Link to="/multisport" className="home-action-button">
            Crear evento
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </Link>
        </article>

        <article className="home-action-card home-action-update">
          <span className="material-symbols-outlined" aria-hidden="true">edit_calendar</span>
          <div>
            <h2>Actualizar un evento</h2>
            <p>Recupera un evento guardado, actualiza sus datos y calcula una nueva recomendación.</p>
          </div>
          <label className="home-event-select">
            <span className="visually-hidden">Seleccionar evento guardado</span>
            <select
              value={selectedId}
              onChange={event => setSelectedId(event.target.value)}
              disabled={loading || events.length === 0}
            >
              <option value="">
                {loading ? "Cargando eventos..." : "Selecciona un evento guardado"}
              </option>
              {events.map(event => (
                <option key={event.id} value={event.id}>
                  {event.eventName || "Evento sin nombre"} · {sports[event.sport] || event.sport || "Deporte"}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="home-action-button home-action-button-secondary"
            disabled={!selectedEvent}
            onClick={() => navigate(`/multisport?eventId=${encodeURIComponent(selectedEvent.id)}`)}
          >
            Actualizar y optimizar
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </button>
        </article>
      </section>

      {error && <div className="home-error" role="alert">{error}</div>}

      <section className="home-recent" aria-labelledby="home-recent-title">
        <div className="home-section-heading">
          <div>
            <div className="dashboard-eyebrow">SEGUIMIENTO</div>
            <h2 id="home-recent-title">Últimas recomendaciones guardadas</h2>
            <p>Son resultados históricos del último análisis guardado; no indican que el precio siga vigente.</p>
          </div>
          <Link to="/history" className="home-all-events-link">
            Ver todos los eventos
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </Link>
        </div>

        {loading ? (
          <div className="home-state" role="status">Cargando recomendaciones guardadas…</div>
        ) : recentRecommendations.length > 0 ? (
          <div className="home-recommendation-list">
            {recentRecommendations.map(event => {
              const { latest } = event;
              const currentPrice = numericValue(latest.currentPrice);
              const recommendedPrice = numericValue(latest.recommendation);
              const difference = currentPrice !== null
                ? recommendedPrice - currentPrice
                : null;
              const differencePercent = currentPrice > 0 && difference !== null
                ? (difference / currentPrice) * 100
                : null;
              const analysisDate = formatAnalysisDate(latest.timestamp);

              return (
                <article className="home-recommendation" key={event.id}>
                  <div className="home-recommendation-event">
                    <span className="material-symbols-outlined" aria-hidden="true">
                      {sportIcons[event.sport] || "sports"}
                    </span>
                    <div>
                      <h3>{event.eventName || "Evento sin nombre"}</h3>
                      <p>
                        {sports[event.sport] || event.sport || "Deporte no especificado"}
                        {" · "}
                        {categories[latest.category] || latest.category || "Categoría no especificada"}
                      </p>
                    </div>
                  </div>

                  <div className="home-recommendation-price">
                    <small>Último precio recomendado</small>
                    <strong>{euro(recommendedPrice)}</strong>
                  </div>

                  <div className="home-recommendation-details">
                    <div>
                      <small>Precio registrado en el análisis</small>
                      <strong>{euro(currentPrice)}</strong>
                    </div>
                    <div>
                      <small>Variación frente al precio registrado</small>
                      <strong>
                        {difference === null
                          ? "No disponible"
                          : `${difference > 0 ? "+" : ""}${euro(difference)}${
                              differencePercent === null
                                ? ""
                                : ` · ${differencePercent > 0 ? "+" : ""}${percent(differencePercent)} %`
                            }`}
                      </strong>
                    </div>
                    <div>
                      <small>Ocupación del análisis</small>
                      <strong>{latest.occupancy === null ? "—" : `${percent(latest.occupancy)} %`}</strong>
                    </div>
                    {analysisDate && (
                      <div>
                        <small>Fecha del análisis</small>
                        <strong>{analysisDate}</strong>
                      </div>
                    )}
                  </div>

                  <Link
                    className="home-update-link"
                    to={`/multisport?eventId=${encodeURIComponent(event.id)}`}
                  >
                    Actualizar y optimizar
                    <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                  </Link>
                </article>
              );
            })}
          </div>
        ) : error ? (
          <div className="home-state">
            No se muestran recomendaciones hasta recuperar los eventos guardados.
          </div>
        ) : events.length === 0 ? (
          <div className="home-empty">
            <span className="material-symbols-outlined" aria-hidden="true">event_available</span>
            <h3>Empieza por tu primer evento</h3>
            <p>Configura un evento deportivo y obtén una recomendación de precio con los datos que introduces.</p>
            <Link to="/multisport" className="home-action-button">
              Crear primer evento
              <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
            </Link>
          </div>
        ) : (
          <div className="home-empty home-empty-compact">
            <span className="material-symbols-outlined" aria-hidden="true">query_stats</span>
            <h3>Aún no hay recomendaciones guardadas</h3>
            <p>Selecciona un evento guardado para actualizarlo o crea uno nuevo para empezar.</p>
            <Link to="/multisport" className="home-action-button">
              Obtener recomendación
              <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
            </Link>
          </div>
        )}
      </section>

      <footer className="home-disclaimer">
        <span className="material-symbols-outlined" aria-hidden="true">info</span>
        <p>Las recomendaciones son estimaciones experimentales basadas en datos sintéticos. Actualiza los datos antes de decidir y revisa la recomendación con criterio comercial.</p>
      </footer>
    </main>
  );
}
