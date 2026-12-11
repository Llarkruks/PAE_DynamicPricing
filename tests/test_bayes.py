"""Pruebas de los métodos bayesianos (tabla 1 del documento: tests/test_bayes.py).

Ejecutar desde la raíz del proyecto:
    python -m pytest tests/test_bayes.py -v
"""
import unittest

import numpy as np
from scipy.stats import nbinom

from bayes_demanda import (PosteriorGammaPoisson, PosteriorTheta,
                           PosteriorThetaGamma, prior_por_momentos)
from bellman_bayes import resolver_bellman
from integracion_xgboost_pde import DATA, cargar_estado, resolver
from simulacion_bayesiana import simular_bayes
from simulacion_montecarlo_xgboost import simular


def ventas_simuladas(theta_real, mu, stock, dias, rng, forma_nb=9.0):
    """Genera ventas censuradas de 'dias' días con demanda NB(θ_real·μ)."""
    datos = []
    for _ in range(dias):
        demanda = rng.negative_binomial(forma_nb, forma_nb / (forma_nb + theta_real * mu))
        datos.append(min(demanda, stock))
    return datos


class TestPosterior(unittest.TestCase):
    def test_converge_al_theta_real(self):
        """Con muchos días de datos, la media posterior se acerca al θ real."""
        rng = np.random.default_rng(0)
        for theta_real in (0.3, 1.0, 1.8):
            post = PosteriorTheta(alpha0=4, beta0=4)
            for v in ventas_simuladas(theta_real, mu=20, stock=10_000, dias=200, rng=rng):
                post.actualizar(v, mu=20, stock=10_000)
            self.assertAlmostEqual(post.media(), theta_real, delta=0.08)
            bajo, alto = post.intervalo(0.99)
            self.assertTrue(bajo <= theta_real <= alto)

    def test_rejilla_igual_a_formula_conjugada(self):
        """Poisson sin censura: la rejilla reproduce la fórmula cerrada (4)-(5)."""
        rejilla = np.linspace(0.001, 4, 4000)
        post = PosteriorTheta(3, 2, rejilla=rejilla, forma_nb=None)
        conj = PosteriorGammaPoisson(3, 2)
        for ventas, mu in [(5, 8.0), (2, 6.0), (9, 10.0), (4, 7.5)]:
            post.actualizar(ventas, mu, stock=1000)
            conj.actualizar(ventas, mu)
        self.assertAlmostEqual(post.media(), conj.media(), places=3)
        for a, b in zip(post.intervalo(), conj.intervalo()):
            self.assertAlmostEqual(a, b, delta=0.01)

    def test_censura(self):
        """Si se agota el stock, la demanda pudo ser mayor: θ estimado más alto.

        Tratar 10 ventas con stock 10 como 'demanda = 10' (error típico)
        subestima θ; la verosimilitud censurada (7) lo corrige.
        """
        censurado = PosteriorTheta(4, 4).actualizar(ventas=10, mu=10, stock=10)
        sin_censura = PosteriorTheta(4, 4).actualizar(ventas=10, mu=10, stock=1000)
        self.assertGreater(censurado.media(), sin_censura.media() - 1e-9)
        # Y nunca se equivoca hacia abajo: vender todo no puede bajar θ por debajo del prior.
        self.assertGreater(censurado.media(), 0.99)

    def test_sin_informacion_no_cambia(self):
        post = PosteriorTheta(4, 4)
        antes = post.media()
        post.actualizar(ventas=0, mu=0.0, stock=50)      # μ = 0: no hay información
        self.assertAlmostEqual(post.media(), antes)

    def test_puntos_representativos(self):
        post = PosteriorTheta(4, 4)
        thetas, pesos = post.puntos_representativos(9)
        self.assertEqual(len(thetas), 9)
        self.assertAlmostEqual(pesos.sum(), 1.0)
        self.assertTrue(np.all(np.diff(thetas) >= 0))
        self.assertAlmostEqual(thetas.mean(), post.media(), delta=0.05)

    def test_prior_momentos(self):
        rng = np.random.default_rng(1)
        a, b = prior_por_momentos(rng.gamma(20, 1 / 20, size=20_000))
        self.assertAlmostEqual(a, 20, delta=1.5)
        self.assertAlmostEqual(b, 20, delta=1.5)

    def test_posterior_2d_aprende_elasticidad(self):
        """Fase 5: con precios variados, el posterior 2D recupera θ y γ."""
        rng = np.random.default_rng(2)
        post = PosteriorThetaGamma(4, 4)
        theta_real, gamma_real, base = 0.8, 1.0, 50.0
        for _ in range(300):
            precio = rng.choice([40.0, 45.0, 50.0, 55.0, 60.0])
            media = theta_real * 20 * (precio / base) ** (-gamma_real)
            v = rng.negative_binomial(9, 9 / (9 + media))
            post.actualizar(v, 20, 10_000, precio, base)
        th, ga = post.media()
        self.assertAlmostEqual(th, theta_real, delta=0.1)
        self.assertAlmostEqual(ga, gamma_real, delta=0.5)


class TestBellmanYSimulacion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        estado = cargar_estado(DATA, 'EV0253', 'general', 10)
        cls.r = resolver(estado, dias=4, stock=40)

    def test_bellman_theta_1_igual_a_pde_original(self):
        """Con θ = 1, la PDE nueva da exactamente lo mismo que resolver()."""
        b = resolver_bellman(self.r.medias_latentes, self.r.precios, self.r.niveles_stock,
                             self.r.forma_nb)
        np.testing.assert_allclose(b.valores, self.r.valores, rtol=1e-9, atol=1e-6)
        np.testing.assert_array_equal(b.politica, self.r.politica)

    def test_mezcla_de_un_punto_igual_a_theta(self):
        r = self.r
        a = resolver_bellman(r.medias_latentes, r.precios, r.niveles_stock, componentes=((0.5, 1),))
        b = resolver_bellman(r.medias_latentes, r.precios, r.niveles_stock,
                             componentes=((0.5, 0.3), (0.5, 0.7)))
        np.testing.assert_allclose(a.valores, b.valores)

    def test_bellman_un_dia_a_mano(self):
        """Un día con θ = 0.5: el valor es el máximo de precio × E[min(D, s)]."""
        r = self.r
        b = resolver_bellman(r.medias_latentes, r.precios, r.niveles_stock, componentes=((0.5, 1),))
        si, s = len(r.niveles_stock) - 1, int(r.niveles_stock[-1])
        valores = []
        for j, precio in enumerate(r.precios):
            mu = 0.5 * r.medias_latentes[1, si, j]
            p = 9 / (9 + mu)
            k = np.arange(s)
            valores.append(precio * (np.dot(k, nbinom.pmf(k, 9, p)) + s * nbinom.sf(s - 1, 9, p)))
        self.assertAlmostEqual(b.valores[1, si], max(valores), places=6)

    def test_politicas_clasicas_igual_que_simulacion_original(self):
        """Mismos números aleatorios -> mismos resultados que simular()."""
        for theta in (0.3, 1.0):
            original, _ = simular(self.r, replicas=20, semilla=5, factor_demanda=theta)
            nuevo, _ = simular_bayes(self.r, theta_real=theta, replicas=20, semilla=5,
                                     alpha0=4, beta0=4,
                                     politicas=('precio_fijo', 'XGBoost_inmediato', 'XGBoost_PDE'))
            np.testing.assert_allclose(original.ingresos_medios_eur, nuevo.ingresos_medios_eur)

    def test_oraculo_con_theta_1_es_la_pde_actual(self):
        res, tray = simular_bayes(self.r, theta_real=1.0, replicas=10, alpha0=4, beta0=4,
                                  politicas=('XGBoost_PDE', 'oraculo'))
        t = tray.pivot(index='replica', columns='politica', values='ingresos_eur')
        np.testing.assert_allclose(t['XGBoost_PDE'], t['oraculo'])

    def test_bayes_mejora_pde_con_demanda_baja(self):
        """Con θ real = 0,3 la PDE bayesiana gana a la PDE que no aprende.

        Se usa el caso completo (10 días) y 100 réplicas: con casos muy
        pequeños la diferencia es tan pequeña que se confunde con el azar.
        """
        estado = cargar_estado(DATA, 'EV0253', 'general', 10)
        r = resolver(estado)
        res, _ = simular_bayes(r, theta_real=0.3, replicas=100, alpha0=4, beta0=4,
                               politicas=('XGBoost_PDE', 'PDE_bayes_EC'))
        m = res.set_index('politica').ingresos_medios_eur
        self.assertGreater(m['PDE_bayes_EC'], m['XGBoost_PDE'])

class TestMontecarloAmpliado(unittest.TestCase):
    def test_estrategias_del_equipo_no_cambian(self):
        """Las 3 estrategias dan lo mismo que evaluar_montecarlo() del equipo."""
        from montecarlo_ampliado import evaluar_montecarlo
        from montecarlo_ampliado_bayes import evaluar_montecarlo_bayes
        estado = cargar_estado(DATA, 'EV0253', 'general', 10)
        r = resolver(estado, dias=4, stock=40)
        _, original = evaluar_montecarlo(r, simulaciones=15, semilla=3)
        _, nuevo = evaluar_montecarlo_bayes(r, simulaciones=15, semilla=3)
        comun = nuevo[nuevo.estrategia != 'pde_bayesiana'].reset_index(drop=True)
        np.testing.assert_allclose(original.ingresos_medios, comun.ingresos_medios)
        self.assertEqual(len(nuevo), len(original) + 4)    # una fila más por escenario


if __name__ == '__main__':
    unittest.main()
