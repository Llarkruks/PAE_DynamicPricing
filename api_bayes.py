"""API de demostración del aprendizaje bayesiano (fase 6, versión independiente).

Es una API APARTE, para no modificar api_multisport.py. Se arranca en otro
puerto (8002), así que puede funcionar a la vez que las otras dos:

    uvicorn api_bayes:app --reload --port 8002

y se prueba en el navegador en http://localhost:8002/docs

Endpoints
---------
GET  /api/bayes/health     comprobar que funciona
POST /api/bayes/posterior  dado un prior y una lista de días de ventas,
                           devuelve el posterior de θ (media, intervalo y la
                           curva completa para dibujarla)
GET  /api/bayes/demo       simula UNA temporada de un evento con la PDE
                           bayesiana y devuelve, día a día, el precio, las
                           ventas y cómo cambia la creencia sobre θ

Si el equipo quiere integrarlo en api_multisport.py, ver README_BAYES.md.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from scipy.stats import nbinom

from bayes_demanda import PosteriorTheta
from integracion_xgboost_pde import DATA, cargar_estado, resolver
from simulacion_bayesiana import PlanificadorBayes, cargar_prior

ROOT = Path(__file__).resolve().parent
DATOS = DATA      # resultados_fase2/dataset_ampliado.csv (el de la PDE del equipo)

# Las rutas van en un "router": así se pueden usar en esta API aparte o, si el
# equipo quiere, añadirse a api_multisport.py con una sola línea:
#     app.include_router(router)      (ver README_BAYES.md)
router = APIRouter(prefix='/api/bayes', tags=['bayes'])


class DiaVentas(BaseModel):
    ventas: int = Field(ge=0, description='Entradas vendidas ese día')
    mu: float = Field(ge=0, description='Demanda media prevista por XGBoost')
    stock: int = Field(ge=0, description='Stock al empezar el día')


class PeticionPosterior(BaseModel):
    alpha0: float = Field(4.0, gt=0)
    beta0: float = Field(4.0, gt=0)
    dias: list[DiaVentas] = []


def curva(post: PosteriorTheta):
    """Densidad del posterior en la rejilla (para el gráfico del frontend)."""
    paso = float(post.rejilla[1] - post.rejilla[0])
    return {'theta': post.rejilla.round(4).tolist(),
            'densidad': (post.pesos / paso).round(5).tolist()}


@router.get('/health')
def health():
    return {'status': 'ok'}


@router.post('/posterior')
def posterior(peticion: PeticionPosterior):
    post = PosteriorTheta(peticion.alpha0, peticion.beta0)
    evolucion = [post.resumen()]
    for dia in peticion.dias:
        if dia.ventas > dia.stock:
            raise HTTPException(422, 'Las ventas no pueden superar el stock')
        post.actualizar(dia.ventas, dia.mu, dia.stock)
        evolucion.append(post.resumen())
    return {'posterior': post.resumen(), 'evolucion': evolucion, 'curva': curva(post)}


@router.get('/demo')
def demo(evento: str = 'EV0186', categoria: str = 'general', dia: int = 10,
         theta_real: float = 0.3, semilla: int = 42):
    """Una temporada simulada con la PDE bayesiana de equivalente cierto."""
    if not 0.05 <= theta_real <= 3:
        raise HTTPException(422, 'theta_real debe estar entre 0.05 y 3')
    try:
        estado = cargar_estado(DATOS, evento, categoria, dia)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(404, str(exc))
    r = resolver(estado)
    plan = PlanificadorBayes(r)
    alpha0, beta0 = cargar_prior(estado.get('sport_type'))
    post = PosteriorTheta(alpha0, beta0, forma_nb=r.forma_nb)
    rng = np.random.default_rng(semilla)

    stock, ingresos, dias_info = r.stock, 0.0, []
    for d in range(r.dias, 0, -1):
        if stock <= 0:
            break
        si = r.indice_stock(stock)
        theta_hat = post.rejilla[post.indice_mas_cercano(post.media())]
        j = int(plan.politica_theta(theta_hat)[d, si])
        mu = float(r.medias_latentes[d, si, j])
        demanda = int(rng.negative_binomial(r.forma_nb, r.forma_nb / (r.forma_nb + theta_real * mu)))
        ventas = min(stock, demanda)
        post.actualizar(ventas, mu, stock)
        ingresos += ventas * float(r.precios[j])
        dias_info.append({'dias_restantes': d, 'stock_inicio': int(stock),
                          'precio_eur': float(r.precios[j]),
                          'precio_pde_sin_aprender_eur': float(r.precios[int(r.politica[d, si])]),
                          'demanda_prevista_xgb': round(mu, 2), 'ventas': ventas,
                          **post.resumen()})
        stock -= ventas
    return {'evento': evento, 'categoria': categoria, 'theta_real': theta_real,
            'prior': {'alpha0': alpha0, 'beta0': beta0},
            'ingresos_eur': round(ingresos, 2), 'stock_final': int(stock),
            'dias': dias_info, 'curva_final': curva(post)}


# API independiente (puerto 8002) con el router anterior.
app = FastAPI(title='STADIUM IQ - Métodos bayesianos', version='0.1')
app.add_middleware(CORSMiddleware, allow_origins=['*'],
                   allow_methods=['*'], allow_headers=['*'])
app.include_router(router)
