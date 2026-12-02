import MonteCarloPanel from "./MonteCarloPanel";
import "./Validation.css";

export default function Validation() {
  return (
    <main className="validation-page validation-redesign">
      <header className="validation-header validation-redesign-header">
        <div className="validation-eyebrow">STADIUM IQ / Comparador de estrategias</div>
        <h1>¿Qué estrategia genera más ingresos?</h1>
        <p>
          Compara tres políticas de precios para un mismo evento mediante
          simulación Monte Carlo. Analiza ingresos, ocupación e incertidumbre
          utilizando las predicciones de XGBoost.
        </p>
      </header>

      <MonteCarloPanel />

      <footer className="validation-redesign-footer">
        <strong>Alcance de la evaluación</strong>
        <p>
          Los resultados proceden de datos sintéticos y simulaciones condicionadas
          a XGBoost; no equivalen a una validación con ventas reales.
        </p>
      </footer>
    </main>
  );
}
