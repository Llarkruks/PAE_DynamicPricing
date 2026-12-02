
import { NavLink } from "react-router-dom";

const navigation = [
  {
    path: "/",
    icon: "dashboard",
    label: "Inicio",
    group: "Operación",
    end: true
  },
  {
    path: "/multisport",
    icon: "tune",
    label: "Optimizar precios",
    group: "Operación"
  },
  {
    path: "/history",
    icon: "history",
    label: "Mis eventos",
    group: "Seguimiento"
  },
  {
    path: "/validation",
    icon: "monitoring",
    label: "Comparar estrategias",
    group: "Seguimiento"
  },
  {
    path: "/simulator",
    icon: "sports_soccer",
    label: "Simulador original",
    group: "Herramientas avanzadas"
  }
];

export default function Sidebar({ user, onLogout }) {
  return (
    <aside className="stadium-sidebar">

      <div className="brand">
        <span className="brand-mark material-symbols-outlined">
          stadium
        </span>

        <div>
          <strong>
            STADIUM<span>IQ</span>
          </strong>

          <small>PRICING INTELLIGENCE</small>
        </div>
      </div>

      <nav aria-label="Navegación principal">
        {navigation.map((item, index) => (
          <div className="nav-group" key={item.path}>
            {index === 0 || item.group !== navigation[index - 1].group
              ? <div className="nav-caption">{item.group}</div>
              : null}
            <NavLink
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                `nav-entry ${isActive ? "active" : ""}`
              }
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </NavLink>
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-user">
          <span className="material-symbols-outlined">account_circle</span>
          <span>{user.email}</span>
          <button type="button" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión">
            <span className="material-symbols-outlined">logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
