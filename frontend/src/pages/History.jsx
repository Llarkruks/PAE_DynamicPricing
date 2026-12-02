import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useLocation } from "react-router-dom";
import { API, authHeaders } from "../auth";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import "./History.css";

const euro = value => value == null || value === ""
  ? "—"
  : new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR"
  }).format(value);

const fmt = (value, decimals = 1) => value == null || value === ""
  ? "—"
  : new Intl.NumberFormat("es-ES", {
    maximumFractionDigits: decimals
  }).format(value);

const numericValue = value => value == null || value === ""
  ? null
  : Number.isFinite(Number(value))
    ? Number(value)
    : null;

const levelName = (value, levels) => {
  const numericValue = Number(value);
  const level = levels.find(([index]) => numericValue === index);
  return level?.[1] || value;
};

const sportName = {
  football: "Fútbol",
  basketball: "Baloncesto",
  tennis: "Tenis",
  running: "Running"
};

const categoryName = value => ({
  general: "Entrada general",
  premium: "Entrada premium",
  standard: "Entrada estándar",
  vip: "Entrada VIP",
  premium_registration: "Inscripción premium",
  day_session: "Sesión de día",
  evening_session: "Sesión de tarde"
}[String(value).toLowerCase()] || (value ? String(value) : "No especificado"));

function latestHistoryEntry(event) {
  const history = Array.isArray(event.history) ? [...event.history] : [];
  history.sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    if (!Number.isFinite(timeA) || !Number.isFinite(timeB)) return 0;
    return timeA - timeB;
  });
  return history[history.length - 1];
}

export default function History() {
  const location = useLocation();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [expandedEntryId, setExpandedEntryId] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);
  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const selected = events.find(event => event.id === selectedId);
  const selectedHistory = selected && Array.isArray(selected.history)
    ? [...selected.history].sort((a, b) => {
        const timeA = Date.parse(a.createdAt);
        const timeB = Date.parse(b.createdAt);
        if (!Number.isFinite(timeA) || !Number.isFinite(timeB)) return 0;
        return timeA - timeB;
      })
    : [];
  const latestEntry = selectedHistory[selectedHistory.length - 1];
  const selectedSnapshot = latestEntry?.custom || selected?.custom || {};
  const selectedCurrentPrice = latestEntry?.custom?.current_price
    ?? selected?.custom?.current_price;
  const capacity = Number(selectedSnapshot.category_capacity);
  const remaining = Number(selectedSnapshot.remaining_capacity);
  const selectedOccupancy = Number.isFinite(capacity)
    && capacity > 0
    && Number.isFinite(remaining)
    && remaining >= 0
    && remaining <= capacity
    ? ((capacity - remaining) / capacity) * 100
    : null;
  const evolutionData = selectedHistory
    .map(entry => {
      const timestamp = new Date(entry.createdAt).getTime();
      const currentPrice = entry.custom?.current_price;
      const recommendedPrice = entry.recommendedPrice;
      const currentPriceValue = currentPrice == null || currentPrice === ""
        ? null
        : Number(currentPrice);
      const recommendedPriceValue = recommendedPrice == null || recommendedPrice === ""
        ? null
        : Number(recommendedPrice);
      return {
        timestamp,
        date: Number.isFinite(timestamp)
          ? new Intl.DateTimeFormat("es-ES", {
              day: "2-digit",
              month: "short"
            }).format(new Date(timestamp))
          : "",
        currentPrice: Number.isFinite(currentPriceValue) ? currentPriceValue : null,
        recommendedPrice: Number.isFinite(recommendedPriceValue) ? recommendedPriceValue : null
      };
    })
    .filter(entry => Number.isFinite(entry.timestamp)
      && (entry.currentPrice !== null || entry.recommendedPrice !== null))
    .sort((a, b) => a.timestamp - b.timestamp);

  useEffect(() => {
    let active = true;
    axios.get(`${API}/api/v7/events`, { headers: authHeaders() })
      .then(response => {
        if (active) {
          const nextEvents = Array.isArray(response.data) ? response.data : [];
          setEvents(nextEvents);
          const requestedId = location.state?.selectedId;
          if (requestedId && nextEvents.some(event => event.id === requestedId)) {
            setSelectedId(requestedId);
          }
        }
      })
      .catch(() => {
        if (active) setError("No se pudo cargar tu historial. Comprueba la conexión con el backend.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location.state?.selectedId]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return events
      .filter(event => {
        const matchesSearch = !query
          || [event.eventName, sportName[event.sport], categoryName(event.ticketCategory)]
            .some(value => String(value || "").toLocaleLowerCase("es").includes(query));
        return matchesSearch && (sportFilter === "all" || event.sport === sportFilter);
      })
      .sort((a, b) => {
        if (sort === "name") {
          return String(a.eventName || "").localeCompare(String(b.eventName || ""), "es");
        }
        if (sort === "recommendations") {
          return (b.history?.length || 0) - (a.history?.length || 0);
        }
        const aUpdated = new Date(
          latestHistoryEntry(a)?.createdAt || a.updatedAt || 0
        ).getTime();
        const bUpdated = new Date(
          latestHistoryEntry(b)?.createdAt || b.updatedAt || 0
        ).getTime();
        return bUpdated - aUpdated;
      });
  }, [events, search, sportFilter, sort]);

  function deleteEvent() {
    if (!selected) {
      return;
    }

    setActionLoading(true);
    axios.delete(`${API}/api/v7/events/${selected.id}`, { headers: authHeaders() })
      .then(() => {
        setEvents(events.filter(event => event.id !== selected.id));
        setSelectedId("");
        setExpandedEntryId("");
        setConfirmAction(null);
      })
      .catch(() => setError("No se pudo borrar el evento. Inténtalo de nuevo."))
      .finally(() => setActionLoading(false));
  }

  function deleteEntry(entryId) {
    if (!selected) {
      return;
    }

    const nextEvents = events.map(event => (
      event.id === selected.id
        ? { ...event, history: (event.history || []).filter(entry => entry.id !== entryId) }
        : event
    ));
    setActionLoading(true);
    axios.put(`${API}/api/v7/events/${selected.id}`, {
      id: selected.id,
      payload: nextEvents.find(event => event.id === selected.id)
    }, { headers: authHeaders() }).then(() => {
      setEvents(nextEvents);
      setExpandedEntryId("");
      setConfirmAction(null);
    }).catch(() => setError("No se pudo borrar el cálculo. Inténtalo de nuevo."))
      .finally(() => setActionLoading(false));
  }

  const getCharacteristics = (custom, ticketCategory, entry) => [
    ["Días restantes al analizar", entry?.days, " días"],
    ["Ventas previstas", entry?.estimatedSales == null ? null : fmt(entry.estimatedSales), " entradas"],
    ["Ingresos previstos", entry?.estimatedRevenue == null ? null : euro(entry.estimatedRevenue)],
    ["Aforo", custom?.category_capacity == null ? null : fmt(custom.category_capacity, 0)],
    ["Entradas disponibles", custom?.remaining_capacity == null ? null : fmt(custom.remaining_capacity, 0)],
    ["Precio de referencia del evento", custom?.reference_price == null ? null : euro(custom.reference_price)],
    ["Precio registrado", custom?.current_price == null ? null : euro(custom.current_price)],
    ["Tipo de entrada", categoryName(ticketCategory)],
    ["Popularidad", levelName(custom?.popularity_index, [[0.25, "Baja"], [0.55, "Media"], [0.85, "Alta"]])],
    ["Importancia", levelName(custom?.event_importance, [[0.25, "Baja"], [0.55, "Media"], [0.85, "Alta"]])],
    ["Rivalidad", levelName(custom?.derby_rivalry_index, [[0.2, "Baja"], [0.5, "Media"], [0.85, "Alta"]])],
    ["Posición local", custom?.league_position_home],
    ["Posición visitante", custom?.league_position_away],
    ["Porcentaje de victorias", custom?.team_win_percentage == null || custom.team_win_percentage === ""
      ? null
      : `${fmt(Number(custom.team_win_percentage) * 100)} %`],
    ["Ranking del jugador", custom?.player_ranking],
    ["Ronda", custom?.tournament_round],
    ["Distancia", custom?.race_distance_km, " km"],
    ["Desnivel", custom?.elevation_gain_m, " m"]
  ].filter(([, value]) => value !== "" && value != null);

  return (
    <main className="history-main">
      <header className="history-header">
        <div className="ms-eyebrow">STADIUM IQ / SEGUIMIENTO</div>
        <h1>Mis <span>eventos</span></h1>
        <p>Consulta las recomendaciones guardadas y su evolución por evento.</p>
      </header>

      {loading ? (
        <section className="history-empty"><h2>Cargando historial...</h2></section>
      ) : error ? (
        <section className="history-empty">
          <span className="material-symbols-outlined">error_outline</span>
          <h2>No se pudo cargar el historial</h2>
          <p>{error}</p>
        </section>
      ) : !events.length ? (
        <section className="history-empty">
          <span className="material-symbols-outlined">history</span>
          <h2>Aún no hay eventos guardados</h2>
          <p>Calcula una recomendación en el simulador y guárdala para verla aquí.</p>
        </section>
      ) : (
        <div className="history-layout">
          {error && <div className="history-action-error" role="alert">{error}</div>}
          <aside className="history-events">
            <h2>Eventos guardados</h2>
            <label className="history-search">
              <span className="visually-hidden">Buscar eventos</span>
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Buscar evento..."
              />
            </label>
            <label className="history-filter">
              <span className="visually-hidden">Filtrar por deporte</span>
              <select value={sportFilter} onChange={event => setSportFilter(event.target.value)}>
                <option value="all">Todos los deportes</option>
                {Object.entries(sportName).map(([id, name]) => (
                  <option value={id} key={id}>{name}</option>
                ))}
              </select>
            </label>
            <label className="history-filter">
              <span className="visually-hidden">Ordenar eventos</span>
              <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="recent">Último análisis</option>
                <option value="name">Nombre del evento</option>
                <option value="recommendations">Número de análisis</option>
              </select>
            </label>
            {filteredEvents.map(event => {
              const latest = latestHistoryEntry(event);
              const snapshot = latest?.custom || event.custom || {};
              const lastRecommendation = latest?.recommendedPrice
                ?? (event.lastPdeResult?.status === "ok"
                  ? event.lastPdeResult.recommendation?.price
                  : null)
                ?? (event.lastResult?.status === "ok"
                  ? event.lastResult.optimal?.price
                  : null);
              return (
              <button
                type="button"
                key={event.id}
                className={event.id === selectedId ? "selected" : ""}
                onClick={() => {
                  setSelectedId(event.id);
                  setExpandedEntryId("");
                }}
              >
                <strong>{event.eventName}</strong>
                <small>
                  {sportName[event.sport] || event.sport || "Deporte no especificado"}
                  {" · "}
                  {categoryName(latest?.ticketCategory || event.ticketCategory)}
                </small>
                <span className="history-event-prices">
                  <span>
                    <small>Recomendado</small>
                    <strong>{lastRecommendation == null ? "—" : euro(lastRecommendation)}</strong>
                  </span>
                  <span>
                    <small>Registrado</small>
                    <strong>{snapshot.current_price == null ? "—" : euro(snapshot.current_price)}</strong>
                  </span>
                </span>
                <small>
                  {event.history?.length === 1
                    ? "1 recomendación guardada"
                    : `${event.history?.length || 0} recomendaciones guardadas`}
                </small>
              </button>
              );
            })}
            {filteredEvents.length === 0 && (
              <p className="history-filter-empty">No hay eventos que coincidan con la búsqueda.</p>
            )}
          </aside>

          {selected ? (
            <section className="history-detail">
              <div className="ms-eyebrow">HISTORIAL DEL EVENTO</div>
              <div className="history-detail-heading">
                <div>
                  <h2>{selected.eventName}</h2>
                </div>
                <div className="history-detail-actions">
                  <Link
                    className="history-update-link"
                    to={`/multisport?eventId=${encodeURIComponent(selected.id)}`}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">edit</span>
                    Actualizar y optimizar
                  </Link>
                  <Link
                    className="history-compare-link"
                    to={`/validation?eventId=${encodeURIComponent(selected.id)}`}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">compare_arrows</span>
                    Comparar estrategias
                  </Link>
                  <button
                    type="button"
                    className="history-delete-button"
                    onClick={() => setConfirmAction({
                      type: "event",
                      title: "¿Borrar este evento?",
                      message: `Se eliminará "${selected.eventName}" y todo su historial.`
                    })}
                    disabled={actionLoading}
                  >
                    <span className="material-symbols-outlined">delete</span>
                    Borrar evento
                  </button>
                </div>
              </div>
              <section className="history-event-summary" aria-label="Resumen del evento">
                <div>
                  <small>Deporte</small>
                  <strong>{sportName[selected.sport] || selected.sport || "—"}</strong>
                </div>
                <div>
                  <small>Categoría</small>
                  <strong>{categoryName(latestEntry?.ticketCategory || selected.ticketCategory)}</strong>
                </div>
                <div>
                  <small>Última recomendación guardada</small>
                  <strong>{latestEntry ? euro(latestEntry.recommendedPrice) : "Sin recomendación"}</strong>
                </div>
                <div>
                  <small>Precio actual registrado</small>
                  <strong>{euro(selectedCurrentPrice)}</strong>
                </div>
                <div>
                  <small>Variación frente al precio registrado</small>
                  <strong>
                    {numericValue(latestEntry?.recommendedPrice) == null
                      || numericValue(selectedCurrentPrice) == null
                      ? "—"
                      : `${numericValue(latestEntry.recommendedPrice) - numericValue(selectedCurrentPrice) > 0 ? "+" : ""}${euro(numericValue(latestEntry.recommendedPrice) - numericValue(selectedCurrentPrice))}`}
                  </strong>
                </div>
                <div className="history-summary-occupancy">
                  <small>Ocupación registrada</small>
                  <strong>{selectedOccupancy == null ? "—" : `${fmt(selectedOccupancy)} %`}</strong>
                  <div
                    className="history-occupancy-track"
                    role="progressbar"
                    aria-label="Ocupación registrada"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={selectedOccupancy == null ? 0 : Math.round(selectedOccupancy)}
                  >
                    <span style={{ width: `${selectedOccupancy ?? 0}%` }} />
                  </div>
                </div>
                <div>
                  <small>Fecha del último análisis</small>
                  <strong>
                    {latestEntry?.createdAt
                      ? new Date(latestEntry.createdAt).toLocaleString("es-ES")
                      : "Sin análisis registrado"}
                  </strong>
                </div>
              </section>
              {evolutionData.length > 1 ? (
                <section className="history-evolution" aria-label="Evolución de precios guardados">
                  <div className="history-evolution-heading">
                    <div>
                      <h3>Evolución de precios</h3>
                      <p>Solo incluye precios actuales y recomendaciones guardados en cada análisis.</p>
                    </div>
                    <div className="history-chart-legend">
                      <span><i className="history-current-legend" /> Precio actual registrado</span>
                      <span><i className="history-recommended-legend" /> Precio recomendado</span>
                    </div>
                  </div>
                  <div className="history-evolution-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={evolutionData} margin={{ top: 12, right: 18, bottom: 4, left: 8 }}>
                        <CartesianGrid stroke="#34415b" strokeDasharray="4 4" />
                        <XAxis dataKey="date" tick={{ fill: "#aebbd2", fontSize: 13 }} />
                        <YAxis
                          width={76}
                          tick={{ fill: "#aebbd2", fontSize: 13 }}
                          tickFormatter={value => euro(value)}
                        />
                        <Tooltip
                          contentStyle={{ background: "#18243a", border: "1px solid #536080", color: "#f0f2ff" }}
                          formatter={value => euro(value)}
                          labelFormatter={value => `Análisis: ${value}`}
                        />
                        <Line
                          type="monotone"
                          dataKey="currentPrice"
                          name="Precio actual registrado"
                          stroke="#77d7c0"
                          strokeWidth={2}
                          dot={{ r: 4 }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="recommendedPrice"
                          name="Precio recomendado"
                          stroke="#b6a8ff"
                          strokeWidth={2}
                          dot={{ r: 4 }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              ) : (
                <p className="history-analysis-count">
                  {selectedHistory.length === 1
                    ? "Un análisis registrado"
                    : selectedHistory.length === 0
                      ? "Sin recomendaciones guardadas"
                      : `${selectedHistory.length} recomendaciones guardadas`}
                </p>
              )}
              <div className="history-list">
                {[...selectedHistory].reverse().map(entry => {
                  const registeredPrice = numericValue(entry.custom?.current_price);
                  const recommendedPrice = numericValue(entry.recommendedPrice);
                  const priceDifference = registeredPrice !== null && recommendedPrice !== null
                    ? recommendedPrice - registeredPrice
                    : null;
                  const priceDifferencePercent = registeredPrice > 0 && priceDifference !== null
                    ? (priceDifference / registeredPrice) * 100
                    : null;
                  return (
                  <article className="history-entry" key={entry.id}>
                    <div className="history-entry-summary">
                      <div>
                        <strong>Precio recomendado: {euro(entry.recommendedPrice)}</strong>
                        <small>{entry.createdAt
                          ? new Date(entry.createdAt).toLocaleString("es-ES")
                          : "Fecha no disponible"}</small>
                      </div>
                      <div className="history-entry-adjustment">
                        <small>Variación frente al precio registrado</small>
                        <strong>
                          {priceDifference == null
                            ? "No disponible"
                            : `${priceDifference > 0 ? "+" : ""}${euro(priceDifference)}${
                                priceDifferencePercent == null
                                  ? ""
                                  : ` · ${priceDifferencePercent > 0 ? "+" : ""}${fmt(priceDifferencePercent)} %`
                              }`}
                        </strong>
                      </div>
                      <button
                        type="button"
                        className="history-entry-toggle"
                        aria-expanded={expandedEntryId === entry.id}
                        onClick={() => setExpandedEntryId(
                          expandedEntryId === entry.id ? "" : entry.id
                        )}
                      >
                        {expandedEntryId === entry.id
                          ? "Ocultar datos"
                          : "Ver datos de este cálculo"}
                        <span className="material-symbols-outlined">
                          {expandedEntryId === entry.id ? "expand_less" : "expand_more"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="history-entry-delete"
                        aria-label="Borrar cálculo"
                        title="Borrar cálculo"
                        onClick={() => setConfirmAction({
                          type: "entry",
                          entryId: entry.id,
                          title: "¿Borrar este cálculo?",
                          message: "Esta recomendación se eliminará del historial del evento."
                        })}
                        disabled={actionLoading}
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                    {expandedEntryId === entry.id && (
                      <div className="history-entry-characteristics">
                        {getCharacteristics(
                          entry.custom || {},
                          entry.ticketCategory,
                          entry
                        ).map(
                          ([label, value, suffix = ""]) => (
                            <div key={label}>
                              <small>{label}</small>
                              <strong>{value}{suffix}</strong>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </article>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="history-empty">
              <span className="material-symbols-outlined">touch_app</span>
              <h2>Selecciona un evento</h2>
              <p>Elige un evento de la lista para consultar su historial de simulaciones.</p>
            </section>
          )}
        </div>
      )}

      {confirmAction && (
        <div className="history-modal-backdrop" role="presentation">
          <section
            className="history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-modal-title"
          >
            <span className="material-symbols-outlined history-modal-icon">delete</span>
            <h2 id="history-modal-title">{confirmAction.title}</h2>
            <p>{confirmAction.message}</p>
            <div className="history-modal-actions">
              <button type="button" className="history-modal-cancel" onClick={() => setConfirmAction(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="history-modal-confirm"
                disabled={actionLoading}
                onClick={() => confirmAction.type === "event"
                  ? deleteEvent()
                  : deleteEntry(confirmAction.entryId)}
              >
                Borrar
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
