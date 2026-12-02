
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { API, authHeaders } from "../auth";
import { Link, useLocation, useNavigate } from "react-router-dom";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import "./Multisport.css";

const SPORTS = [
  ["football", "Fútbol", "sports_soccer"],
  ["basketball", "Baloncesto", "sports_basketball"],
  ["tennis", "Tenis", "sports_tennis"],
  ["running", "Running", "directions_run"]
];

const euro = value => value == null || value === "" || !Number.isFinite(Number(value))
  ? "—"
  : new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency: "EUR"
    }).format(Number(value));

const fmt = (value, decimals = 1) => value == null || value === "" || !Number.isFinite(Number(value))
  ? "—"
  : new Intl.NumberFormat("es-ES", {
      maximumFractionDigits: decimals
    }).format(Number(value));

function sportContextSummary(sport, custom) {
  const present = value => value !== undefined && value !== null && value !== "";
  const yesNo = value => String(value) === "1" ? "Sí" : "No";
  const percent = value => `${fmt(Number(value) * 100)} %`;
  const fields = {
    football: [
      ["Rivalidad", custom.derby_rivalry_index, value => ({
        "0.2": "Baja",
        "0.5": "Media",
        "0.85": "Derbi / alta"
      }[String(value)] || fmt(value))],
      ["Posición del equipo local", custom.league_position_home, value => fmt(value, 0)],
      ["Posición del visitante", custom.league_position_away, value => fmt(value, 0)],
      ["Forma reciente", custom.recent_form_home_away, percent],
      ["Importancia clasificatoria", custom.league_stakes, percent],
      ["Jugadores destacados disponibles", custom.star_players_available, yesNo]
    ],
    basketball: [
      ["Porcentaje de victorias", custom.team_win_percentage, percent],
      ["Diferencia en la clasificación", custom.standings_difference, value => fmt(value, 0)],
      ["Fase de playoffs", custom.playoff_phase, value => ({
        regular: "Temporada regular",
        play_in: "Play-in",
        quarterfinal: "Cuartos",
        semifinal: "Semifinal",
        final: "Final"
      }[value] || value)],
      ["Partido consecutivo", custom.back_to_back_game, yesNo],
      ["Rivalidad", custom.rivalry_index, percent]
    ],
    tennis: [
      ["Ranking del jugador principal", custom.player_ranking, value => fmt(value, 0)],
      ["Ronda del torneo", custom.tournament_round, value => ({
        R32: "Ronda de 32",
        R16: "Octavos",
        QF: "Cuartos",
        SF: "Semifinal",
        F: "Final"
      }[value] || value)],
      ["Jugadores confirmados", custom.players_confirmed, yesNo],
      ["Modalidad", custom.singles_doubles, value => ({
        singles: "Individual",
        doubles: "Dobles"
      }[value] || value)],
      ["Categoría del torneo", custom.tournament_category, value => String(value).replace(/_/g, " ")],
      ["Horario de la sesión", custom.session_schedule, value => value === "day" ? "Día" : value === "evening" ? "Tarde/noche" : value]
    ],
    running: [
      ["Distancia", custom.race_distance_km, value => `${fmt(value)} km`],
      ["Desnivel positivo", custom.elevation_gain_m, value => `${fmt(value, 0)} m`],
      ["Dificultad del recorrido", custom.route_difficulty, percent],
      ["Servicios incluidos", custom.participant_services, yesNo]
    ]
  };

  return (fields[sport] || [])
    .filter(([, value]) => present(value))
    .map(([label, value, format]) => ({ label, value: format(value) }));
}

const categoryName = value => ({
  general: "Entrada general",
  premium: "Entrada premium",
  vip: "Entrada VIP",
  standard: "Entrada estándar",
  premium_registration: "Inscripción premium",
  day_session: "Sesión de día",
  evening_session: "Sesión de tarde"
}[String(value).toLowerCase()] || String(value));

const emptyCustom = () => ({
  category_capacity: "",
  remaining_capacity: "",
  current_price: "",
  reference_price: "",
  popularity_index: "",
  event_importance: "",
  derby_rivalry_index: "",
  league_position_home: "",
  league_position_away: "",
  recent_form_home_away: "",
  league_stakes: "",
  star_players_available: "",
  team_win_percentage: "",
  standings_difference: "",
  playoff_phase: "",
  back_to_back_game: "",
  rivalry_index: "",
  player_ranking: "",
  tournament_round: "",
  players_confirmed: "",
  singles_doubles: "",
  tournament_category: "",
  session_schedule: "",
  race_distance_km: "",
  elevation_gain_m: "",
  route_difficulty: "",
  registration_deadline_days: "",
  registration_tier: "",
  participant_services: ""
});

const CUSTOM_CATEGORICAL_FIELDS = [
  "tournament_round",
  "playoff_phase",
  "singles_doubles",
  "tournament_category",
  "session_schedule",
  "registration_tier",
  "route_difficulty"
];

function Icon({ name, size = 20 }) {
  return (
    <span
      className="material-symbols-outlined"
      style={{ fontSize: size }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

function Card({ title, value, detail }) {
  return (
    <div className="ms-card">
      <p>{title}</p>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

export default function Multisport() {
  const location = useLocation();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [sport, setSport] = useState("");
  const [days, setDays] = useState("");
  const [model, setModel] = useState("rate");
  const [chart, setChart] = useState("revenue");

  const [result, setResult] = useState(null);

  // Estados para Programación Dinámica Estocástica
  const [pdeResult, setPdeResult] = useState(null);
  const [pdeLoading, setPdeLoading] = useState(false);
  const [pdeError, setPdeError] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [customCategories, setCustomCategories] = useState([]);
  const [customCategory, setCustomCategory] = useState("");
  const [eventName, setEventName] = useState("");
  const [custom, setCustom] = useState(emptyCustom);
  const [eventMode, setEventMode] = useState("new");
  const [setupStep, setSetupStep] = useState(0);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [savedEvents, setSavedEvents] = useState([]);
  const [configLoading, setConfigLoading] = useState(true);

  const currentSavedEvent = savedEvents.find(
    event => event.id === selectedEventId
  );

  function resetEventForm() {
    setEventName("");
    setSport("");
    setCustomCategory("");
    setCustom(emptyCustom());
    setDays("");
    setSelectedEventId("");
    setEventMode("new");
    setSetupStep(0);
    setResult(null);
    setPdeResult(null);
    setPdeError("");
    setError("");
    setSavedFeedback(false);
  }

  const loadSavedEvent = useCallback(event => {
    setSelectedEventId(event.id);
    setEventMode("existing");
    setEventName(event.eventName);
    setSport(event.sport);
    setCustomCategory(event.ticketCategory || "");
    setDays(event.days ?? "");
    setModel(event.model || "rate");
    setCustom({ ...emptyCustom(), ...(event.custom || {}) });
    setResult(null);
    setPdeResult(null);
    setPdeError("");
    setSetupStep(1);
    setError("");
    setSavedFeedback(false);
  }, []);

  useEffect(() => {
    let active = true;
    const requestedEventId = new URLSearchParams(location.search).get("eventId");

    axios.get(`${API}/api/v7/events`, { headers: authHeaders() })
      .then(response => {
        if (!active) return;
        const events = Array.isArray(response.data) ? response.data : [];
        setSavedEvents(events);
        const requestedEvent = events.find(event => event.id === requestedEventId);
        if (requestedEvent) loadSavedEvent(requestedEvent);
      })
      .catch(() => {
        if (active) setError("No se pudieron cargar tus eventos guardados.");
      });

    return () => {
      active = false;
    };
  }, [location.search, loadSavedEvent]);

  async function saveEvent() {
    if (!result || !eventName.trim() || saving) return;
    setSaving(true);

    const now = new Date().toISOString();

    const id = selectedEventId ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `event-${savedEvents.length + 1}`);

    const previous = savedEvents.find(event => event.id === id);

    const primaryPdeRecommendation =
      pdeResult?.status === "ok"
        ? pdeResult.recommendation
        : null;

    const historyEntry = {
      id: `${id}-${now}`,
      createdAt: now,
      ticketCategory: activeCustomCategory,
      recommendedPrice: primaryPdeRecommendation?.price ?? result.optimal?.price ?? null,
      referencePrice: result.reference?.price ?? null,
      estimatedSales: primaryPdeRecommendation?.expected_sales_next_day ?? result.optimal?.sales ?? null,
      estimatedRevenue: primaryPdeRecommendation?.expected_revenue_next_day ?? result.optimal?.revenue ?? null,
      model,
      strategy: primaryPdeRecommendation
        ? "xgboost_pde"
        : "xgboost_immediate",
      expectedTotalRevenue:
        primaryPdeRecommendation?.expected_total_revenue ?? null,
      custom: { ...custom },
      days
    };

    const savedEvent = {
      id,
      eventName: eventName.trim(),
      sport,
      ticketCategory: activeCustomCategory,
      days,
      model,
      custom: { ...custom },
      lastResult: result,
      lastPdeResult: pdeResult?.status === "ok"
        ? pdeResult
        : null,
      updatedAt: now,
      history: [...(previous?.history || []), historyEntry]
    };

    const nextEvents = [
      ...savedEvents.filter(event => event.id !== id),
      savedEvent
    ];

    try {
      await axios.put(
        `${API}/api/v7/events/${id}`,
        {
          id,
          payload: savedEvent
        },
        { headers: authHeaders() }
      );

      setSavedEvents(nextEvents);
      setSelectedEventId(id);
      setEventMode("existing");
      setError("");
      setSavedFeedback(true);
    } catch {
      setError("No se pudo guardar el evento.");
    } finally {
      setSaving(false);
    }
  }

  function continueToSpecificData() {
    const invalidField = formRef.current?.querySelector(":invalid");
    if (invalidField) {
      invalidField.reportValidity();
      setError("Completa o corrige el campo señalado para continuar.");
      return;
    }

    const capacity = Number(custom.category_capacity);
    const remaining = Number(custom.remaining_capacity);
    const referencePrice = Number(custom.reference_price);
    const currentPrice = Number(custom.current_price);
    const popularity = Number(custom.popularity_index);
    const importance = Number(custom.event_importance);

    if (!sport) {
      setError("Selecciona un deporte para continuar.");
      return;
    }

    if (!eventName.trim()) {
      setError("Escribe un nombre para el evento.");
      return;
    }

    if (!activeCustomCategory) {
      setError("Selecciona un tipo de entrada.");
      return;
    }

    if (!Number.isInteger(Number(days)) || Number(days) < 1 || Number(days) > 30) {
      setError("Indica entre 1 y 30 días hasta el evento.");
      return;
    }

    if (!Number.isInteger(capacity) || capacity <= 0) {
      setError("Indica un aforo válido mayor que cero.");
      return;
    }

    if (!Number.isInteger(remaining) || remaining < 0) {
      setError("Indica cuántas entradas quedan disponibles.");
      return;
    }

    if (remaining > capacity) {
      setError("Las entradas disponibles no pueden superar el aforo.");
      return;
    }

    if (
      custom.reference_price === "" ||
      !Number.isFinite(referencePrice) ||
      referencePrice <= 0
    ) {
      setError("Indica un precio de referencia del evento válido.");
      return;
    }

    if (
      custom.current_price === "" ||
      !Number.isFinite(currentPrice) ||
      currentPrice <= 0 ||
      currentPrice > 10000
    ) {
      setError("Indica un precio registrado válido entre 0,01 € y 10.000 €.");
      return;
    }

    if (
      custom.popularity_index === "" ||
      !Number.isFinite(popularity)
    ) {
      setError("Selecciona la popularidad esperada.");
      return;
    }

    if (
      custom.event_importance === "" ||
      !Number.isFinite(importance)
    ) {
      setError("Selecciona la importancia del evento.");
      return;
    }

    setError("");
    setSetupStep(2);
  }

  function continueToReview() {
    const invalidField = formRef.current?.querySelector(":invalid");
    if (invalidField) {
      invalidField.reportValidity();
      return;
    }

    setError("");
    setSetupStep(3);
  }

  const updateCustom = (key, value) => {
    setCustom(previous => ({
      ...previous,
      [key]: value
    }));

    setResult(null);
    setPdeResult(null);
    setPdeError("");
    setSavedFeedback(false);
    setError("");
  };

  useEffect(() => {
    axios.get(`${API}/api/v7/custom/config`)
      .then(response =>
        setCustomCategories(response.data.categories || [])
      )
      .catch(() =>
        setError(
          "No se pudo cargar la configuración de entradas. " +
          "Comprueba que el backend esté activo."
        )
      )
      .finally(() => setConfigLoading(false));
  }, []);

  const availableCustomCategories = customCategories
    .filter(x => x.sport_type === sport)
    .map(x => x.ticket_category);

  const activeCustomCategory =
    availableCustomCategories.includes(customCategory)
      ? customCategory
      : "";

  // ============================================================
  // NUEVA FUNCIÓN: OPTIMIZACIÓN XGBOOST + PDE
  // ============================================================

  async function calculatePDE(payload) {
    setPdeResult(null);
    setPdeError("");

    if (
      payload.days_remaining > 15 ||
      payload.remaining_capacity > 100000
    ) {
      setPdeError(
        "La PDE experimental admite hasta 15 días y " +
        "100.000 entradas disponibles. " +
        "La recomendación inmediata sigue disponible."
      );
      return;
    }

    if (payload.remaining_capacity === 0) {
      return;
    }

    setPdeLoading(true);

    try {
      const response = await axios.post(
        `${API}/api/v7/custom/pde/optimize`,
        payload,
        {
          params: {
            forma_nb: 9
          }
        }
      );

      setPdeResult(response.data);

    } catch (err) {
      const detail = err.response?.data?.detail;

      const validationMessage = Array.isArray(detail)
        ? detail
            .map(item => item.msg)
            .filter(Boolean)
            .join(" ")
        : "";

      setPdeError(
        typeof detail === "string"
          ? detail
          : validationMessage ||
            "La PDE no está disponible. Comprueba que el backend " +
            "incluya POST /api/v7/custom/pde/optimize."
      );

    } finally {
      setPdeLoading(false);
    }
  }

  // ============================================================
  // CÁLCULO PRINCIPAL: XGBOOST INMEDIATO + PDE
  // ============================================================

  async function calculate(e) {
    e.preventDefault();
    if (loading) return;

    const capacity = Number(custom.category_capacity);
    const remaining = Number(custom.remaining_capacity);
    const currentPrice = Number(custom.current_price);

    if (!eventName.trim()) {
      setError("Escribe un nombre para el evento.");
      return;
    }

    if (!activeCustomCategory) {
      setError("Selecciona un tipo de entrada.");
      return;
    }

    if (!days) {
      setError("Indica cuántos días faltan para el evento.");
      return;
    }

    if (
      !Number.isFinite(capacity) ||
      capacity <= 0 ||
      !Number.isInteger(capacity)
    ) {
      setError("Indica un aforo válido mayor que cero.");
      return;
    }

    if (
      !Number.isFinite(remaining) ||
      !Number.isInteger(remaining) ||
      remaining < 0
    ) {
      setError("Indica cuántas entradas quedan disponibles.");
      return;
    }

    if (remaining > capacity) {
      setError("Las entradas disponibles no pueden superar el aforo.");
      return;
    }

    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      setError("Indica un precio registrado válido.");
      return;
    }

    const referencePrice = Number(custom.reference_price);

    if (
      custom.reference_price === "" ||
      !Number.isFinite(referencePrice) ||
      referencePrice <= 0 ||
      referencePrice > 10000
    ) {
      setError(
        "Introduce un precio de referencia del evento válido " +
        "entre 0,01 € y 10.000 €."
      );
      return;
    }

    const popularity = Number(custom.popularity_index);
    const importance = Number(custom.event_importance);

    if (
      !Number.isFinite(popularity) ||
      popularity < 0 ||
      popularity > 1 ||
      !Number.isFinite(importance) ||
      importance < 0 ||
      importance > 1
    ) {
      setError(
        "Selecciona una popularidad y una importancia válidas."
      );
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);
    setPdeResult(null);
    setPdeError("");

    try {
      // Mismo escenario para ambos optimizadores.
      const payload = {
        sport_type: sport,
        ticket_category: activeCustomCategory,
        days_remaining: Number(days),
        event_name: eventName.trim(),
        model,

        ...Object.fromEntries(
          Object.entries(custom).map(([key, value]) => [
            key,
            CUSTOM_CATEGORICAL_FIELDS.includes(key)
              ? (value === "" ? null : value)
              : (
                  value === "" || value == null
                    ? null
                    : Number(value)
                )
          ])
        )
      };

      // Optimizador original de XGBoost.
      const response = await axios.post(
        `${API}/api/v7/custom/optimize`,
        payload
      );

      // PDE complementaria.
      if (response.data.status === "ok") {
        await calculatePDE(payload);
      }

      setResult(response.data);

    } catch (err) {
      const detail = err.response?.data?.detail;

      const validationMessage = Array.isArray(detail)
        ? detail
            .map(item => item.msg)
            .filter(Boolean)
            .join(" ")
        : "";

      setError(
        typeof detail === "string"
          ? detail
          : validationMessage ||
            "No se pudo calcular el escenario."
      );

    } finally {
      setLoading(false);
    }
  }

  const ok = result?.status === "ok";
  const soldOut = result?.status === "sold_out";
  const noDemand = result?.status === "no_demand";

  const optimal = result?.optimal;
  const reference = result?.reference;

  const diff = ok
    ? optimal.revenue - reference.revenue
    : 0;

  const currentPrice = Number(custom.current_price);
  const executiveUsesPde = pdeResult?.status === "ok";
  const executivePrice = executiveUsesPde
    ? pdeResult.recommendation.price
    : optimal?.price;
  const executivePriceDifference = Number.isFinite(Number(executivePrice))
    && Number.isFinite(currentPrice)
    ? Number(executivePrice) - currentPrice
    : null;
  const executivePriceChange = executivePriceDifference != null && currentPrice > 0
    ? (executivePriceDifference / currentPrice) * 100
    : null;
  const executiveAction = executivePriceDifference == null
    ? "No disponible"
    : executivePriceDifference > 0.01
      ? "Subir"
      : executivePriceDifference < -0.01
        ? "Bajar"
        : "Mantener";
  const executiveRevenue = executiveUsesPde
    ? pdeResult.recommendation.expected_total_revenue
    : optimal?.revenue;
  const executiveSales = executiveUsesPde
    ? pdeResult.recommendation.expected_sales_next_day
    : optimal?.sales;
  const bestPdeCandidate = Array.isArray(pdeResult?.price_value_curve)
    ? pdeResult.price_value_curve.reduce((best, candidate) =>
        !best || Number(candidate.expected_total_revenue) > Number(best.expected_total_revenue)
          ? candidate
          : best,
      null)
    : null;
  const pdeCandidates = Array.isArray(pdeResult?.price_value_curve)
    ? [...pdeResult.price_value_curve].sort(
        (a, b) => Number(a.price) - Number(b.price)
      )
    : [];
  const candidatePrices = pdeCandidates
    .map(candidate => Number(candidate.price))
    .filter(Number.isFinite);
  const currentPriceEvaluated = candidatePrices.some(
    price => Math.abs(price - currentPrice) < 0.005
  );
  const currentPriceOutsideCandidateRange = candidatePrices.length > 0
    && (currentPrice < Math.min(...candidatePrices) - 0.005
      || currentPrice > Math.max(...candidatePrices) + 0.005);
  const currentOccupancy = Number(custom.category_capacity) > 0
    && Number(custom.remaining_capacity) >= 0
    && Number(custom.remaining_capacity) <= Number(custom.category_capacity)
    ? ((Number(custom.category_capacity) - Number(custom.remaining_capacity))
      / Number(custom.category_capacity)) * 100
    : null;
  const capacityValue = Number(custom.category_capacity);
  const remainingValue = Number(custom.remaining_capacity);
  const currentPriceValue = Number(custom.current_price);
  const referencePriceValue = Number(custom.reference_price);
  const popularityValue = Number(custom.popularity_index);
  const importanceValue = Number(custom.event_importance);
  const daysValue = Number(days);
  const coreDataReady = Boolean(
    sport
    && activeCustomCategory
    && eventName.trim()
    && Number.isInteger(daysValue)
    && daysValue >= 1
    && daysValue <= 30
    && Number.isInteger(capacityValue)
    && capacityValue > 0
    && Number.isInteger(remainingValue)
    && remainingValue >= 0
    && remainingValue <= capacityValue
    && Number.isFinite(currentPriceValue)
    && currentPriceValue > 0
    && Number.isFinite(referencePriceValue)
    && referencePriceValue > 0
    && referencePriceValue <= 10000
    && custom.popularity_index != null
    && custom.popularity_index !== ""
    && custom.event_importance != null
    && custom.event_importance !== ""
    && Number.isFinite(popularityValue)
    && popularityValue >= 0
    && popularityValue <= 1
    && Number.isFinite(importanceValue)
    && importanceValue >= 0
    && importanceValue <= 1
  );
  const requiredContextFieldCount = {
    football: 6,
    basketball: 5,
    tennis: 6,
    running: 4
  }[sport] || 0;
  const scenarioDataReady = coreDataReady
    && requiredContextFieldCount > 0
    && sportContextSummary(sport, custom).length === requiredContextFieldCount;
  const pdeLimitMessage = daysValue > 15
    ? "La optimización multiperíodo no estará disponible: admite un horizonte máximo de 15 días. La recomendación inmediata seguirá disponible."
    : remainingValue > 100000
      ? "La optimización multiperíodo no estará disponible: el límite real es de 100.000 entradas disponibles."
      : remainingValue === 0 && scenarioDataReady
        ? "La optimización multiperíodo no estará disponible sin entradas disponibles."
        : "";

  return (
    <main className="ms-main">

      {!ok && (
      <header className="ms-header">
        <div>
          <div className="ms-eyebrow">
            STADIUM IQ / OPTIMIZAR PRECIOS
          </div>

          <h1>
            Obtén una recomendación <span>de precio</span>
          </h1>

          <p>
            Configura o recupera un evento y utiliza sus datos actuales para orientar la decisión de precio.
          </p>
        </div>
      </header>
      )}

      <div className={`ms-layout ${result ? "has-result" : "is-configuring"}`}>

        {!result && (
        <aside className="ms-panel ms-form">
          <h2>Configura tu evento</h2>
          <form ref={formRef} onSubmit={calculate}>
            <ol className="ms-progress-steps" aria-label="Pasos para configurar el evento">
              {["Deporte", "Datos comerciales", "Contexto deportivo", "Revisión"].map((label, index) => (
                <li
                  key={label}
                  className={setupStep === index ? "active" : setupStep > index ? "complete" : ""}
                  aria-current={setupStep === index ? "step" : undefined}
                >
                  <span>{index < setupStep ? <Icon name="check" size={16} /> : index + 1}</span>
                  {label}
                </li>
              ))}
            </ol>

            {error && (
              <div className="ms-panel ms-error" role="alert">
                <Icon name="error_outline" size={18} />
                <span>{error}</span>
              </div>
            )}

            <label className="ms-label">Evento</label>

            <div className="ms-event-actions">
              <button
                type="button"
                disabled={saving}
                className={
                  eventMode === "new" ? "active" : ""
                }
                onClick={resetEventForm}
              >
                <Icon name="add" size={17} />
                Nuevo evento
              </button>

              <button
                type="button"
                className={
                  eventMode === "existing" ? "active" : ""
                }
                onClick={() => setEventMode("existing")}
                disabled={!savedEvents.length}
              >
                <Icon name="folder_open" size={17} />
                Evento existente
              </button>
            </div>

            {eventMode === "existing" && (
              <select
                className="ms-event-select"
                value={selectedEventId}
                onChange={event => {
                  const saved = savedEvents.find(
                    item => item.id === event.target.value
                  );

                  if (saved) loadSavedEvent(saved);
                }}
              >
                <option value="">
                  Selecciona un evento guardado
                </option>

                {savedEvents.map(event => (
                  <option
                    key={event.id}
                    value={event.id}
                  >
                    {event.eventName} ·{" "}
                    {categoryName(event.ticketCategory)}
                  </option>
                ))}
              </select>
            )}

            {eventMode === "new" && setupStep === 0 && (
              <div className="ms-step ms-sport-picker">
                <div className="ms-step-heading">
                  <div>
                    <strong>Elige el deporte</strong>
                    <small>
                      Después te mostraremos solo los datos que necesitas.
                    </small>
                  </div>
                </div>

                <div className="ms-sports">
                  {SPORTS.map(([id, name, icon]) => (
                    <button
                      key={id}
                      type="button"
                      className="ms-sport"
                      onClick={() => {
                        setSport(id);
                        setCustomCategory("");
                        setCustom(emptyCustom());
                        setError("");
                        setResult(null);
                        setPdeResult(null);
                        setPdeError("");
                        setSetupStep(1);
                      }}
                    >
                      <Icon name={icon} size={26} />
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(eventMode === "new" || currentSavedEvent) &&
              setupStep === 1 && (

              <div className="ms-step">

                <div className="ms-step-heading">
                  <div>
                    <strong>Datos generales</strong>
                    <small>
                      Identifica el evento y define su
                      situación actual.
                    </small>
                  </div>
                </div>

                {eventMode !== "new" && currentSavedEvent ? (

                  <div className="ms-locked-sport">
                    <Icon
                      name={
                        SPORTS.find(
                          item => item[0] === sport
                        )?.[2]
                      }
                      size={20}
                    />

                    <span>
                      {SPORTS.find(
                        item => item[0] === sport
                      )?.[1]}
                    </span>

                    <small>
                      El deporte no se puede cambiar
                      en un evento guardado.
                    </small>
                  </div>

                ) : eventMode !== "new" ? (

                  <div className="ms-event-select-hint">
                    Selecciona un evento guardado para
                    cargar su deporte.
                  </div>

                ) : null}

                <div className="ms-divider" />

                {eventMode === "new" && (
                  <>
                    <label className="ms-label">
                      Nombre del evento
                    </label>

                    <input
                      className="ms-text-field"
                      type="text"
                      maxLength={100}
                      required
                      value={eventName}
                      onChange={e => {
                        setEventName(e.target.value);
                        setResult(null);
                        setPdeResult(null);
                        setPdeError("");
                        setError("");
                      }}
                      placeholder={
                        "Ej. Final del torneo de mi ciudad"
                      }
                    />

                  </>
                )}

                <label className="ms-label">
                  Tipo de entrada
                </label>

                <select
                  required
                  value={activeCustomCategory}
                  disabled={
                    configLoading ||
                    !sport ||
                    !availableCustomCategories.length
                  }
                  onChange={e => {
                    setCustomCategory(e.target.value);
                    setCustom(emptyCustom());
                    setError("");
                    setResult(null);
                    setPdeResult(null);
                    setPdeError("");
                  }}
                >

                  {configLoading && (
                    <option value="">
                      Cargando tipos de entrada...
                    </option>
                  )}

                  {!configLoading && !sport && (
                    <option value="">
                      Selecciona primero un deporte
                    </option>
                  )}

                  {!configLoading &&
                    sport &&
                    !activeCustomCategory && (
                      <option value="">
                        Selecciona el tipo de entrada
                      </option>
                    )}

                  {!configLoading &&
                    sport &&
                    !availableCustomCategories.length && (
                      <option value="">
                        No hay tipos de entrada disponibles
                      </option>
                    )}

                  {availableCustomCategories.map(c => (
                    <option key={c} value={c}>
                      {categoryName(c)}
                    </option>
                  ))}
                </select>

                <p className="ms-muted">
                  Escenario nuevo. Las variables no indicadas
                  utilizan un perfil sintético de referencia
                  del deporte seleccionado.
                </p>

                <div className="ms-divider" />

                <label className="ms-label">
                  Días hasta el evento
                </label>

                <div className="ms-slider-title">
                  <span>Días restantes</span>

                  <strong>
                    {days
                      ? `${days} días`
                      : "Selecciona los días"}
                  </strong>
                </div>

                <input
                  type="range"
                  required
                  min={1}
                  max={30}
                  value={days}
                  onChange={e => {
                    setDays(Number(e.target.value));
                    setResult(null);
                    setPdeResult(null);
                    setPdeError("");
                    setError("");
                  }}
                />

                <div className="ms-range-labels">
                  <span>1 día</span>
                  <span>30 días</span>
                </div>

                <div className="ms-divider" />

                <label className="ms-label">
                  Entradas disponibles y precios
                </label>

                <div className="ms-custom-fields">

                  <div className="ms-field-pair">
                    <label className="ms-label">
                      Aforo de esta categoría
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      required
                      placeholder="Ej. 1000"
                      value={custom.category_capacity}
                      onChange={e =>
                        updateCustom("category_capacity", e.target.value)
                      }
                    />
                  </div>

                  <div className="ms-field-pair">
                    <label className="ms-label">
                      Entradas disponibles actualmente
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={custom.category_capacity}
                      required
                      placeholder="Ej. 800"
                      value={custom.remaining_capacity}
                      onChange={e =>
                        updateCustom("remaining_capacity", e.target.value)
                      }
                    />
                  </div>

                  {Number(custom.category_capacity) > 0
                    && Number(custom.remaining_capacity) >= 0
                    && Number(custom.remaining_capacity) <= Number(custom.category_capacity) && (
                    <div className="ms-inventory ms-inventory-wide" aria-live="polite">
                      <div>
                        <strong>Ocupación total de la categoría</strong>
                        <strong>
                          {fmt(
                            ((Number(custom.category_capacity) - Number(custom.remaining_capacity))
                              / Number(custom.category_capacity)) * 100,
                            1
                          )} %
                        </strong>
                      </div>
                      <div
                        className="ms-progress"
                        role="progressbar"
                        aria-label="Ocupación total de la categoría"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(
                          ((Number(custom.category_capacity) - Number(custom.remaining_capacity))
                            / Number(custom.category_capacity)) * 100
                        )}
                      >
                        <div style={{
                          width: `${((Number(custom.category_capacity) - Number(custom.remaining_capacity))
                            / Number(custom.category_capacity)) * 100}%`
                        }} />
                      </div>
                      <span>
                        {fmt(Number(custom.category_capacity) - Number(custom.remaining_capacity), 0)}
                        {" "}vendidas de {fmt(custom.category_capacity, 0)} ·{" "}
                        {fmt(custom.remaining_capacity, 0)} disponibles
                      </span>
                    </div>
                  )}

                  <div className="ms-field-pair">
                    <label className="ms-label">Precio de referencia del evento (€)</label>
                    <input
                      type="number"
                      min="0.01"
                      max="10000"
                      step="0.01"
                      required
                      placeholder="Ej. 30,87"
                      value={custom.reference_price ?? ""}
                      onChange={e => updateCustom("reference_price", e.target.value)}
                    />
                  </div>

                  <div className="ms-field-pair">
                    <label className="ms-label">Precio registrado (€)</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      max="10000"
                      required
                      placeholder="Ej. 30,87"
                      value={custom.current_price}
                      onChange={e => updateCustom("current_price", e.target.value)}
                    />
                  </div>

                  <div className="ms-field-pair">
                    <label className="ms-label">
                      Popularidad esperada
                      <span className="ms-field-help" title="El nivel seleccionado se convierte en un índice técnico para el modelo." aria-label="Ayuda sobre popularidad">ⓘ</span>
                    </label>
                    <select
                      required
                      value={String(custom.popularity_index ?? "")}
                      onChange={e => updateCustom("popularity_index", e.target.value)}
                    >
                      <option value="">Selecciona la popularidad</option>
                      <option value="0.25">Baja</option>
                      <option value="0.55">Media</option>
                      <option value="0.85">Alta</option>
                    </select>
                  </div>

                  <div className="ms-field-pair">
                    <label className="ms-label">
                      Importancia del evento
                      <span className="ms-field-help" title="El nivel seleccionado se convierte en un índice técnico para el modelo." aria-label="Ayuda sobre importancia">ⓘ</span>
                    </label>
                    <select
                      required
                      value={String(custom.event_importance ?? "")}
                      onChange={e => updateCustom("event_importance", e.target.value)}
                    >
                      <option value="">Selecciona la importancia</option>
                      <option value="0.25">Baja</option>
                      <option value="0.55">Media</option>
                      <option value="0.85">Alta</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="ms-next-step"
                    onClick={continueToSpecificData}
                  >
                    Continuar con datos de{" "}
                    {SPORTS.find(
                      x => x[0] === sport
                    )?.[1]}

                    <Icon
                      name="arrow_forward"
                      size={18}
                    />
                  </button>

                </div>
              </div>
            )}

            {(eventMode === "new" || currentSavedEvent) &&
              setupStep === 2 && (

              <div className="ms-step">

                <div className="ms-step-heading">
                  <div>
                    <strong>Datos específicos</strong>
                    <small>
                      Completa la información necesaria
                      para simular.
                    </small>
                  </div>
                </div>

                <div className="ms-sport-details">

                  <h3>
                    Características de{" "}
                    {SPORTS.find(
                      x => x[0] === sport
                    )?.[1]}
                  </h3>

                  {sport === "football" && (
                    <>
                      <label className="ms-label">
                        Rivalidad del partido
                      </label>

                      <select
                        required
                        value={String(
                          custom.derby_rivalry_index ?? ""
                        )}
                        onChange={e =>
                          updateCustom(
                            "derby_rivalry_index",
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          Selecciona la rivalidad
                        </option>
                        <option value="0.2">Baja</option>
                        <option value="0.5">Media</option>
                        <option value="0.85">
                          Derbi / alta
                        </option>
                      </select>

                      <label className="ms-label">
                        Posición del equipo local (1–30)
                      </label>

                      <input
                        required
                        type="number"
                        min="1"
                        max="30"
                        placeholder="Ej. 14"
                        value={
                          custom.league_position_home ?? ""
                        }
                        onChange={e =>
                          updateCustom(
                            "league_position_home",
                            e.target.value
                          )
                        }
                      />

                      <label className="ms-label">
                        Posición del visitante (1–30)
                      </label>

                      <input
                        required
                        type="number"
                        min="1"
                        max="30"
                        placeholder="Ej. 18"
                        value={
                          custom.league_position_away ?? ""
                        }
                        onChange={e =>
                          updateCustom(
                            "league_position_away",
                            e.target.value
                          )
                        }
                      />

                      <label className="ms-label">
                        Forma reciente del equipo (%)
                        <span className="ms-field-help" title="Indica el porcentaje de forma estimado, por ejemplo 70 %. El servicio recibe el valor normalizado 0,70.">ⓘ</span>
                      </label>
                      <input
                        required
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="Ej. 70"
                        value={custom.recent_form_home_away === "" || custom.recent_form_home_away == null
                          ? ""
                          : Number(custom.recent_form_home_away) * 100}
                        onChange={e =>
                          updateCustom("recent_form_home_away", e.target.value === ""
                            ? ""
                            : String(Number(e.target.value) / 100))
                        }
                      />

                      <label className="ms-label">
                        Importancia clasificatoria (%)
                        <span className="ms-field-help" title="Nivel de importancia deportiva entre 0 % y 100 %. Se envía a la API como una proporción entre 0 y 1.">ⓘ</span>
                      </label>
                      <input
                        required
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="Ej. 80"
                        value={custom.league_stakes === "" || custom.league_stakes == null
                          ? ""
                          : Number(custom.league_stakes) * 100}
                        onChange={e =>
                          updateCustom("league_stakes", e.target.value === ""
                            ? ""
                            : String(Number(e.target.value) / 100))
                        }
                      />

                      <label className="ms-label">
                        Jugadores destacados disponibles
                      </label>
                      <select
                        required
                        value={String(custom.star_players_available ?? "")}
                        onChange={e =>
                          updateCustom("star_players_available", e.target.value)
                        }
                      >
                        <option value="">Selecciona una opción</option>
                        <option value="1">Sí</option>
                        <option value="0">No</option>
                      </select>
                    </>
                  )}

                  {sport === "basketball" && (
                    <>
                      <label className="ms-label">
                        Porcentaje de victorias del equipo
                      </label>

                      <select
                        required
                        value={String(
                          custom.team_win_percentage ?? ""
                        )}
                        onChange={e =>
                          updateCustom(
                            "team_win_percentage",
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          Selecciona el porcentaje
                        </option>
                        <option value="0.25">25 %</option>
                        <option value="0.5">50 %</option>
                        <option value="0.75">75 %</option>
                      </select>

                      <label className="ms-label">
                        Diferencia en la clasificación
                      </label>
                      <input
                        required
                        type="number"
                        min="-30"
                        max="30"
                        placeholder="Ej. 4"
                        value={custom.standings_difference ?? ""}
                        onChange={e =>
                          updateCustom("standings_difference", e.target.value)
                        }
                      />

                      <label className="ms-label">Fase de playoffs</label>
                      <select
                        required
                        value={custom.playoff_phase ?? ""}
                        onChange={e =>
                          updateCustom("playoff_phase", e.target.value)
                        }
                      >
                        <option value="">Selecciona la fase</option>
                        <option value="regular">Temporada regular</option>
                        <option value="play_in">Play-in</option>
                        <option value="quarterfinal">Cuartos</option>
                        <option value="semifinal">Semifinal</option>
                        <option value="final">Final</option>
                      </select>

                      <label className="ms-label">Partido consecutivo</label>
                      <select
                        required
                        value={String(custom.back_to_back_game ?? "")}
                        onChange={e =>
                          updateCustom("back_to_back_game", e.target.value)
                        }
                      >
                        <option value="">Selecciona una opción</option>
                        <option value="0">No</option>
                        <option value="1">Sí</option>
                      </select>

                      <label className="ms-label">Rivalidad (0–100 %)</label>
                      <input
                        required
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="Ej. 90"
                        value={
                          custom.rivalry_index === "" || custom.rivalry_index == null
                            ? ""
                            : Number((Number(custom.rivalry_index) * 100).toFixed(2))
                        }
                        onChange={e =>
                          updateCustom(
                            "rivalry_index",
                            e.target.value === ""
                              ? ""
                              : String(Number(e.target.value) / 100)
                          )
                        }
                      />
                    </>
                  )}

                  {sport === "tennis" && (
                    <>
                      <label className="ms-label">
                        Ranking del jugador principal
                      </label>

                      <input
                        required
                        type="number"
                        min="1"
                        max="500"
                        placeholder="Ej. 50"
                        value={
                          custom.player_ranking ?? ""
                        }
                        onChange={e =>
                          updateCustom(
                            "player_ranking",
                            e.target.value
                          )
                        }
                      />

                      <label className="ms-label">
                        Ronda del torneo
                      </label>

                      <select
                        required
                        value={
                          custom.tournament_round ?? ""
                        }
                        onChange={e =>
                          updateCustom(
                            "tournament_round",
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          Selecciona la ronda
                        </option>
                        <option value="R32">
                          Ronda de 32
                        </option>
                        <option value="R16">
                          Octavos
                        </option>
                        <option value="QF">
                          Cuartos
                        </option>
                        <option value="SF">
                          Semifinal
                        </option>
                        <option value="F">
                          Final
                        </option>
                      </select>

                      <label className="ms-label">Jugadores confirmados</label>
                      <select
                        required
                        value={String(custom.players_confirmed ?? "")}
                        onChange={e =>
                          updateCustom("players_confirmed", e.target.value)
                        }
                      >
                        <option value="">Selecciona una opción</option>
                        <option value="1">Sí</option>
                        <option value="0">No</option>
                      </select>

                      <label className="ms-label">Modalidad</label>
                      <select
                        required
                        value={custom.singles_doubles ?? ""}
                        onChange={e =>
                          updateCustom("singles_doubles", e.target.value)
                        }
                      >
                        <option value="">Selecciona la modalidad</option>
                        <option value="singles">Individual</option>
                        <option value="doubles">Dobles</option>
                      </select>

                      <label className="ms-label">Categoría del torneo</label>
                      <select
                        required
                        value={custom.tournament_category ?? ""}
                        onChange={e =>
                          updateCustom("tournament_category", e.target.value)
                        }
                      >
                        <option value="">Selecciona la categoría</option>
                        <option value="ATP_250">ATP 250</option>
                        <option value="ATP_500">ATP 500</option>
                        <option value="Masters">Masters</option>
                        <option value="Grand_Slam">Grand Slam</option>
                      </select>

                      <label className="ms-label">Horario de la sesión</label>
                      <select
                        required
                        value={custom.session_schedule ?? ""}
                        onChange={e =>
                          updateCustom("session_schedule", e.target.value)
                        }
                      >
                        <option value="">Selecciona el horario</option>
                        <option value="day">Día</option>
                        <option value="evening">Tarde/noche</option>
                      </select>
                    </>
                  )}

                  {sport === "running" && (
                    <>
                      <label className="ms-label">
                        Distancia de carrera
                      </label>

                      <select
                        required
                        value={String(
                          custom.race_distance_km ?? ""
                        )}
                        onChange={e =>
                          updateCustom(
                            "race_distance_km",
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          Selecciona la distancia
                        </option>
                        <option value="5">5 km</option>
                        <option value="10">10 km</option>
                        <option value="21.0975">
                          Media maratón
                        </option>
                        <option value="42.195">
                          Maratón
                        </option>

                        {![
                          5,
                          10,
                          21.0975,
                          42.195
                        ].includes(
                          Number(
                            custom.race_distance_km ?? 10
                          )
                        ) && (
                          <option
                            value={String(
                              custom.race_distance_km
                            )}
                          >
                            Referencia (
                            {fmt(
                              custom.race_distance_km
                            )} km)
                          </option>
                        )}
                      </select>

                      <label className="ms-label">
                        Desnivel positivo (metros)
                      </label>

                      <input
                        required
                        type="number"
                        min="0"
                        max="5000"
                        placeholder="Ej. 250"
                        value={
                          custom.elevation_gain_m ?? ""
                        }
                        onChange={e =>
                          updateCustom(
                            "elevation_gain_m",
                            e.target.value
                          )
                        }
                      />

                      <label className="ms-label">
                        Dificultad del recorrido (%)
                        <span className="ms-field-help" title="Escala de 0 % (fácil) a 100 % (muy exigente). El servicio recibe el valor normalizado entre 0 y 1.">ⓘ</span>
                      </label>
                      <input
                        required
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="Ej. 50"
                        value={custom.route_difficulty === "" || custom.route_difficulty == null
                          ? ""
                          : Number(custom.route_difficulty) * 100}
                        onChange={e =>
                          updateCustom("route_difficulty", e.target.value === ""
                            ? ""
                            : String(Number(e.target.value) / 100))
                        }
                      />

                      <label className="ms-label">
                        Servicios incluidos
                      </label>
                      <select
                        required
                        value={String(custom.participant_services ?? "")}
                        onChange={e =>
                          updateCustom("participant_services", e.target.value)
                        }
                      >
                        <option value="">Selecciona una opción</option>
                        <option value="1">Sí</option>
                        <option value="0">No</option>
                      </select>
                    </>
                  )}

                  {setupStep === 2 && (
                    <button
                      type="button"
                      className="ms-next-step"
                      onClick={continueToReview}
                    >
                      Revisar escenario
                      <Icon name="arrow_forward" size={18} />
                    </button>
                  )}

                </div>

                <button
                  type="button"
                  className="ms-back-step"
                  onClick={() => setSetupStep(1)}
                >
                  <Icon
                    name="arrow_back"
                    size={18}
                  />

                  Volver a datos generales
                </button>

              </div>
            )}

            {(eventMode === "new" || currentSavedEvent) &&
              setupStep === 3 && (

              <>
                <section className="ms-review-summary" aria-labelledby="ms-review-title">
                  <h3 id="ms-review-title">Revisión final</h3>
                  <p>Los datos comerciales y de precio siguen visibles en el resumen lateral.</p>
                  <div className="ms-review-edit-actions">
                    <button type="button" onClick={() => setSetupStep(1)}>
                      <Icon name="edit" size={16} />
                      Editar datos comerciales
                    </button>
                    <button type="button" onClick={() => setSetupStep(2)}>
                      <Icon name="edit" size={16} />
                      Editar contexto deportivo
                    </button>
                  </div>
                  <div className="ms-review-context">
                    <strong>Contexto deportivo</strong>
                    <dl>
                    {sportContextSummary(sport, custom).map(item => (
                      <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>
                    ))}
                    </dl>
                  </div>
                  {pdeLimitMessage && (
                    <div className="ms-model-availability" role="note">
                      <p className="ms-availability-notice">{pdeLimitMessage}</p>
                    </div>
                  )}
                </section>

                <button
                  type="button"
                  className="ms-back-step"
                  onClick={() => setSetupStep(2)}
                >
                  <Icon name="arrow_back" size={18} />
                  Volver al contexto deportivo
                </button>

                <div className="ms-divider" />

                <button
                  className="ms-submit"
                  type="submit"
                  disabled={
                    loading ||
                    !activeCustomCategory ||
                    Number(
                      custom.remaining_capacity
                    ) >
                      Number(
                        custom.category_capacity
                      ) ||
                    Number(
                      custom.category_capacity
                    ) <= 0
                  }
                >
                  <Icon
                    name="auto_awesome"
                    size={19}
                  />

                  {loading
                    ? "Calculando..."
                    : "Obtener recomendación de precio"}
                </button>
              </>
            )}

          </form>

          {(eventMode === "new" ||
            currentSavedEvent) && (

            <p className="ms-muted">
              Se utilizan datos sintéticos como referencia.
              Tus eventos guardados pueden recuperarse desde el dashboard.
            </p>
          )}
        </aside>
        )}

        {!result && (
          <aside className="ms-panel ms-live-summary" aria-label="Resumen dinámico del escenario">
            <div className="ms-live-summary-heading">
              <span className="material-symbols-outlined" aria-hidden="true">event_available</span>
              <div>
                <strong>Tu escenario</strong>
                <small>Se actualiza con los datos introducidos</small>
              </div>
            </div>
            <div className="ms-live-event">
              <span className="material-symbols-outlined" aria-hidden="true">
                {SPORTS.find(item => item[0] === sport)?.[2] || "sports"}
              </span>
              <div>
                <strong>{eventName.trim() || currentSavedEvent?.eventName || "Nuevo evento"}</strong>
                <small>
                  {SPORTS.find(item => item[0] === sport)?.[1] || "Deporte pendiente"}
                  {" · "}
                  {activeCustomCategory ? categoryName(activeCustomCategory) : "Categoría pendiente"}
                </small>
              </div>
            </div>
            <div className="ms-live-occupancy">
              <div
                className="ms-occupancy-ring"
                role="img"
                aria-label={currentOccupancy == null
                  ? "Ocupación total no disponible: completa el aforo y las entradas disponibles"
                  : `Ocupación total calculada: ${fmt(currentOccupancy)} por ciento`}
                style={currentOccupancy == null
                  ? undefined
                  : { background: `conic-gradient(var(--brand-action) ${currentOccupancy}%, #303b52 0)` }}
              >
                <span>{currentOccupancy == null ? "—" : `${fmt(currentOccupancy)} %`}</span>
              </div>
              <div>
                <strong>Ocupación total de la categoría</strong>
                <small>
                  {custom.remaining_capacity !== "" && remainingValue >= 0 && Number.isFinite(remainingValue)
                    ? `${fmt(remainingValue, 0)} entradas disponibles`
                    : "Entradas disponibles: pendiente"}
                </small>
              </div>
            </div>
            <dl className="ms-live-metrics">
              <div><dt>Días restantes</dt><dd>{days ? `${days} días` : "Pendiente"}</dd></div>
              <div><dt>Precio registrado</dt><dd>{euro(custom.current_price)}</dd></div>
            </dl>
          </aside>
        )}

        {/* ==================================================
            RESULTADOS DE LOS MODELOS
        ================================================== */}

        <section className="ms-results">

          {soldOut && (
            <div className="ms-panel ms-status">

              <Icon
                name="confirmation_number"
                size={50}
              />

              <h2>Entradas agotadas</h2>
              <p>{result.message}</p>

              <div className="ms-status-grid">

                <Card
                  title="Entradas disponibles"
                  value="0"
                />

                <Card
                  title="Ocupación total de la categoría"
                  value="100 %"
                />

              </div>

              <p className="ms-muted">
                Puedes aumentar el inventario
                del escenario para estudiar
                una situación hipotética con entradas.
              </p>
            </div>
          )}

          {noDemand && (
            <div className="ms-panel ms-status">

              <Icon
                name="query_stats"
                size={50}
              />

              <h2>Sin demanda prevista</h2>
              <p>{result.message}</p>

              <div className="ms-status-grid">

                <Card
                  title="Entradas disponibles"
                  value={fmt(
                    result.context.remaining_capacity,
                    0
                  )}
                />

                <Card
                  title="Ventas previstas"
                  value="0"
                />

              </div>

              <p className="ms-muted">
                No hemos seleccionado el precio mínimo
                arbitrariamente: no existe una mejora
                económica identificada por el modelo.
              </p>
            </div>
          )}

          {ok && (
            <>
              <section className="ms-panel ms-executive-result" aria-labelledby="ms-executive-title">
                <header className="ms-executive-heading">
                  <div>
                    <div className="ms-eyebrow ms-executive-kicker">
                      PRECIO RECOMENDADO PARA HOY
                    </div>
                    <h2 id="ms-executive-title">{eventName || "Evento analizado"}</h2>
                    <p className="ms-executive-event-meta">
                      <span>{SPORTS.find(item => item[0] === sport)?.[1] || sport}</span>
                      <span>{categoryName(activeCustomCategory)}</span>
                      <span>{days} días restantes</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ms-edit-result"
                    onClick={() => {
                      setResult(null);
                      setPdeResult(null);
                      setPdeError("");
                      setSavedFeedback(false);
                      setSetupStep(1);
                    }}
                  >
                    <Icon name="edit" size={18} />
                    Editar evento
                  </button>
                </header>

                {pdeLoading && (
                  <p className="ms-result-info" role="status">
                    Calculando la optimización para todo el período. La recomendación inmediata está disponible mientras tanto.
                  </p>
                )}

                <div className="ms-executive-dashboard">
                  <div className="ms-executive-decision">
                    <div className="ms-executive-price-line">
                      <div className="ms-registered-price">
                        <span>Precio registrado</span>
                        <strong>{euro(currentPrice)}</strong>
                      </div>
                      <span className="ms-price-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                      <div className="recommended">
                        <span>Precio recomendado para hoy</span>
                        <strong>{euro(executivePrice)}</strong>
                      </div>
                    </div>

                    <div className={`ms-executive-adjustment ${
                      executiveAction === "Mantener" ? "unchanged" : "directional"
                    }`}>
                      <strong>{executiveAction === "Mantener" ? "Mantener el precio" : `${executiveAction} el precio`}</strong>
                      {executivePriceDifference == null
                        ? null
                        : <span>{executivePriceDifference > 0 ? "+" : ""}{euro(executivePriceDifference)}</span>}
                      {executivePriceChange == null
                        ? null
                        : <span>{executivePriceChange > 0 ? "+" : ""}{fmt(executivePriceChange, 1)} %</span>}
                    </div>

                    <p className="ms-executive-horizon">
                      {executiveUsesPde
                        ? `Precio para aplicar hoy; los ingresos estimados consideran los ${pdeResult.horizon_days} días restantes.`
                        : "La recomendación inmediata optimiza el siguiente día comercial, no todo el horizonte restante."}
                    </p>

                    <p className="ms-executive-justification">
                      {executiveUsesPde && bestPdeCandidate
                        ? `Entre ${pdeCandidates.length} precios candidatos evaluados, ${euro(bestPdeCandidate.price)} obtiene el mayor ingreso esperado del horizonte.`
                        : "La recomendación inmediata compara los ingresos del siguiente día comercial con el precio registrado, que también fue evaluado."}
                    </p>

                    {currentPriceOutsideCandidateRange && (
                      <div className="ms-candidate-note" role="note">
                        El precio registrado ({euro(currentPrice)}) está fuera del rango evaluado
                        ({euro(Math.min(...candidatePrices))}–{euro(Math.max(...candidatePrices))}).
                        No puede afirmarse una mejora de ingresos frente a ese precio.
                      </div>
                    )}
                    {!currentPriceOutsideCandidateRange
                      && !currentPriceEvaluated
                      && candidatePrices.length > 0 && (
                      <div className="ms-candidate-note" role="note">
                        El precio registrado no coincide con un candidato evaluado. No puede afirmarse una mejora de ingresos frente a ese precio.
                      </div>
                    )}
                    {pdeError && !pdeLoading && (
                      <div className="ms-result-warning" role="status">
                        <strong>Optimización multiperíodo no disponible</strong>
                        <span>{pdeError}</span>
                      </div>
                    )}
                    {pdeResult && pdeResult.status !== "ok" && !pdeError && (
                      <div className="ms-result-warning" role="status">
                        <strong>Optimización multiperíodo no disponible</strong>
                        <span>{pdeResult.message || "No hay una recomendación multiperíodo disponible para este escenario."}</span>
                      </div>
                    )}
                  </div>

                  <section className="ms-executive-impact" aria-label="Impacto comercial estimado">
                    <div className="ms-impact-heading">Impacto comercial estimado</div>
                    <div className="ms-executive-metrics">
                      <div>
                        <small>{executiveUsesPde
                          ? `Ingresos estimados · horizonte de ${pdeResult.horizon_days} días`
                          : "Ingresos estimados · siguiente día comercial"}</small>
                        <strong>{euro(executiveRevenue)}</strong>
                      </div>
                      {executiveUsesPde && (
                        <div>
                          <small>Ingresos previstos · siguiente día comercial</small>
                          <strong>{euro(pdeResult.recommendation.expected_revenue_next_day)}</strong>
                        </div>
                      )}
                      <div>
                        <small>Ventas previstas · siguiente día comercial</small>
                        <strong>{fmt(executiveSales, 1)}</strong>
                      </div>
                      <div>
                        <small>Entradas disponibles</small>
                        <strong>{fmt(custom.remaining_capacity, 0)}</strong>
                      </div>
                    </div>

                    <div className="ms-executive-occupancy">
                      <div>
                        <span>Ocupación total de la categoría</span>
                        <strong>{currentOccupancy == null ? "—" : `${fmt(currentOccupancy)} %`}</strong>
                      </div>
                      <div
                        className="ms-occupancy-track"
                        role="progressbar"
                        aria-label="Ocupación total de la categoría"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={currentOccupancy == null ? 0 : Math.round(currentOccupancy)}
                      >
                        <span style={{ width: `${currentOccupancy ?? 0}%` }} />
                      </div>
                      <small>
                        {fmt(Number(custom.category_capacity) - Number(custom.remaining_capacity), 0)}
                        {" "}vendidas de {fmt(custom.category_capacity, 0)} entradas
                      </small>
                    </div>
                  </section>
                </div>

                <div className="ms-executive-actions">
                  <button
                    type="button"
                    className={`ms-save-event${savedFeedback ? " saved" : ""}`}
                    onClick={saveEvent}
                    disabled={saving}
                  >
                    <Icon name={savedFeedback ? "check_circle" : "save"} size={18} />
                    {savedFeedback
                      ? "Recomendación guardada"
                      : saving
                        ? "Guardando..."
                        : "Guardar recomendación"}
                  </button>
                  <button
                    type="button"
                    className="ms-compare-action"
                    disabled={!selectedEventId}
                    title={!selectedEventId ? "Guarda primero la recomendación para compararla." : undefined}
                    onClick={() => navigate(
                      `/validation?eventId=${encodeURIComponent(selectedEventId)}`
                    )}
                  >
                    <Icon name="compare_arrows" size={18} />
                    Comparar estrategias
                  </button>
                  {selectedEventId && (
                    <Link
                      className="ms-history-action"
                      to="/history"
                      state={{ selectedId: selectedEventId }}
                    >
                      <Icon name="history" size={18} />
                      Consultar historial
                    </Link>
                  )}
                </div>
                <p className="ms-human-control">
                  Estimación experimental con datos sintéticos. La decisión final de precio corresponde al responsable del evento.
                </p>
              </section>

              <details className="ms-result-disclosure">
                <summary>
                  {pdeResult?.status === "ok"
                    ? "Alternativa inmediata y precio registrado"
                    : "Precio registrado evaluado por XGBoost"}
                </summary>
                <div className="ms-result-disclosure-content">
                  {pdeResult?.status === "ok" ? (
                    <section className="ms-immediate-alternative">
                      <div className="ms-immediate-alternative-heading">
                        <div>
                          <div className="ms-eyebrow">ALTERNATIVA DE OPTIMIZACIÓN INMEDIATA · XGBOOST</div>
                          <p>
                            Optimiza exclusivamente el siguiente día comercial; no el horizonte restante de {pdeResult.horizon_days} días.
                          </p>
                        </div>
                      </div>
                      <div className="ms-immediate-comparison">
                        <div className="ms-immediate-comparison-heading" aria-hidden="true">
                          <span>Evaluación XGBoost</span>
                          <span>Precio</span>
                          <span>Ingresos · día siguiente</span>
                          <span>Ventas · día siguiente</span>
                        </div>
                        <div className="ms-immediate-comparison-row">
                          <strong>Precio registrado</strong>
                          <span>{euro(reference.price)}</span>
                          <span>{euro(reference.revenue)}</span>
                          <span>{fmt(reference.sales, 2)}</span>
                        </div>
                        <div className="ms-immediate-comparison-row recommended">
                          <strong>Alternativa inmediata</strong>
                          <span>{euro(optimal.price)}</span>
                          <span>{euro(optimal.revenue)}</span>
                          <span>{fmt(optimal.sales, 2)}</span>
                        </div>
                      </div>
                      <p className="ms-immediate-uplift">
                        {result.uplift_percent == null
                          ? "Variación de ingresos frente al precio registrado: no disponible."
                          : `Variación de ingresos frente al precio registrado evaluado: ${result.uplift_percent > 0 ? "+" : ""}${fmt(result.uplift_percent, 2)} %.`}
                      </p>
                    </section>
                  ) : (
                    <section className="ms-model-reference">
                      <div className="ms-eyebrow">REFERENCIA EVALUADA POR XGBOOST</div>
                      <p>
                        La recomendación principal corresponde a XGBoost y optimiza solo el siguiente día comercial. No representa una política óptima para todo el horizonte restante.
                      </p>
                      <dl>
                        <div>
                          <dt>Precio registrado evaluado</dt>
                          <dd>{euro(reference.price)}</dd>
                        </div>
                        <div>
                          <dt>Ingresos estimados · siguiente día al precio registrado</dt>
                          <dd>{euro(reference.revenue)}</dd>
                        </div>
                        <div>
                          <dt>Ventas previstas · siguiente día al precio registrado</dt>
                          <dd>{fmt(reference.sales, 2)}</dd>
                        </div>
                      </dl>
                      <p className="ms-immediate-uplift">
                        {result.uplift_percent == null
                          ? "Variación frente al precio registrado: no disponible."
                          : `Variación de ingresos frente al precio registrado evaluado: ${result.uplift_percent > 0 ? "+" : ""}${fmt(result.uplift_percent, 2)} %.`}
                      </p>
                    </section>
                  )}
                </div>
              </details>

              {pdeResult?.status === "ok" && (
              <details className="ms-result-disclosure">
                <summary>Alternativas de precio evaluadas</summary>
                <div className="ms-result-disclosure-content">
              {pdeCandidates.length > 0 && (
                <section className="ms-panel ms-candidate-table">
                  <div className="ms-eyebrow">EVALUACIÓN DISPONIBLE</div>
                  <h2>Precios candidatos evaluados</h2>
                  <p className="ms-muted">
                    Ingresos esperados del horizonte para cada precio incluido en la respuesta del optimizador.
                  </p>
                  <div className="ms-candidate-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Precio candidato</th>
                          <th>Ingresos esperados del período</th>
                          <th>Evaluación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pdeCandidates.map((candidate, index) => {
                          const isRecommended = Math.abs(
                            Number(candidate.price) - Number(pdeResult.recommendation.price)
                          ) < 0.005;
                          return (
                            <tr key={`${candidate.price}-${index}`}>
                              <td>{euro(candidate.price)}</td>
                              <td>{euro(candidate.expected_total_revenue)}</td>
                              <td>{isRecommended ? "Precio recomendado" : "Candidato"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* CURVA DE VALOR DE BELLMAN */}
              {pdeResult?.status === "ok" &&
                Array.isArray(pdeResult.price_value_curve) &&
                pdeResult.price_value_curve.length > 1 && (
                <div className="ms-panel ms-chart">
                  <div className="ms-chart-heading">
                    <div>
                      <div className="ms-eyebrow">
                        OPTIMIZACIÓN MULTIPERÍODO - PDE
                      </div>
                      <h2>
                        Ingresos esperados según el precio de hoy
                      </h2>
                    </div>
                  </div>

                  <p className="ms-muted">
                    Cada punto representa el ingreso esperado
                    durante los {pdeResult.horizon_days} días
                    restantes: se aplica ese precio hoy y se
                    sigue la política óptima desde mañana.
                  </p>

                  <div className="ms-plot">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={pdeResult.price_value_curve}
                        margin={{
                          top: 25,
                          right: 28,
                          bottom: 12,
                          left: 12
                        }}
                      >
                        <CartesianGrid
                          stroke="#394461"
                          strokeDasharray="4 4"
                        />
                        <XAxis
                          dataKey="price"
                          type="number"
                          domain={["dataMin", "dataMax"]}
                          tick={{ fill: "#aabce3" }}
                          tickFormatter={v => `${fmt(v, 2)} €`}
                        />
                        <YAxis
                          tick={{ fill: "#aabce3" }}
                          width={95}
                          domain={["auto", "auto"]}
                          tickFormatter={v => euro(v)}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#202a43",
                            border: "1px solid #65739a",
                            color: "#ffffff"
                          }}
                          labelFormatter={v =>
                            `Precio de hoy: ${euro(v)}`
                          }
                          formatter={v => [
                            euro(v), "Ingresos esperados"
                          ]}
                        />
                        <ReferenceLine
                          x={pdeResult.recommendation.price}
                          stroke="#51d6ab"
                          strokeDasharray="5 5"
                        />
                        <ReferenceLine
                          x={Number(custom.current_price)}
                          stroke="#aab8d1"
                          strokeDasharray="3 5"
                        />
                        <Line
                          type="linear"
                          dataKey="expected_total_revenue"
                          name="Ingresos esperados"
                          stroke="#51d6ab"
                          strokeWidth={2.8}
                          dot={{ r: 5 }}
                          activeDot={{ r: 7 }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="ms-chart-legend">
                    <span><i className="recommended" /> Precio recomendado</span>
                    <span><i className="current" /> Precio registrado</span>
                  </div>
                  <p className="ms-muted">
                    Nota: el eje vertical esta ampliado para facilitar la comparacion. Las diferencias visuales no representan incrementos proporcionales respecto a cero.
                  </p>

                  <p className="ms-muted">
                    Valores esperados de Bellman para cada precio
                    candidato, con el mismo estado inicial.
                    Modelo basado en datos sintéticos.
                  </p>
                </div>
              )}
                </div>
              </details>
              )}

              <details className="ms-result-disclosure">
                <summary>Previsión de demanda</summary>
                <div className="ms-result-disclosure-content">
              {/* DIFERENCIA DE INGRESOS INMEDIATOS */}

              <div className="ms-panel ms-difference">

                <Icon
                  name="insights"
                  size={24}
                />

                <div>
                  <strong>
                    {diff >= 0 ? "+" : "-"}
                    {euro(Math.abs(diff))}
                  </strong>

                  <p>
                    Diferencia de ingresos prevista frente al precio registrado evaluado.
                  </p>
                </div>

              </div>

              {/* GRÁFICO ORIGINAL DE XGBOOST */}

              <div className="ms-panel ms-chart">

                <div className="ms-chart-heading">

                  <div>
                    <div className="ms-eyebrow">
                      ANÁLISIS DE PRECIOS
                    </div>

                    <h2>
                      ¿Cómo cambia el resultado
                      según el precio?
                    </h2>
                  </div>

                  <div className="ms-tabs">

                    <button
                      type="button"
                      className={
                        chart === "revenue"
                          ? "active"
                          : ""
                      }
                      onClick={() =>
                        setChart("revenue")
                      }
                    >
                      Ingresos
                    </button>

                    <button
                      type="button"
                      className={
                        chart === "sales"
                          ? "active"
                          : ""
                      }
                      onClick={() =>
                        setChart("sales")
                      }
                    >
                      Entradas
                    </button>

                  </div>
                </div>

                <div className="ms-plot">

                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                  >
                    <LineChart
                      data={result.curve}
                      margin={{
                        top: 25,
                        right: 25,
                        bottom: 12,
                        left: 8
                      }}
                    >

                      <CartesianGrid
                        stroke="#394461"
                        strokeDasharray="4 4"
                      />

                      <XAxis
                        dataKey="price"
                        type="number"
                        domain={[
                          "dataMin",
                          "dataMax"
                        ]}
                        tick={{
                          fill: "#aabce3"
                        }}
                        tickFormatter={v =>
                          `${fmt(v)}€`
                        }
                      />

                      <YAxis
                        tick={{
                          fill: "#aabce3"
                        }}
                        width={58}
                      />

                      <Tooltip
                        contentStyle={{
                          background: "#202a43",
                          border: "1px solid #65739a",
                          color: "#ffffff"
                        }}
                        labelFormatter={v =>
                          `Precio: ${euro(v)}`
                        }
                        formatter={v =>
                          chart === "revenue"
                            ? euro(v)
                            : `${fmt(v)} entradas`
                        }
                      />

                      <ReferenceLine
                        x={reference.price}
                        stroke="#78b4e8"
                        strokeDasharray="5 5"
                        label={{
                          value: "Precio registrado",
                          fill: "#78b4e8",
                          position: "insideTopLeft"
                        }}
                      />

                      <ReferenceLine
                        x={optimal.price}
                        stroke="#b1a0ff"
                        strokeDasharray="4 4"
                        label={{
                          value: "Recomendado",
                          fill: "#b1a0ff",
                          position: "insideTopRight"
                        }}
                      />

                      <Line
                        type="linear"
                        dataKey={chart}
                        stroke="#b5a4ff"
                        strokeWidth={2.6}
                        dot={false}
                        isAnimationActive={false}
                      />

                    </LineChart>
                  </ResponsiveContainer>

                </div>
              </div>
                </div>
              </details>

              {/* EXPLICACIÓN ORIGINAL DEL MODELO */}

              <details className="ms-result-disclosure ms-methodology">

                <summary>
                  <Icon
                    name="psychology"
                    size={20}
                  />
                  Metodología y limitaciones
                </summary>

                <p>
                  XGBoost predice las ventas del
                  siguiente día para diferentes precios.
                  El optimizador selecciona el precio
                  con mayores ingresos estimados.
                </p>

                {pdeResult?.status === "ok" && (
                  <p>
                    Para la recomendación principal, XGBoost estima las ventas de los precios candidatos y la PDE evalúa los ingresos esperados durante todo el horizonte restante, considerando la política de precios futura. La demanda se modela con supuestos experimentales y datos sintéticos.
                  </p>
                )}

                <p>
                  Modelo utilizado:{" "}
                  <strong>
                    Tasa de ventas
                  </strong>
                </p>

                {result.diagnostics && (
                  <p>
                    Tramos donde sube la demanda al
                    subir el precio:{" "}

                    <strong>
                      {
                        result.diagnostics
                          .demand_increase_steps
                      }
                    </strong>

                    {" "}de{" "}

                    {
                      result.diagnostics
                        .price_points - 1
                    }.

                    {" "}Esta comprobación no demuestra
                    una relación causal entre
                    precio y ventas.
                  </p>
                )}

                <p>
                  Sensibilidad local:{" "}

                  <strong>
                    {
                      result.local_price_sensitivity ==
                      null
                        ? "No calculable"
                        : fmt(
                            result.local_price_sensitivity,
                            2
                          )
                    }
                  </strong>
                </p>

                <h3>
                  Estabilidad del precio recomendado
                </h3>

                <div className="ms-checks">

                  {result.sensitivity.map(s => (
                    <div key={s.scenario}>

                      <span>
                        {s.scenario}
                      </span>

                      <strong>
                        {s.optimal
                          ? euro(s.optimal.price)
                          : "Sin recomendación"}
                      </strong>

                      <small>
                        {fmt(
                          s.remaining_capacity,
                          0
                        )}{" "}
                        entradas disponibles
                      </small>

                    </div>
                  ))}

                </div>

              </details>

            </>
          )}

        </section>
      </div>
    </main>
  );
}
