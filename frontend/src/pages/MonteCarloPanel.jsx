
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { API, authHeaders } from "../auth";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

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

const STRATEGIES = {
  precio_fijo: "Precio fijo",
  XGBoost_inmediato: "Recomendación inmediata",
  XGBoost_PDE: "Optimización multiperíodo",
  // Método bayesiano: la PDE que aprende la demanda real día a día.
  PDE_bayes_EC: "Multiperíodo bayesiana"
};

const STRATEGY_DETAILS = {
  precio_fijo: "Precio de referencia constante",
  XGBoost_inmediato: "XGBoost inmediato",
  XGBoost_PDE: "XGBoost + programación dinámica estocástica",
  PDE_bayes_EC: "XGBoost + PDE que aprende la demanda real con las ventas de cada día"
};

const COLORS = {
  precio_fijo: "#8794b5",
  XGBoost_inmediato: "#a99aff",
  XGBoost_PDE: "#65d9bb",
  PDE_bayes_EC: "#ffb86b"
};

const SPORTS = {
  football: "Fútbol",
  basketball: "Baloncesto",
  tennis: "Tenis",
  running: "Running"
};

const CATEGORIES = {
  general: "Entrada general",
  premium: "Entrada premium",
  standard: "Entrada estándar",
  vip: "Entrada VIP",
  premium_registration: "Inscripción premium",
  day_session: "Sesión de día",
  evening_session: "Sesión de tarde"
};

const labelForMetric = metric => ({
  occupancy: "Venta de inventario",
  sellout: "Probabilidad de agotamiento"
}[metric] || "Ingresos");


function makePayload(event) {
  const custom = event.custom || {};

  const categoricalFields = [
    "tournament_round",
    "playoff_phase",
    "singles_doubles",
    "tournament_category",
    "session_schedule",
    "registration_tier"
  ];

  const fields = Object.fromEntries(
    Object.entries(custom).map(([key, value]) => {
      if (value === "" || value == null) {
        return [key, null];
      }

      if (categoricalFields.includes(key)) {
        return [key, String(value)];
      }

      const number = Number(value);

      return [
        key,
        Number.isFinite(number) ? number : null
      ];
    })
  );

  return {
    sport_type: event.sport,
    ticket_category: event.ticketCategory,
    days_remaining: Number(event.days),
    event_name: event.eventName || "Mi evento",
    model: event.model || "rate",
    ...fields
  };
}


function validatePayload(payload) {
  if (!payload.sport_type || !payload.ticket_category) {
    return "Falta el deporte o la categoría.";
  }

  if (
    !Number.isInteger(payload.days_remaining) ||
    payload.days_remaining < 1 ||
    payload.days_remaining > 15
  ) {
    return "Monte Carlo admite entre 1 y 15 días.";
  }

  if (
    !Number.isInteger(payload.remaining_capacity) ||
    payload.remaining_capacity < 1 ||
    payload.remaining_capacity > 5000
  ) {
    return "Introduce entre 1 y 5000 entradas disponibles.";
  }

  if (
    !Number.isInteger(payload.category_capacity) ||
    payload.category_capacity < payload.remaining_capacity
  ) {
    return "El aforo del evento no es válido.";
  }

  if (
    !(payload.current_price > 0) ||
    !(
      (payload.reference_price ?? payload.current_price) > 0
    )
  ) {
    return "El evento necesita precios válidos.";
  }

  if (
    !Number.isFinite(payload.popularity_index) ||
    !Number.isFinite(payload.event_importance)
  ) {
    return "Faltan datos de popularidad o importancia.";
  }

  return null;
}

export default function MonteCarloPanel() {
  const [searchParams] = useSearchParams();
  const requestedEventId = searchParams.get("eventId") || "";
  const [events, setEvents] = useState([]);
  const [selectedId, setSelectedId] = useState("");

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("summary");
  const [sensitivityMetric, setSensitivityMetric] = useState("revenue");

  // El escenario principal es siempre XGBoost al 100 %.
  const [scenario, setScenario] = useState(100);

  useEffect(() => {
    let active = true;

    axios.get(`${API}/api/v7/events`, {
      headers: authHeaders()
    })
      .then(response => {
        if (!active) return;

        const savedEvents = Array.isArray(response.data) ? response.data : [];
        setEvents(savedEvents);
        if (requestedEventId && savedEvents.some(
          event => event.id === requestedEventId
        )) {
          setSelectedId(requestedEventId);
        }
      })
      .catch(() => {
        if (active) {
          setError("No se pudieron cargar los eventos guardados.");
        }
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });

    return () => {
      active = false;
    };
  }, [requestedEventId]);

  const selectedEvent = events.find(
    event => event.id === selectedId
  );

  const activeScenario = result?.scenarios?.find(
    item => Number(item.demanda_porcentaje) === scenario
  );

  const rows = activeScenario?.resultados || [];

  const fixed = rows.find(
    row => row.politica === "precio_fijo"
  );

  const immediate = rows.find(
    row => row.politica === "XGBoost_inmediato"
  );

  const chartData = rows.map(row => ({
    key: row.politica,
    name: STRATEGIES[row.politica] || row.politica,
    ingresos: row.ingresos_medios_eur
  }));
  const sensitivityScenarios = [30, 60, 100, 130].map(factor => {
    const scenarioResult = result?.scenarios?.find(
      item => Number(item.demanda_porcentaje) === factor
    );
    const scenarioRows = scenarioResult?.resultados || [];
    const maxRevenue = scenarioRows.length
      ? Math.max(...scenarioRows.map(row => Number(row.ingresos_medios_eur)))
      : null;
    const winners = maxRevenue === null
      ? []
      : scenarioRows.filter(row =>
          Math.abs(Number(row.ingresos_medios_eur) - maxRevenue) < 0.005
        );
    return {
      factor,
      rows: scenarioRows,
      maxRevenue,
      winners
    };
  });

  // Un empate se determina con la precision de ingresos mostrada (centimos).
  const maxIngresos = rows.length
    ? Math.max(...rows.map(row => Number(row.ingresos_medios_eur)))
    : null;

  const ganadoras = maxIngresos === null
    ? []
    : rows.filter(row =>
        Math.abs(Number(row.ingresos_medios_eur) - maxIngresos) < 0.005
      );

  const etiquetaGanadoras = ganadoras.length > 1
    ? `Empate en ingresos medios: ${ganadoras.map(row =>
        STRATEGIES[row.politica] || row.politica
      ).join(" y ")}`
    : ganadoras.length === 1
      ? STRATEGIES[ganadoras[0].politica] || ganadoras[0].politica
      : "No disponible";
  const winningStrategy = ganadoras.length === 1 ? ganadoras[0] : null;
  const bestDifferenceFromFixed = maxIngresos !== null && fixed
    ? maxIngresos - fixed.ingresos_medios_eur
    : null;
  const bestDifferenceFromImmediate = maxIngresos !== null && immediate
    ? maxIngresos - immediate.ingresos_medios_eur
    : null;
  const improvement = fixed?.ingresos_medios_eur > 0 && maxIngresos !== null
    ? (maxIngresos / fixed.ingresos_medios_eur - 1) * 100
    : null;
  const occupancyTradeoff = Boolean(
    fixed
    && ganadoras.length
    && ganadoras.some(row =>
      row.politica !== "precio_fijo"
      && Number(row.ocupacion_media_pct) < Number(fixed.ocupacion_media_pct)
    )
  );

  async function runSimulation() {
    if (loading) return;
    if (!selectedEvent) {
      setError("Selecciona un evento guardado.");
      return;
    }

    const payload = makePayload(selectedEvent);
    const validationError = validatePayload(payload);

    if (validationError) {
      setError(validationError);
      setResult(null);
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);
    setScenario(100);
    setActiveTab("summary");
    setSensitivityMetric("revenue");

    try {
      const response = await axios.post(
        `${API}/api/v7/custom/montecarlo`,
        payload,
        {
          params: {
            replicas: 100,
            forma_nb: 9
          }
        }
      );

      if (response.data.status !== "ok") {
        throw new Error(
          response.data.message ||
          "La simulación no ha finalizado correctamente."
        );
      }

      setResult(response.data);

    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : err.message ||
            "No se pudo ejecutar Monte Carlo."
      );

    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mc-panel-root">
      <section
        className={`mc-selection${result ? " mc-selection-compact" : ""}`}
        aria-label="Selección del evento y escenario"
      >
        <label className="mc-event-select">
          <span>Evento guardado</span>
          <select
            value={selectedId}
            disabled={loadingEvents || loading}
            onChange={event => {
              setSelectedId(event.target.value);
              setResult(null);
              setError("");
              setScenario(100);
              setActiveTab("summary");
              setSensitivityMetric("revenue");
            }}
          >
            <option value="">
              {loadingEvents ? "Cargando eventos..." : "Selecciona un evento"}
            </option>
            {events.map(event => (
              <option key={event.id} value={event.id}>
                {event.eventName || event.id}
              </option>
            ))}
          </select>
        </label>

        <div className="mc-scenario-config">
          <div>
            <strong>{result ? "Evento comparado" : "Configuración del escenario"}</strong>
            <p>
              {selectedEvent
                ? `${selectedEvent.eventName || "Evento sin nombre"} · ${SPORTS[selectedEvent.sport] || selectedEvent.sport} · ${CATEGORIES[selectedEvent.ticketCategory] || selectedEvent.ticketCategory} · ${selectedEvent.days} días · ${fmt(selectedEvent.custom?.remaining_capacity, 0)} entradas disponibles`
                : "Selecciona un evento guardado para revisar sus datos."}
            </p>
            {!result && (
              <small>
                La comparación usa la demanda prevista como referencia; cambiar la métrica o consultar escenarios no ejecuta otra simulación.
              </small>
            )}
          </div>
          <button
            type="button"
            className="mc-run-button"
            onClick={runSimulation}
            disabled={loading || loadingEvents || !selectedId}
          >
            {loading ? "Simulando..." : result ? "Actualizar comparación" : "Comparar estrategias"}
          </button>
        </div>
      </section>

      {!loadingEvents && events.length === 0 && (
        <p className="mc-empty-state">
          Guarda primero un evento desde el simulador multideporte para poder evaluarlo.
        </p>
      )}

      {error && <div role="alert" className="mc-error">{error}</div>}

      {result && (
        <>
          <div className="mc-results-heading">
            <div>
              <div className="mc-section-kicker">RESULTADOS DEL ANÁLISIS</div>
              <h3>
                {scenario === 100
                  ? "Demanda prevista · 100 %"
                  : `Escenario de demanda · ${scenario} %`}
              </h3>
            </div>
            <p>
              {fmt(result.replicas, 0)} simulaciones por estrategia
              <span>·</span>
              {fmt(result.days_remaining, 0)} días de ingresos acumulados
            </p>
          </div>

          <nav className="mc-result-tabs" aria-label="Secciones de resultados">
            {[
              ["summary", "Resumen ejecutivo"],
              ["scenarios", "Escenarios de demanda"],
              ["technical", "Detalle técnico"]
            ].map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                className={activeTab === tab ? "active" : ""}
                onClick={() => setActiveTab(tab)}
              >
                {label}
              </button>
            ))}
          </nav>

          {activeTab === "summary" && (
            <div className="mc-tab-panel">
              <section className="mc-executive-summary">
                <div className="mc-section-kicker">ESTRATEGIA CON MAYOR INGRESO MEDIO</div>
                <h3 className="mc-executive-title">{etiquetaGanadoras}</h3>
                {bestDifferenceFromFixed !== null && improvement !== null ? (
                  <div className="mc-summary-metrics">
                    <div>
                      <small>Diferencia absoluta frente al precio fijo</small>
                      <strong>
                        {bestDifferenceFromFixed >= 0 ? "+" : ""}
                        {euro(bestDifferenceFromFixed)}
                      </strong>
                    </div>
                    <div>
                      <small>Diferencia porcentual frente al precio fijo</small>
                      <strong>
                        {improvement >= 0 ? "+" : ""}
                        {fmt(improvement, 2)} %
                      </strong>
                    </div>
                    {bestDifferenceFromImmediate !== null && (
                      <div>
                        <small>Diferencia frente a la recomendación inmediata</small>
                        <strong>
                          {bestDifferenceFromImmediate >= 0 ? "+" : ""}
                          {euro(bestDifferenceFromImmediate)}
                        </strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mc-summary-explanation">
                    La referencia de precio fijo no está disponible en esta respuesta; no se calcula una diferencia frente a ella.
                  </p>
                )}
                <p className="mc-summary-explanation">
                  El precio fijo mantiene el precio de referencia del evento, que puede diferir del precio registrado. Los ingresos medios se acumulan durante {fmt(result.days_remaining, 0)} días; son una simulación, no una garantía de rendimiento.
                </p>
                {ganadoras.length > 1 && (
                  <p className="mc-summary-explanation">
                    El empate corresponde a ingresos medios iguales al céntimo mostrado. La proporción de venta del inventario disponible y el riesgo pueden diferir.
                  </p>
                )}
                {occupancyTradeoff && (
                  <p className="mc-summary-caveat">
                    Al menos una estrategia empatada o con mayor ingreso medio vende una proporción menor del inventario disponible que el precio fijo. Revisa el inventario y los indicadores de riesgo antes de decidir.
                  </p>
                )}
              </section>

              <section className="mc-visual-comparison">
                <div className="mc-section-kicker">COMPARACIÓN VISUAL DE ESTRATEGIAS</div>
                <div className="mc-chart" aria-label="Comparación visual de ingresos medios">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 8, right: 90, bottom: 8, left: 8 }}
                    >
                      <CartesianGrid stroke="#34405a" strokeDasharray="4 4" vertical={false} />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={190}
                        tick={{ fill: "#c5cee0", fontSize: 13 }}
                      />
                      <XAxis
                        type="number"
                        tick={{ fill: "#c5cee0", fontSize: 12 }}
                        tickFormatter={value => fmt(value, 0)}
                      />
                      <Tooltip
                        formatter={value => euro(value)}
                        contentStyle={{
                          background: "#182235",
                          border: "1px solid #52617b",
                          borderRadius: 8,
                          color: "#fff"
                        }}
                      />
                      <Bar dataKey="ingresos" name="Ingresos medios" radius={[0, 6, 6, 0]}>
                        <LabelList
                          dataKey="ingresos"
                          position="right"
                          formatter={value => euro(value)}
                          fill="#edf0ff"
                          fontSize={12}
                        />
                        {chartData.map(item => (
                          <Cell key={item.key} fill={COLORS[item.key] || "#a99aff"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="mc-occupancy-summary" aria-label="Porcentaje del inventario disponible vendido por estrategia">
                <div className="mc-section-kicker">VENTA DEL INVENTARIO DISPONIBLE</div>
                <p className="mc-metric-explanation">
                  Porcentaje medio de las entradas disponibles al inicio que se venden durante el horizonte simulado; no representa la ocupación total de la categoría.
                </p>
                <div className="mc-occupancy-summary-grid">
                  {rows.map(row => {
                    const occupancy = Math.max(
                      0,
                      Math.min(100, Number(row.ocupacion_media_pct) || 0)
                    );
                    return (
                      <article key={row.politica}>
                        <div>
                          <span>{STRATEGIES[row.politica] || row.politica}</span>
                          <strong>{fmt(row.ocupacion_media_pct)} %</strong>
                        </div>
                        <span
                          className="mc-occupancy-track"
                          role="progressbar"
                          aria-label={`Porcentaje del inventario disponible vendido con ${STRATEGIES[row.politica] || row.politica}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={occupancy}
                        >
                          <span style={{ width: `${occupancy}%` }} />
                        </span>
                          <small>
                            Agotamiento: {fmt(row.probabilidad_agotamiento_pct)} %
                          </small>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === "scenarios" && (
            <section className="mc-tab-panel mc-scenarios-panel">
              <div className="mc-section-kicker">INCERTIDUMBRE Y SENSIBILIDAD</div>
              <h3>Escenarios de demanda</h3>
              <p>
                Cambia la métrica o el escenario para explorar la respuesta disponible. Estas acciones no vuelven a ejecutar Monte Carlo ni recalculan las políticas.
              </p>
              <div className="mc-metric-picker" role="group" aria-label="Métrica de sensibilidad">
                {[
                  ["revenue", "Ingresos"],
                  ["occupancy", "Venta de inventario"],
                  ["sellout", "Probabilidad de agotamiento"]
                ].map(([metric, label]) => (
                  <button
                    key={metric}
                    type="button"
                    className={sensitivityMetric === metric ? "active" : ""}
                    aria-pressed={sensitivityMetric === metric}
                    onClick={() => setSensitivityMetric(metric)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mc-metric-explanation">
                {sensitivityMetric === "revenue"
                  ? "Ingresos medios acumulados en el horizonte simulado."
                  : sensitivityMetric === "occupancy"
                    ? "Porcentaje medio del inventario disponible al inicio que se vende durante el horizonte; no es la ocupación total de la categoría."
                    : "Riesgo estimado de agotar el inventario; un valor alto puede reflejar demanda fuerte, pero también ventas potenciales no atendidas."}
              </p>
              <div className="mc-table-scroll">
                <table className="mc-scenario-matrix">
                  <thead>
                    <tr>
                      <th>Demanda</th>
                      {Object.keys(STRATEGIES).map(strategy => (
                        <th key={strategy}>{STRATEGIES[strategy]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sensitivityScenarios.map(item => (
                      <tr
                        key={item.factor}
                        className={scenario === item.factor ? "selected" : ""}
                      >
                        <th scope="row">
                          <button
                            type="button"
                            onClick={() => setScenario(item.factor)}
                            disabled={!item.rows.length}
                            aria-pressed={scenario === item.factor}
                          >
                            {item.factor === 100 ? "Prevista · 100 %" : `${item.factor} %`}
                          </button>
                        </th>
                        {Object.keys(STRATEGIES).map(strategy => {
                          const row = item.rows.find(resultRow => resultRow.politica === strategy);
                          const isWinner = row && item.maxRevenue !== null
                            && Math.abs(Number(row.ingresos_medios_eur) - item.maxRevenue) < 0.005;
                          const metricValue = row
                            ? ({
                                revenue: row.ingresos_medios_eur,
                                occupancy: row.ocupacion_media_pct,
                                sellout: row.probabilidad_agotamiento_pct
                              })[sensitivityMetric]
                            : null;
                          const meterValue = Math.max(
                            0,
                            Math.min(100, Number(metricValue) || 0)
                          );
                          return (
                            <td key={`${item.factor}-${strategy}`}>
                              {row ? (
                                <div className="mc-matrix-value">
                                  <strong>
                                    {sensitivityMetric === "revenue"
                                      ? euro(metricValue)
                                      : metricValue == null
                                        ? "—"
                                        : `${fmt(metricValue)} %`}
                                  </strong>
                                  {sensitivityMetric !== "revenue" && metricValue != null && (
                                    <span
                                      className={`mc-metric-track mc-metric-track-${sensitivityMetric}`}
                                      role="img"
                                      aria-label={`${labelForMetric(sensitivityMetric)} ${fmt(metricValue)} %`}
                                    >
                                      <span style={{ width: `${meterValue}%` }} />
                                    </span>
                                  )}
                                  {sensitivityMetric === "revenue" && isWinner && (
                                    <span className="mc-winner-mark">
                                      {item.winners.length > 1
                                        ? "Empate en el escenario"
                                        : "Mayor ingreso medio"}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="mc-sensitivity-unavailable">Sin resultado disponible</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "technical" && (
            <section className="mc-tab-panel mc-detailed-results">
              <div className="mc-section-kicker">RESULTADOS DETALLADOS</div>
              <h3>Comparación por estrategia</h3>
              <p>
                Diferencias calculadas frente al precio fijo para el escenario seleccionado: {scenario} %.
              </p>
              <div className="mc-table-scroll">
                <table className="mc-results-table">
                  <thead>
                    <tr>
                      {[
                        "Estrategia",
                        "Ingresos medios",
                        "Diferencia vs. precio fijo",
                        "Inventario vendido (%)",
                        "Prob. agotamiento",
                        "Intervalo P5–P95",
                        "Variabilidad"
                      ].map(label => <th key={label}>{label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => {
                      const vsFixed = fixed
                        ? Number(row.ingresos_medios_eur) - Number(fixed.ingresos_medios_eur)
                        : null;
                      const vsFixedPercent = fixed?.ingresos_medios_eur > 0
                        ? (vsFixed / Number(fixed.ingresos_medios_eur)) * 100
                        : null;
                      const isWinner = ganadoras.some(winner => winner.politica === row.politica);
                      const equalQuantiles = Math.abs(
                        Number(row.ingresos_p95_eur) - Number(row.ingresos_p05_eur)
                      ) < 0.005;
                      const occupancy = Math.max(
                        0,
                        Math.min(100, Number(row.ocupacion_media_pct) || 0)
                      );
                      return (
                        <tr key={row.politica}>
                          <th scope="row">
                            <strong>{STRATEGIES[row.politica] || row.politica}</strong>
                            <small>{STRATEGY_DETAILS[row.politica]}</small>
                            {isWinner && (
                              <span className="mc-winner-mark">
                                {ganadoras.length > 1 ? "Empate en ingresos medios" : "Mayor ingreso medio"}
                              </span>
                            )}
                          </th>
                          <td>{euro(row.ingresos_medios_eur)}</td>
                          <td>
                            {row.politica === "precio_fijo" || vsFixed === null
                              ? "Referencia"
                              : `${vsFixed >= 0 ? "+" : ""}${euro(vsFixed)} · ${vsFixedPercent >= 0 ? "+" : ""}${fmt(vsFixedPercent, 2)} %`}
                          </td>
                          <td>
                            <div className="mc-occupancy-cell">
                              <span>{fmt(row.ocupacion_media_pct)} %</span>
                              <span
                                className="mc-occupancy-track"
                                role="progressbar"
                                aria-label={`Porcentaje del inventario disponible vendido con ${STRATEGIES[row.politica] || row.politica}`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={occupancy}
                              >
                                <span style={{ width: `${occupancy}%` }} />
                              </span>
                            </div>
                          </td>
                          <td>{fmt(row.probabilidad_agotamiento_pct)} %</td>
                          <td>
                            {euro(row.ingresos_p05_eur)} – {euro(row.ingresos_p95_eur)}
                            {equalQuantiles && (
                              <small className="mc-quantile-note">
                                Intervalo de amplitud cero al céntimo mostrado; no implica incertidumbre real nula.
                              </small>
                            )}
                          </td>
                          <td>{euro(row.desviacion_ingresos_eur)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <details className="mc-methodology">
                <summary>Metodología avanzada y cómo interpretar los resultados</summary>
                <div>
                  <h4>XGBoost, PDE y Monte Carlo</h4>
                  <p>
                    XGBoost genera las predicciones de ventas. La PDE calcula una política de precios considerando los días restantes y el inventario. Monte Carlo evalúa el comportamiento de esa política.
                  </p>
                  <p>
                    La distribución binomial negativa introduce variabilidad aleatoria en la demanda. Los escenarios opcionales del 30 %, 60 % y 130 % representan cambios hipotéticos respecto a la previsión. Las políticas se calculan con la demanda de referencia.
                  </p>
                  <p>
                    P5–P95 contiene aproximadamente el 90 % central de los ingresos simulados: P5 representa un escenario desfavorable y P95 uno favorable. La desviación típica resume la dispersión de los resultados, pero no sustituye a la probabilidad de agotar las entradas.
                  </p>
                  <p>
                    Las simulaciones están condicionadas al modelo XGBoost. No constituyen una validación independiente con ventas reales. La dispersión r={result.forma_nb} tampoco ha sido calibrada empíricamente.
                  </p>
                  <p>
                    En esta comparación las tres estrategias utilizan la misma rejilla de cinco precios. El optimizador inmediato de la pantalla principal utiliza una búsqueda más amplia.
                  </p>
                  <p>
                    La estrategia de precio fijo mantiene el precio de referencia del evento; no debe interpretarse automáticamente como el precio registrado.
                  </p>
                  <p>
                    {occupancyTradeoff
                      ? "La estrategia o estrategias con mayor ingreso medio no implican necesariamente una mayor proporción de venta del inventario disponible."
                      : winningStrategy
                        ? `En este escenario, ${STRATEGIES[winningStrategy.politica]} obtiene el mayor ingreso medio entre las estrategias comparadas.`
                        : "Las estrategias empatadas comparten el mayor ingreso medio mostrado; otros indicadores pueden diferenciarlas."}
                  </p>
                </div>
              </details>
            </section>
          )}
        </>
      )}
    </section>
  );
}
