"""Ecuación de Bellman (10) reutilizable con la demanda corregida por θ.

¿POR QUÉ UN ARCHIVO NUEVO?
--------------------------
La función resolver() de integracion_xgboost_pde.py hace dos cosas a la vez:
  1) llama a XGBoost para obtener las medias de demanda (la parte LENTA), y
  2) resuelve Bellman con esas medias (la parte RÁPIDA).

La política bayesiana tiene que volver a resolver Bellman cada día con
θ · μ, pero NO necesita volver a llamar a XGBoost: las medias μ ya están
guardadas en resultado.medias_latentes. Por eso aquí solo está el paso 2.
Así no hay que tocar el archivo original (el documento proponía separarlo
dentro de ese archivo; ver README_BAYES.md).

QUÉ CAMBIA RESPECTO A LA PDE ORIGINAL
-------------------------------------
* Misma ecuación, mismas transiciones y mismo desempate entre precios, así
  que con θ = 1 da EXACTAMENTE los mismos valores (lo comprueba el test).
* Acepta una MEZCLA de demandas: lista de (multiplicador, peso). Con un solo
  multiplicador θ̂ es la PDE de "equivalente cierto"; con varios puntos del
  posterior es la PDE "predictiva" (apartado 3.2).
* Está vectorizada con NumPy (todas las entradas y precios de un día a la
  vez), unas 50-100 veces más rápida que el bucle original. Hace falta,
  porque se resuelve muchas veces dentro del Monte Carlo.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.special import gammaln
from scipy.stats import nbinom


@dataclass
class ResultadoBellman:
    politica: np.ndarray      # [día, nivel de stock] -> índice del precio óptimo
    valores: np.ndarray       # [día, nivel de stock] -> ingreso esperado V(t, s)
    niveles_stock: np.ndarray

    def indice_precio(self, dia, indice_stock):
        return int(self.politica[dia, indice_stock])


def resolver_bellman(medias, precios, niveles_stock, forma_nb=9.0,
                     componentes=((1.0, 1.0),), dias=None):
    """Resuelve V(t, s) = max_p E[ p·ventas + V(t−1, s − ventas) ].

    Parámetros
    ----------
    medias        : array [día, nivel de stock, precio] con la demanda media
                    de XGBoost (resultado.medias_latentes).
    precios       : precios candidatos (resultado.precios).
    niveles_stock : niveles de inventario de la rejilla (resultado.niveles_stock).
    forma_nb      : r de la binomial negativa (9 en el proyecto).
    componentes   : mezcla de demandas, lista de (multiplicador, peso).
                    El multiplicador puede ser un número (θ) o un array con
                    un valor por precio (para la fase 5, θ·(p/p_base)^−γ).
                      ((1.0, 1.0),)           -> PDE actual (θ = 1)
                      ((0.4, 1.0),)           -> equivalente cierto con θ̂ = 0.4
                      ((0.3, .5), (0.5, .5))  -> predictiva con 2 puntos
    dias          : resolver solo los días 1..dias (por defecto, todos).
    """
    medias = np.asarray(medias, dtype=float)
    precios = np.asarray(precios, dtype=float)
    niveles = np.asarray(niveles_stock, dtype=float)
    dias = medias.shape[0] - 1 if dias is None else int(dias)
    n_niveles, n_precios = len(niveles), len(precios)

    # Los pesos de la mezcla deben sumar 1.
    pesos = np.array([w for _, w in componentes], dtype=float)
    pesos = pesos / pesos.sum()
    multiplicadores = [np.broadcast_to(np.asarray(m, float), (n_precios,))
                       for m, _ in componentes]

    # k = posibles ventas de un día: 0, 1, ..., stock_máximo − 1.
    k = np.arange(int(niveles[-1]))
    s = niveles[1:, None]                  # stocks > 0, como columna
    posible = k[None, :] < s               # solo cuentan k < s (si k ≥ s, se agota)
    # log[ Γ(k + r) / (Γ(r) · k!) ]: la parte de la fórmula (6) que no depende de μ.
    log_comb_k = gammaln(k + forma_nb) - gammaln(forma_nb) - gammaln(k + 1)

    v = np.zeros((dias + 1, n_niveles))                 # V(0, s) = 0: el evento ya ha pasado
    pi = np.zeros((dias + 1, n_niveles), dtype=np.int32)

    for d in range(1, dias + 1):
        # Valor futuro si hoy se venden k entradas: V(d−1, s−k).
        # np.interp es exacto cuando la rejilla tiene todos los enteros.
        futuro_si_vendo_k = np.interp(s - k[None, :], niveles, v[d - 1]) * posible

        # Para cada stock y precio: ventas esperadas y valor futuro esperado,
        # promediando sobre los componentes de la mezcla.
        ventas_esp = np.zeros((n_niveles - 1, n_precios))
        futuro_esp = np.zeros((n_niveles - 1, n_precios))
        for mult, w in zip(multiplicadores, pesos):
            mu = medias[d, 1:, :] * mult[None, :]            # [stock, precio]
            p_nb = forma_nb / (forma_nb + mu)
            # P(D = k) para cada (stock, precio, k); se anulan las k ≥ s.
            # Es la fórmula (6) del documento escrita en logaritmos. Equivale a
            # nbinom.pmf(k, r, p), pero así es mucho más rápido: la parte que
            # solo depende de k (log_comb_k) se calcula una vez fuera del bucle.
            log_q = np.log1p(-p_nb)[:, :, None]                # log(1 − p)
            termino_k = np.where(k == 0, 0.0, k * log_q)       # evita 0·(−∞) cuando μ = 0
            prob_k = np.exp(log_comb_k + forma_nb * np.log(p_nb)[:, :, None] + termino_k)
            prob_k = prob_k * posible[:, None, :]
            # P(D ≥ s): se vende todo y se pasa a inventario 0.
            prob_agotar = nbinom.sf(s - 1, forma_nb, p_nb)   # [stock, precio]
            ventas_esp += w * ((prob_k * k).sum(axis=2) + s * prob_agotar)
            futuro_esp += w * (np.einsum('spk,sk->sp', prob_k, futuro_si_vendo_k)
                               + prob_agotar * v[d - 1, 0])

        alternativas = precios[None, :] * ventas_esp + futuro_esp
        pi[d, 1:] = np.argmax(alternativas, axis=1)          # mejor precio (el primero si empatan)
        v[d, 1:] = alternativas.max(axis=1)

    return ResultadoBellman(pi, v, niveles.astype(int))
