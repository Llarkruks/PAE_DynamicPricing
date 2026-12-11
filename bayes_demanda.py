"""Actualización bayesiana de la demanda (apartados 2 y 4.1 del documento).

IDEA EN UNA FRASE
-----------------
XGBoost se equivoca de forma sistemática con cada evento (no ve la elasticidad
ni la intensidad propias del evento). Resumimos ese error en UN número θ:

    demanda real del día  ~  NB( r = 9,  media = θ · μ_XGB )

    θ = 1   -> XGBoost acierta en media
    θ = 0.3 -> la demanda real es el 30 % de la prevista
    θ = 1.3 -> la demanda real es un 30 % mayor

No conocemos θ. Empezamos con una creencia inicial (PRIOR) y, cada día,
la corregimos con las ventas observadas (POSTERIOR). Eso es todo.

QUÉ HAY EN ESTE ARCHIVO
-----------------------
1. log_verosimilitud(...)     -> ecuaciones (6) y (7): cómo de probable es
                                 haber vendido "y" entradas si θ valiera X.
2. PosteriorTheta             -> ecuación (8): el posterior en una REJILLA
                                 de valores de θ (el método principal).
3. PosteriorGammaPoisson      -> ecuaciones (3)-(5): la versión con fórmula
                                 cerrada, solo para COMPROBAR la rejilla.
4. PosteriorThetaGamma        -> fase 5 (opcional): rejilla 2D que además
                                 aprende una corrección de la elasticidad γ.
5. prior_por_momentos(...)    -> ecuación (9): prior de Bayes empírico.

Este archivo NO importa XGBoost ni la PDE: es matemática pura, así que se
puede probar de forma aislada (ver tests/test_bayes.py).
"""
from __future__ import annotations

import numpy as np
from scipy.stats import gamma, nbinom, poisson

# Rejilla por defecto: 200 valores de θ entre 0,05 y 3 (apartado 2.5).
REJILLA_THETA = np.linspace(0.05, 3.0, 200)

# Dispersión de la binomial negativa que ya usa la PDE del proyecto.
FORMA_NB = 9.0


# ---------------------------------------------------------------------------
# 1. VEROSIMILITUD (ecuaciones 6 y 7)
# ---------------------------------------------------------------------------
def log_verosimilitud(theta, ventas, mu, stock, forma_nb=FORMA_NB):
    """log L(θ; ventas) para un día, evaluado en uno o varios valores de θ.

    Parámetros
    ----------
    theta    : número o array de valores de θ (por ejemplo, la rejilla).
    ventas   : entradas vendidas ese día (número entero).
    mu       : demanda media que predijo XGBoost para ese día y ese precio
               (la "media latente" de integracion_xgboost_pde.py).
    stock    : entradas disponibles al empezar el día.
    forma_nb : r de la binomial negativa. Si es None, se usa Poisson
               (sirve para comparar con la fórmula cerrada Gamma-Poisson).

    Demanda censurada (ecuación 7)
    ------------------------------
    Las ventas son min(demanda, stock). Si vendemos TODO el stock, no sabemos
    cuánta gente más quería comprar: solo sabemos que la demanda fue >= stock.
    Por eso en ese caso usamos P(D >= stock) en lugar de P(D = ventas).
    """
    theta = np.asarray(theta, dtype=float)
    media = theta * float(mu)               # media de la demanda si θ fuera cierto
    agotado = ventas >= stock               # ¿se ha vendido todo?

    if forma_nb is None:                    # --- versión Poisson ---
        if agotado:
            # P(D >= stock) = sf(stock - 1)   ("sf" = 1 - función de distribución)
            return poisson.logsf(stock - 1, media)
        return poisson.logpmf(ventas, media)

    # --- versión binomial negativa (la que usa el proyecto) ---
    # scipy parametriza la NB con (r, p); la media es r(1-p)/p, por tanto
    # para tener media θμ hay que usar p = r / (r + θμ).
    p = forma_nb / (forma_nb + media)
    if agotado:
        return nbinom.logsf(stock - 1, forma_nb, p)
    return nbinom.logpmf(ventas, forma_nb, p)


# ---------------------------------------------------------------------------
# 2. POSTERIOR EN REJILLA (apartado 2.5, ecuación 8)
# ---------------------------------------------------------------------------
class PosteriorTheta:
    """Creencia sobre θ guardada como pesos sobre una rejilla de valores.

    Uso típico (un día de ventas):
        post = PosteriorTheta(alpha0=4, beta0=4)
        post.actualizar(ventas=7, mu=12.3, stock=80)
        post.media()        # mejor estimación de θ
        post.intervalo()    # intervalo de credibilidad del 90 %
        post.muestrear(rng) # un θ al azar según el posterior (Thompson)
    """

    def __init__(self, alpha0=4.0, beta0=4.0, rejilla=REJILLA_THETA,
                 forma_nb=FORMA_NB):
        if alpha0 <= 0 or beta0 <= 0:
            raise ValueError('alpha0 y beta0 deben ser positivos')
        self.alpha0, self.beta0 = float(alpha0), float(beta0)
        self.rejilla = np.asarray(rejilla, dtype=float)
        self.forma_nb = forma_nb
        # PRIOR: densidad Gamma(forma=α0, tasa=β0) en cada punto de la rejilla.
        # (scipy usa "scale" = 1/tasa.)  Guardamos LOGARITMOS para evitar
        # números diminutos que el ordenador redondearía a 0.
        self.log_pesos = gamma.logpdf(self.rejilla, a=self.alpha0,
                                      scale=1.0 / self.beta0)
        self._normalizar()
        self.historial = []                 # lista de (ventas, mu, stock)

    # -- pasos internos ----------------------------------------------------
    def _normalizar(self):
        # Restar el máximo antes de exp() no cambia el resultado tras
        # normalizar, pero evita desbordamientos numéricos.
        self.log_pesos = self.log_pesos - self.log_pesos.max()
        pesos = np.exp(self.log_pesos)
        self.pesos = pesos / pesos.sum()

    # -- la actualización bayesiana --------------------------------------
    def actualizar(self, ventas, mu, stock):
        """Bayes en una línea: log posterior = log prior + log verosimilitud.

        Se puede llamar una vez por día: el posterior de hoy es el prior de
        mañana (ecuación 2).
        """
        ventas, stock = int(ventas), int(stock)
        if stock <= 0 or mu <= 0:
            return self                     # sin stock o sin demanda: no hay información
        self.log_pesos = self.log_pesos + log_verosimilitud(
            self.rejilla, ventas, mu, stock, self.forma_nb)
        self._normalizar()
        self.historial.append((ventas, float(mu), stock))
        return self

    # -- resúmenes del posterior ----------------------------------------
    def media(self):
        """Media posterior Σ w_k θ_k  (estimación puntual de θ)."""
        return float(np.dot(self.pesos, self.rejilla))

    def percentil(self, q):
        """Valor de θ que deja una probabilidad q a su izquierda."""
        acumulado = np.cumsum(self.pesos)
        return float(self.rejilla[np.searchsorted(acumulado, q)])

    def intervalo(self, nivel=0.90):
        """Intervalo de credibilidad central (por defecto, del 90 %)."""
        cola = (1.0 - nivel) / 2.0
        return self.percentil(cola), self.percentil(1.0 - cola)

    def muestrear(self, rng):
        """Un valor de θ elegido al azar con probabilidad igual a su peso."""
        return float(rng.choice(self.rejilla, p=self.pesos))

    def puntos_representativos(self, n=9):
        """Resume el posterior en n valores de θ igual de probables.

        Se usan en la PDE "predictiva": en lugar de mezclar 200 binomiales
        negativas (lento), mezclamos n con peso 1/n cada una. Los puntos son
        los percentiles 1/(2n), 3/(2n), ..., es decir, el centro de cada
        "trozo" de probabilidad 1/n.
        """
        cuantiles = (np.arange(n) + 0.5) / n
        thetas = np.array([self.percentil(q) for q in cuantiles])
        return thetas, np.full(n, 1.0 / n)

    def indice_mas_cercano(self, valor):
        """Posición de la rejilla más cercana a un valor (para la caché)."""
        return int(np.abs(self.rejilla - valor).argmin())

    def resumen(self):
        bajo, alto = self.intervalo()
        return {'theta_media': round(self.media(), 4),
                'theta_p05': round(bajo, 4), 'theta_p95': round(alto, 4),
                'dias_observados': len(self.historial)}


# ---------------------------------------------------------------------------
# 3. MODELO CONJUGADO GAMMA-POISSON (apartado 2.3, ecuaciones 3-5)
# ---------------------------------------------------------------------------
class PosteriorGammaPoisson:
    """Versión con fórmula cerrada: solo sumas.

    θ | datos ~ Gamma( α0 + Σ ventas ,  β0 + Σ μ )

    Supone demanda Poisson y SIN censura, así que es una aproximación.
    La usamos para comprobar que la rejilla está bien programada: con
    forma_nb=None y sin agotar stock, ambas deben dar el mismo resultado.
    """

    def __init__(self, alpha0=4.0, beta0=4.0):
        self.alpha, self.beta = float(alpha0), float(beta0)

    def actualizar(self, ventas, mu, stock=None):
        self.alpha += ventas        # α0 actúa como "ventas ficticias"
        self.beta += mu             # β0 actúa como "demanda prevista ficticia"
        return self

    def media(self):
        return self.alpha / self.beta                     # ecuación (5)

    def intervalo(self, nivel=0.90):
        cola = (1.0 - nivel) / 2.0
        dist = gamma(a=self.alpha, scale=1.0 / self.beta)
        return float(dist.ppf(cola)), float(dist.ppf(1.0 - cola))

    def predictiva_manana(self, mu):
        """Ventas de mañana integrando la incertidumbre sobre θ.

        Es una binomial negativa con r = α y p = β / (β + μ): la misma
        familia de distribuciones que usa la PDE del proyecto.
        """
        return nbinom(self.alpha, self.beta / (self.beta + mu))


# ---------------------------------------------------------------------------
# 4. FASE 5 (OPCIONAL): NIVEL θ Y ELASTICIDAD γ EN UNA REJILLA 2D
# ---------------------------------------------------------------------------
class PosteriorThetaGamma:
    """Rejilla 2D para aprender también la sensibilidad al precio.

    media de la demanda = θ · μ_XGB · (precio / precio_base) ^ (−γ)

    θ corrige el NIVEL y γ corrige la PENDIENTE de la respuesta al precio
    (γ = 0 significa que XGBoost ya acierta la elasticidad). Es exactamente
    lo mismo que PosteriorTheta, pero los pesos forman una tabla θ × γ.
    El prior de γ es una normal centrada en 0.
    """

    def __init__(self, alpha0=4.0, beta0=4.0, sigma_gamma=1.0,
                 rejilla_theta=np.linspace(0.05, 3.0, 60),
                 rejilla_gamma=np.linspace(-2.0, 2.0, 21), forma_nb=FORMA_NB):
        self.rejilla_theta = np.asarray(rejilla_theta, float)
        self.rejilla_gamma = np.asarray(rejilla_gamma, float)
        self.forma_nb = forma_nb
        log_prior_theta = gamma.logpdf(self.rejilla_theta, a=alpha0, scale=1.0 / beta0)
        log_prior_gamma = -0.5 * (self.rejilla_gamma / sigma_gamma) ** 2
        # Tabla [i_theta, i_gamma]; los priors son independientes -> se suman.
        self.log_pesos = log_prior_theta[:, None] + log_prior_gamma[None, :]
        self._normalizar()
        self.historial = []

    def _normalizar(self):
        self.log_pesos = self.log_pesos - self.log_pesos.max()
        pesos = np.exp(self.log_pesos)
        self.pesos = pesos / pesos.sum()

    def factor(self, theta, gamma_, precio, precio_base):
        """Multiplicador total de μ_XGB para un (θ, γ) y un precio."""
        return theta * (precio / precio_base) ** (-gamma_)

    def actualizar(self, ventas, mu, stock, precio, precio_base):
        if stock <= 0 or mu <= 0:
            return self
        # Para cada γ de la rejilla, la media es θ·(μ·(p/p_base)^−γ): basta
        # con llamar a la verosimilitud 1D con un μ distinto por columna.
        for g, gamma_ in enumerate(self.rejilla_gamma):
            mu_g = mu * (precio / precio_base) ** (-gamma_)
            self.log_pesos[:, g] += log_verosimilitud(
                self.rejilla_theta, int(ventas), mu_g, int(stock), self.forma_nb)
        self._normalizar()
        self.historial.append((int(ventas), float(mu), int(stock), float(precio)))
        return self

    def media(self):
        """Medias posteriores (θ, γ) sumando los pesos por filas/columnas."""
        theta = float(np.dot(self.pesos.sum(axis=1), self.rejilla_theta))
        gamma_ = float(np.dot(self.pesos.sum(axis=0), self.rejilla_gamma))
        return theta, gamma_

    def muestrear(self, rng):
        k = rng.choice(self.pesos.size, p=self.pesos.ravel())
        i, g = np.unravel_index(k, self.pesos.shape)
        return float(self.rejilla_theta[i]), float(self.rejilla_gamma[g])


# ---------------------------------------------------------------------------
# 5. PRIOR DE BAYES EMPÍRICO (apartado 2.6, ecuación 9)
# ---------------------------------------------------------------------------
def prior_por_momentos(cocientes):
    """α0, β0 de una Gamma con la misma media y varianza que los cocientes.

    cocientes: para cada evento del test, ventas reales / ventas previstas.
    Si su media es m y su varianza v:   α0 = m² / v,   β0 = m / v.
    """
    c = np.asarray(cocientes, dtype=float)
    c = c[np.isfinite(c)]
    if len(c) < 2:
        raise ValueError('Hacen falta al menos 2 cocientes')
    m, v = float(c.mean()), float(c.var(ddof=1))
    if v <= 0:
        raise ValueError('Varianza nula: no se puede calcular el prior')
    return m * m / v, m / v
