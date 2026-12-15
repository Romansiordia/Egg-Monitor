import React from 'react';
import { DetailedMetricSummary, EggData, MetricConfig, QualityStandardsConfig } from '../types';
import { calculateDetailedMetricSummary } from '../utils/dataUtils';

interface ReportShedInterpretationProps {
  shedName: string;
  shedData: EggData[];
  metricConfig: MetricConfig;
  qualityStandards: QualityStandardsConfig;
}

function formatShortDate(iso: string): string {
  if (!iso) return '';
  const datePart = iso.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return datePart;
}

function formatThreshold(val: number): string {
  if (Number.isInteger(val)) return val.toString();
  return Number(val.toFixed(2)).toString();
}

export const ReportShedInterpretation: React.FC<ReportShedInterpretationProps> = ({
  shedName,
  shedData,
  metricConfig,
  qualityStandards,
}) => {
  const metricKeys = Object.keys(metricConfig);
  const summaries = metricKeys
    .map((key) => ({
      key,
      name: metricConfig[key].name,
      unit: metricConfig[key].unit,
      standard: qualityStandards[key],
      summary: calculateDetailedMetricSummary(shedData, key, qualityStandards[key]),
    }))
    .filter((item) => item.summary.count > 0);

  if (summaries.length === 0) return null;

  const optimalList = summaries.filter((s) => s.summary.status === 'optimal');
  const attentionList = summaries.filter((s) => s.summary.status === 'poor' || s.summary.status === 'acceptable');

  const sortedDates = shedData
    .map((d) => d.date)
    .filter(Boolean)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  const firstDateLabel = sortedDates.length > 0 ? formatShortDate(sortedDates[0]) : '';
  const lastDateLabel = sortedDates.length > 0 ? formatShortDate(sortedDates[sortedDates.length - 1]) : '';
  const hasDateSpan = Boolean(firstDateLabel && lastDateLabel && firstDateLabel !== lastDateLabel);

  const dateComparableMetrics = summaries.filter(
    (s) => s.summary.periodComparison.hasComparison && s.summary.periodComparison.comparisonMode === 'date_range'
  );
  const notableDateChanges = dateComparableMetrics.filter(
    (s) => s.summary.periodComparison.deltaPct !== null && Math.abs(s.summary.periodComparison.deltaPct) >= 3
  );

  const withCv = summaries.filter((s) => s.summary.cv !== null) as Array<{
    key: string;
    name: string;
    unit: string;
    standard: QualityStandardsConfig[string];
    summary: DetailedMetricSummary & { cv: number };
  }>;
  const highDispersion = withCv.filter((s) => s.summary.cv >= 12);
  const uniformMetrics = withCv.filter((s) => s.summary.cv < 12);

  const belowOptimalDetails = attentionList
    .filter((s) => s.standard)
    .map((s) => {
      const mean = s.summary.mean;
      const optMin = s.standard.ranges.optimal[0];
      const accMin = s.standard.ranges.acceptable[0];
      const diffToOpt = mean - optMin;
      const levelNote =
        s.summary.status === 'poor'
          ? `por debajo del mínimo aceptable (${formatThreshold(accMin)})`
          : 'en nivel aceptable';
      return `${s.name}: ${mean.toFixed(2)} ${s.unit} (óptimo ≥${formatThreshold(optMin)} ${s.unit}, diferencia ${diffToOpt.toFixed(2)} · ${levelNote})`;
    });

  const optimalDetails = optimalList.map((s) => {
    const mean = s.summary.mean;
    const optMin = s.standard?.ranges.optimal[0];
    const isScaleMismatch = s.key === 'breakingStrength' && mean > 100 && optMin !== undefined && optMin < 10;
    if (!optMin || isScaleMismatch) {
      return `${s.name}: ${mean.toFixed(2)} ${s.unit}`;
    }
    return `${s.name}: ${mean.toFixed(2)} ${s.unit} (≥${formatThreshold(optMin)})`;
  });

  return (
    <div className="mt-5 p-5 rounded-2xl border border-slate-200 bg-slate-50/60 text-xs text-slate-700 space-y-2.5 leading-relaxed">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <span className="font-bold text-slate-900 text-sm">Lectura rápida · Caseta {shedName}</span>
        <span className="text-slate-500 tabular-nums">
          {shedData.length.toLocaleString('es-MX')} muestras evaluadas
          {!hasDateSpan && firstDateLabel ? ` · Fecha: ${firstDateLabel}` : ''}
        </span>
      </div>

      {/* Estado general */}
      <p>
        <strong className="text-slate-900">Estado general: </strong>
        {optimalList.length > 0 && (
          <span>
            En rango óptimo:{' '}
            <span className="font-semibold text-emerald-700">
              {optimalList.map((s) => `${s.name} (${s.summary.distribution.optimalPct.toFixed(0)}% óp.)`).join(', ')}
            </span>
            {attentionList.length > 0 ? '. ' : '.'}
          </span>
        )}
        {attentionList.length > 0 && (
          <span>
            Fuera de óptimo:{' '}
            <span className="font-semibold text-amber-800">
              {attentionList
                .map((s) => `${s.name} (${s.summary.status === 'poor' ? 'Bajo estándar' : 'Aceptable'})`)
                .join(', ')}
            </span>
            .
          </span>
        )}
      </p>

      {/* Promedios vs. valores teóricos */}
      <p className="tabular-nums">
        <strong className="text-slate-900">Promedios frente a valores teóricos: </strong>
        {optimalDetails.length > 0 && (
          <span>
            Dentro del óptimo:{' '}
            <span className="font-semibold text-emerald-700">{optimalDetails.join(' · ')}</span>
            {belowOptimalDetails.length > 0 ? '. ' : '.'}
          </span>
        )}
        {belowOptimalDetails.length > 0 && (
          <span>
            Por debajo del óptimo:{' '}
            <span className="text-slate-800">{belowOptimalDetails.join(' · ')}</span>.
          </span>
        )}
      </p>

      {/* Variación en el período (solo cuando hay múltiples fechas reales) */}
      {hasDateSpan && dateComparableMetrics.length > 0 && (
        <p className="tabular-nums">
          <strong className="text-slate-900">
            Variación en el período (2.ª mitad vs. 1.ª mitad del {firstDateLabel} al {lastDateLabel}):{' '}
          </strong>
          {notableDateChanges.length > 0 ? (
            notableDateChanges
              .map((s) => {
                const { deltaPct, firstMean, secondMean } = s.summary.periodComparison;
                const pct = deltaPct!;
                return `${s.name} ${pct > 0 ? 'subió' : 'bajó'} ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% (de ${firstMean!.toFixed(2)} a ${secondMean!.toFixed(2)} ${s.unit})`;
              })
              .join(' · ') + '.'
          ) : (
            <span>Sin variaciones mayores a ±3% entre la primera y segunda mitad del período.</span>
          )}
        </p>
      )}

      {/* Uniformidad */}
      {withCv.length > 0 && (
        <p className="tabular-nums">
          <strong className="text-slate-900">Uniformidad (CV%): </strong>
          {highDispersion.length > 0 && (
            <span>
              Dispersión alta en{' '}
              <span className="font-semibold text-rose-700">
                {highDispersion.map((s) => `${s.name} (${s.summary.cv.toFixed(1)}%)`).join(', ')}
              </span>
              {uniformMetrics.length > 0 ? '. ' : '.'}
            </span>
          )}
          {uniformMetrics.length > 0 && (
            <span>
              Variación controlada (&lt;12%) en{' '}
              {uniformMetrics.map((s) => `${s.name} (${s.summary.cv.toFixed(1)}%)`).join(', ')}.
            </span>
          )}
        </p>
      )}

      <p className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-500">
        <strong className="text-slate-600">Nota:</strong> Los rangos teóricos son referencias generales de laboratorio; los valores esperados varían según la edad, estirpe y estándar comercial de cada lote (ver detalle al pie del reporte).
      </p>
    </div>
  );
};
