"""Experimento de validación de las políticas bayesianas (apartado 4.4).

8 casos (los mismos que validar_multideporte_stadium.py: 2 por deporte,
día 10, stock entre 50 y 150) × θ real ∈ {0,3; 0,6; 1,0; 1,3} y además
el escenario de θ real aleatorio sacado del prior. 300 réplicas por defecto.

Resultados en resultados/validacion_bayes/<prior>/:
    resumen_casos.csv   una fila por caso, escenario y política
    resumen_global.csv  media de los 8 casos por escenario y política

USO
---
    python validar_bayes.py                       # prior empírico (si existe)
    python validar_bayes.py --prior debil         # prior Gamma(4, 4)
    python validar_bayes.py --replicas 50         # prueba rápida

Tarda bastante con 300 réplicas (unos 15-25 min en un portátil):
la PDE predictiva es la política más lenta.
"""
from __future__ import annotations

import argparse
import time
from pathlib import Path

import numpy as np
import pandas as pd

from integracion_xgboost_pde import DATA, cargar_estado, resolver
from simulacion_bayesiana import (PRIOR_POR_DEFECTO, PlanificadorBayes,
                                  cargar_prior, simular_bayes)
from validar_multideporte_stadium import seleccionar_eventos   # solo se importa

ROOT = Path(__file__).resolve().parent
DATOS = DATA      # resultados_fase2/dataset_ampliado.csv (el de la PDE del equipo)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--replicas', type=int, default=300)
    ap.add_argument('--dia', type=int, default=10)
    ap.add_argument('--thetas', type=float, nargs='+', default=[0.3, 0.6, 1.0, 1.3])
    ap.add_argument('--sin-aleatorio', action='store_true',
                    help='No ejecutar el escenario de θ real aleatorio')
    ap.add_argument('--prior', choices=['empirico', 'debil'], default='empirico')
    ap.add_argument('--semilla', type=int, default=42)
    args = ap.parse_args()

    casos = seleccionar_eventos(DATOS, args.dia, 2, 50, 150)
    escenarios = [('fijo', t) for t in args.thetas]
    if not args.sin_aleatorio:
        escenarios.append(('aleatorio', None))
    salida = ROOT / 'resultados' / 'validacion_bayes' / args.prior
    salida.mkdir(parents=True, exist_ok=True)

    filas = []
    inicio = time.time()
    for n, caso in enumerate(casos, 1):
        ev, cat, dep = caso['event_id'], caso['ticket_category'], caso['sport_type']
        estado = cargar_estado(DATOS, ev, cat, args.dia)
        resultado = resolver(estado)                 # XGBoost + PDE: una vez por caso
        plan = PlanificadorBayes(resultado)          # caché compartida entre escenarios
        alpha0, beta0 = (cargar_prior(dep) if args.prior == 'empirico'
                         else PRIOR_POR_DEFECTO)
        for tipo, theta in escenarios:
            resumen, _ = simular_bayes(
                resultado, theta_real=theta or 1.0, replicas=args.replicas,
                semilla=args.semilla, alpha0=alpha0, beta0=beta0,
                theta_aleatorio=(tipo == 'aleatorio'), planificador=plan)
            ref = resumen.set_index('politica').ingresos_medios_eur
            for _, fila in resumen.iterrows():
                filas.append({
                    'deporte': dep, 'evento': ev, 'categoria': cat,
                    'escenario': 'aleatorio' if tipo == 'aleatorio' else f'theta={theta:g}',
                    'alpha0': alpha0, 'beta0': beta0, **fila.to_dict(),
                    'vs_inmediato_pct': round(100 * (fila.ingresos_medios_eur /
                                                     ref['XGBoost_inmediato'] - 1), 2),
                    'vs_PDE_actual_pct': round(100 * (fila.ingresos_medios_eur /
                                                      ref['XGBoost_PDE'] - 1), 2),
                })
            print(f'[{n}/{len(casos)}] {dep:10s} {ev}/{cat:12s} '
                  f'{filas[-1]["escenario"]:10s} hecho ({time.time() - inicio:.0f} s)', flush=True)
        # Guardar tras cada caso para no perder nada si se interrumpe.
        pd.DataFrame(filas).to_csv(salida / 'resumen_casos.csv', index=False)

    df = pd.DataFrame(filas)
    globales = df.groupby(['escenario', 'politica'], sort=False, as_index=False).agg(
        ingresos_medios_eur=('ingresos_medios_eur', 'mean'),
        vs_inmediato_pct=('vs_inmediato_pct', 'mean'),
        vs_PDE_actual_pct=('vs_PDE_actual_pct', 'mean'),
        regret_medio_eur=('regret_medio_eur', 'mean'),
        ocupacion_media_pct=('ocupacion_media_pct', 'mean')).round(2)
    globales.to_csv(salida / 'resumen_global.csv', index=False)
    print('\nMEDIA DE LOS 8 CASOS (mejoras en % sobre los ingresos medios):')
    with pd.option_context('display.width', 200):
        print(globales.to_string(index=False))
    print(f'\nArchivos en {salida}')
    print('IMPORTANTE: simulación condicionada a XGBoost; no es validación externa.')


if __name__ == '__main__':
    main()
