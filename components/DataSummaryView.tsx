import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { DetailedMetricSummary, EggData, MetricConfig, QualityStandardsConfig } from '../types';
import { calculateDetailedMetricSummary } from '../utils/dataUtils';

interface DataSummaryViewProps {
  data: EggData[];
  metricConfig: MetricConfig;
  qualityStandards: QualityStandardsConfig;
}

function getStatusMeta(status: DetailedMetricSummary['status']) {
  switch (status) {
    case 'optimal':
      return {
        label: 'Óptimo',
        textClass: 'text-emerald-700',
        Icon: CheckCircle2,
      };
    case 'acceptable':
      return {
        label: 'Aceptable',
        textClass: 'text-amber-700',
        Icon: AlertTriangle,
      };
    case 'poor':
      return {
        label: 'Requiere atención',
        textClass: 'text-rose-700',
        Icon: AlertCircle,
      };
    default:
      return {
        label: 'Sin referencia',
        textClass: 'text-slate-500',
        Icon: Minus,
      };
  }
}

function getUniformityLabel(cv: number | null): { label: string; detail: string } {
  if (cv === null) {
    return { label: 'Sin datos', detail: 'No hay suficientes registros válidos para evaluar uniformidad.' };
  }
  if (cv < 7) {
    return { label: 'Uniformidad alta', detail: 'Los huevos muestran comportamiento muy parejo en esta muestra.' };
  }
  if (cv < 12) {
    return { label: 'Variación moderada', detail: 'Existe dispersión normal dentro del lote evaluado.' };
  }
  return {
    label: 'Dispersión alta',
    detail: 'Hay mezcla marcada de valores bajos y altos; conviene revisar lotes o casetas por separado.',
  };
}

function getTechnicalNote(key: string, summary: DetailedMetricSummary): string {
  const isAlert = summary.status === 'poor' || summary.status === 'acceptable';
  const hasDrop = summary.periodComparison.deltaPct !== null && summary.periodComparison.deltaPct <= -4;
  const isHighDispersion = summary.cv !== null && summary.cv >= 12;

  if (!isAlert && !hasDrop && !isHighDispersion) {
    return 'Parámetro estable, uniforme y dentro del rango óptimo esperado; mantener el manejo y formulación actuales.';
  }

  switch (key) {
    case 'weight':
      if (isHighDispersion) {
        return 'Alta variación de tamaño: revisar uniformidad corporal de la parvada, competencia en comedero o mezcla de edades.';
      }
      return summary.status === 'poor'
        ? 'Peso por debajo del objetivo: verificar edad de la ave, consumo diario de alimento, aminoácidos (metionina/lisina) y nivel de energía.'
        : 'Vigilar evolución del peso según la semana de postura; ajustar densidad nutricional o consumo si se estanca.';
    case 'breakingStrength':
      return 'Caída o nivel bajo de resistencia: revisar aporte y granulometría de calcio, relación calcio/fósforo, vitamina D3, edad de la parvada o estrés calórico.';
    case 'shellThickness':
      return 'Espesor reducido o variable: evaluar calidad y solubilidad del carbonato de calcio en dieta, hidratación y temperatura en caseta.';
    case 'yolkColor':
      return 'Variación o tono bajo en yema: revisar dosificación y mezclado de pigmentos carotenoides en el alimento o cambios de consumo por calor.';
    case 'haughUnits':
      return 'Descenso en Unidades Haugh: verificar tiempo y temperatura de almacenamiento del huevo, edad avanzada del lote o posible estrés sanitario.';
    default:
      return 'Revisar manejo por caseta y evolución temporal para identificar el origen de la variación.';
  }
}

export const DataSummaryView: React.FC<DataSummaryViewProps> = ({
  data,
  metricConfig,
  qualityStandards,
}) => {
  const metricKeys = Object.keys(metricConfig);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Resumen Estadístico</h2>
          <p className="text-sm text-slate-500 mt-1">
            Comportamiento, variación y lectura técnica de cada parámetro en la selección actual
          </p>
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          {data.length.toLocaleString('es-MX')} registros en contexto
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {metricKeys.map((key) => {
          const config = metricConfig[key];
          const standard = qualityStandards[key];
          const summary = calculateDetailedMetricSummary(data, key, standard);
          const statusMeta = getStatusMeta(summary.status);
          const StatusIcon = statusMeta.Icon;
          const uniformity = getUniformityLabel(summary.cv);
          const technicalNote = getTechnicalNote(key, summary);

          const { hasComparison, comparisonMode, firstMean, secondMean, delta, deltaPct } = summary.periodComparison;
          const isStable = deltaPct !== null && Math.abs(deltaPct) < 1.5;
          const isUp = delta !== null && delta > 0;
          const scopeLabel = comparisonMode === 'sample_group' ? 'del grupo de datos de la prueba' : 'del período';

          return (
            <section
              key={`summary-table-${key}`}
              className="bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-5"
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className="p-2.5 rounded-xl shrink-0"
                    style={{ backgroundColor: `${config.color}18` }}
                  >
                    {React.createElement(config.icon, { size: 22, style: { color: config.color } })}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">{config.name}</h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {summary.count.toLocaleString('es-MX')} muestras válidas · Unidad: {config.unit}
                    </p>
                  </div>
                </div>

                {summary.count > 0 && (
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${statusMeta.textClass}`}>
                    <StatusIcon size={15} />
                    <span>{statusMeta.label}</span>
                  </div>
                )}
              </div>

              {/* Core Statistics Table */}
              <table className="w-full text-sm text-left border border-slate-200 rounded-xl overflow-hidden">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-4 py-2.5 text-xs font-semibold text-slate-500">Estadístico</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 text-right">
                      Valor ({config.unit})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums font-mono">
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-700">Promedio (Media)</td>
                    <td className="px-4 py-2.5 font-bold text-blue-700 text-right">{summary.mean.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-700">Máximo / Mínimo</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 text-right">
                      {summary.max.toFixed(2)} / {summary.min.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-sans text-slate-700">Desv. Estándar / CV%</td>
                    <td className="px-4 py-2.5 text-slate-600 text-right">
                      {summary.std.toFixed(2)}{' '}
                      <span className="text-slate-400">
                        ({summary.cv !== null ? `${summary.cv.toFixed(1)}%` : '—'})
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>

              {summary.count === 0 ? (
                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                  No hay registros válidos para {config.name} con los filtros actuales.
                </p>
              ) : (
                <div className="space-y-4 pt-3 border-t border-slate-100 text-xs">
                  {/* Standard Compliance Distribution */}
                  {standard && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-slate-600 tabular-nums">
                        <span className="font-semibold text-slate-700">Cumplimiento del estándar</span>
                        <span>
                          <span className="font-semibold text-emerald-700">
                            {summary.distribution.optimalPct.toFixed(0)}% Óptimo
                          </span>
                          {' · '}
                          <span className="font-semibold text-amber-700">
                            {summary.distribution.acceptablePct.toFixed(0)}% Aceptable
                          </span>
                          {' · '}
                          <span className="font-semibold text-rose-700">
                            {summary.distribution.poorPct.toFixed(0)}% Pobre
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden flex">
                        {summary.distribution.optimalPct > 0 && (
                          <div
                            className="bg-emerald-500 h-full"
                            style={{ width: `${summary.distribution.optimalPct}%` }}
                          />
                        )}
                        {summary.distribution.acceptablePct > 0 && (
                          <div
                            className="bg-amber-400 h-full"
                            style={{ width: `${summary.distribution.acceptablePct}%` }}
                          />
                        )}
                        {summary.distribution.poorPct > 0 && (
                          <div
                            className="bg-rose-500 h-full"
                            style={{ width: `${summary.distribution.poorPct}%` }}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Option 2: Concrete Behavior Explanation */}
                  <div className="space-y-2 text-slate-600 leading-relaxed">
                    {/* Period Change */}
                    <div className="flex items-start gap-2">
                      {!hasComparison || isStable ? (
                        <Minus size={14} className="text-slate-400 mt-0.5 shrink-0" />
                      ) : isUp ? (
                        <TrendingUp size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                      ) : (
                        <TrendingDown size={14} className="text-rose-600 mt-0.5 shrink-0" />
                      )}
                      <p className="tabular-nums">
                        <span className="font-semibold text-slate-800">Qué cambió: </span>
                        {!hasComparison || delta === null || deltaPct === null || firstMean === null || secondMean === null
                          ? 'Se requieren al menos 4 muestras en el rango para comparar inicio vs. final del período.'
                          : isStable
                          ? `Comportamiento estable (${delta >= 0 ? '+' : ''}${delta.toFixed(2)} ${config.unit}, ${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%) entre la primera y segunda mitad ${scopeLabel}.`
                          : `${delta > 0 ? 'Subió' : 'Bajó'} ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} ${config.unit} (${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%) de ${firstMean.toFixed(2)} a ${secondMean.toFixed(2)} ${config.unit} en la segunda mitad ${scopeLabel}.`}
                      </p>
                    </div>

                    {/* Uniformity / Variation */}
                    <p className="tabular-nums pl-5">
                      <span className="font-semibold text-slate-800">Variación ({uniformity.label}): </span>
                      {uniformity.detail} (amplitud de {(summary.max - summary.min).toFixed(2)} {config.unit}).
                    </p>

                    {/* Shed Differences */}
                    {summary.shedExtremes.hasMultipleSheds &&
                      summary.shedExtremes.highest &&
                      summary.shedExtremes.lowest && (
                        <p className="tabular-nums pl-5">
                          <span className="font-semibold text-slate-800">Diferencia por caseta: </span>
                          Mayor promedio en <span className="font-semibold text-slate-800">{summary.shedExtremes.highest.shed}</span>{' '}
                          ({summary.shedExtremes.highest.mean.toFixed(2)} {config.unit}) · Menor en{' '}
                          <span className="font-semibold text-slate-800">{summary.shedExtremes.lowest.shed}</span>{' '}
                          ({summary.shedExtremes.lowest.mean.toFixed(2)} {config.unit}).
                        </p>
                      )}
                  </div>

                  {/* Option 3: Brief Technical Note */}
                  <div className="pt-3 border-t border-slate-100 text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">Nota técnica: </span>
                    {technicalNote}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
