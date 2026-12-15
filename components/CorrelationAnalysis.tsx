import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ScatterChart as RechartsScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { ArrowLeftRight, RotateCcw, ScatterChart as ScatterChartIcon } from 'lucide-react';
import { EggData, MetricConfig } from '../types';
import { calculateCorrelation } from '../utils/dataUtils';

interface CorrelationAnalysisProps {
  data: EggData[];
  metricConfig: MetricConfig;
  filterBar: React.ReactNode;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

type GroupByOption = 'shed' | 'breed' | 'farm' | 'none';

interface AxisOption {
  key: string;
  label: string;
  unit: string;
}

const GROUP_COLORS = [
  '#2563eb', // blue
  '#ea580c', // orange
  '#059669', // emerald
  '#7c3aed', // violet
  '#d97706', // amber
  '#0891b2', // cyan
  '#db2777', // pink
  '#475569', // slate
];

const PRESET_PAIRS: { label: string; x: string; y: string }[] = [
  { label: 'Peso vs. Resistencia', x: 'weight', y: 'breakingStrength' },
  { label: 'Espesor vs. Resistencia', x: 'shellThickness', y: 'breakingStrength' },
  { label: 'Edad vs. Unid. Haugh', x: 'age', y: 'haughUnits' },
  { label: 'Edad vs. Resistencia', x: 'age', y: 'breakingStrength' },
  { label: 'Peso vs. Espesor', x: 'weight', y: 'shellThickness' },
];

const MAX_RENDER_POINTS = 1500;

function describeCorrelation(r: number | null): {
  strengthLabel: string;
  directionLabel: string;
  toneClass: string;
  summary: string;
} {
  if (r === null || isNaN(r)) {
    return {
      strengthLabel: 'Sin datos suficientes',
      directionLabel: 'Indeterminada',
      toneClass: 'text-slate-600',
      summary: 'Se necesitan al menos 2 registros válidos con variación en ambos ejes para calcular la correlación.',
    };
  }

  const absR = Math.abs(r);
  const direction = r >= 0 ? 'positiva' : 'negativa';

  if (absR >= 0.7) {
    return {
      strengthLabel: `Correlación ${direction} fuerte`,
      directionLabel: r >= 0 ? 'Directa' : 'Inversa',
      toneClass: r >= 0 ? 'text-emerald-700' : 'text-amber-700',
      summary:
        r >= 0
          ? 'Cuando aumenta el eje X, el eje Y tiende a subir de forma consistente.'
          : 'Cuando aumenta el eje X, el eje Y tiende a disminuir de forma clara.',
    };
  }

  if (absR >= 0.4) {
    return {
      strengthLabel: `Correlación ${direction} moderada`,
      directionLabel: r >= 0 ? 'Directa' : 'Inversa',
      toneClass: 'text-blue-700',
      summary:
        r >= 0
          ? 'Existe una tendencia apreciable: valores más altos en X suelen acompañar valores más altos en Y.'
          : 'Existe una tendencia inversa moderada: al subir X, suele bajar Y.',
    };
  }

  if (absR >= 0.2) {
    return {
      strengthLabel: `Correlación ${direction} débil`,
      directionLabel: r >= 0 ? 'Directa ligera' : 'Inversa ligera',
      toneClass: 'text-slate-700',
      summary: 'La relación lineal es ligera; otros factores (edad, caseta o estirpe) influyen en la dispersión.',
    };
  }

  return {
    strengthLabel: 'Sin relación lineal',
    directionLabel: 'Independiente',
    toneClass: 'text-slate-600',
    summary: 'No se observa una tendencia lineal clara entre ambas variables en la selección actual.',
  };
}

function getMatrixCellClass(r: number | null, isDiagonal: boolean): string {
  if (isDiagonal) return 'bg-slate-100 text-slate-500 font-semibold';
  if (r === null) return 'bg-white text-slate-300';
  const absR = Math.abs(r);
  if (absR >= 0.65) {
    return r > 0 ? 'bg-emerald-50 text-emerald-800 font-semibold' : 'bg-rose-50 text-rose-800 font-semibold';
  }
  if (absR >= 0.35) {
    return r > 0 ? 'bg-blue-50 text-blue-800 font-medium' : 'bg-amber-50 text-amber-800 font-medium';
  }
  return 'bg-white text-slate-600';
}

export const CorrelationAnalysis: React.FC<CorrelationAnalysisProps> = ({
  data,
  metricConfig,
  filterBar,
  hasActiveFilters,
  onResetFilters,
}) => {
  const [xKey, setXKey] = useState<string>('weight');
  const [yKey, setYKey] = useState<string>('breakingStrength');
  const [groupBy, setGroupBy] = useState<GroupByOption>('shed');
  const [showTrendline, setShowTrendline] = useState<boolean>(true);

  const axisOptions: AxisOption[] = useMemo(() => {
    const metricOpts = Object.keys(metricConfig).map((key) => ({
      key,
      label: metricConfig[key].name,
      unit: metricConfig[key].unit,
    }));
    return [{ key: 'age', label: 'Edad de la parvada', unit: 'sem' }, ...metricOpts];
  }, [metricConfig]);

  const xOption = axisOptions.find((o) => o.key === xKey) || axisOptions[1];
  const yOption = axisOptions.find((o) => o.key === yKey) || axisOptions[2];

  const correlation = useMemo(
    () => calculateCorrelation(data, xKey, yKey, groupBy),
    [data, xKey, yKey, groupBy]
  );

  // Sample points evenly only for SVG rendering if dataset is very large; stats remain 100% exact
  const { groupedSeries, isSampled, renderedCount } = useMemo(() => {
    const pts = correlation.points;
    let displayPoints = pts;
    let sampled = false;

    if (pts.length > MAX_RENDER_POINTS) {
      sampled = true;
      const step = pts.length / MAX_RENDER_POINTS;
      displayPoints = Array.from({ length: MAX_RENDER_POINTS }, (_, idx) => pts[Math.floor(idx * step)]);
    }

    if (groupBy === 'none') {
      return {
        groupedSeries: [{ name: 'Todas las muestras', color: GROUP_COLORS[0], points: displayPoints }],
        isSampled: sampled,
        renderedCount: displayPoints.length,
      };
    }

    const counts = new Map<string, number>();
    for (const p of displayPoints) {
      counts.set(p.group, (counts.get(p.group) || 0) + 1);
    }

    const sortedGroups = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    const primaryGroups = sortedGroups.slice(0, 7);
    const primarySet = new Set(primaryGroups);

    const buckets = new Map<string, typeof displayPoints>();
    for (const g of primaryGroups) buckets.set(g, []);

    const otherPoints: typeof displayPoints = [];
    for (const p of displayPoints) {
      if (primarySet.has(p.group)) {
        buckets.get(p.group)!.push(p);
      } else {
        otherPoints.push(p);
      }
    }

    const series = primaryGroups.map((name, idx) => ({
      name,
      color: GROUP_COLORS[idx % GROUP_COLORS.length],
      points: buckets.get(name) || [],
    }));

    if (otherPoints.length > 0) {
      series.push({
        name: 'Otras',
        color: GROUP_COLORS[7],
        points: otherPoints,
      });
    }

    return {
      groupedSeries: series,
      isSampled: sampled,
      renderedCount: displayPoints.length,
    };
  }, [correlation.points, groupBy]);

  // Pairwise correlation matrix across all numeric variables
  const matrixData = useMemo(() => {
    const keys = axisOptions.map((o) => o.key);
    const rows: { rowKey: string; values: Record<string, { r: number | null; n: number }> }[] = [];

    for (const rKey of keys) {
      const rowValues: Record<string, { r: number | null; n: number }> = {};
      for (const cKey of keys) {
        if (rKey === cKey) {
          rowValues[cKey] = { r: 1, n: data.length };
        } else {
          const res = calculateCorrelation(data, rKey, cKey, 'none');
          rowValues[cKey] = { r: res.r, n: res.n };
        }
      }
      rows.push({ rowKey: rKey, values: rowValues });
    }
    return rows;
  }, [data, axisOptions]);

  const interpretation = useMemo(() => describeCorrelation(correlation.r), [correlation.r]);

  const handleSwapAxes = () => {
    setXKey(yKey);
    setYKey(xKey);
  };

  const trendSegment =
    showTrendline &&
    correlation.slope !== null &&
    correlation.intercept !== null &&
    correlation.maxX > correlation.minX
      ? [
          {
            x: correlation.minX,
            y: correlation.slope * correlation.minX + correlation.intercept,
          },
          {
            x: correlation.maxX,
            y: correlation.slope * correlation.maxX + correlation.intercept,
          },
        ]
      : undefined;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Correlaciones entre Parámetros</h2>
          <p className="text-sm text-slate-500 mt-1">
            Analiza relaciones cruzadas, detecta valores atípicos y compara el comportamiento por lote
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
          <span>{correlation.n.toLocaleString('es-MX')} muestras emparejadas</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw size={13} />
              Restablecer filtros
            </button>
          )}
        </div>
      </header>

      {filterBar}

      {/* Axis & Preset Controls */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Cruces frecuentes:</span>
          {PRESET_PAIRS.map((preset) => {
            const isActive = xKey === preset.x && yKey === preset.y;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setXKey(preset.x);
                  setYKey(preset.y);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-3 border-t border-slate-100">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Eje Horizontal (X)</label>
            <select
              value={xKey}
              onChange={(e) => setXKey(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {axisOptions.map((opt) => (
                <option key={`x-${opt.key}`} value={opt.key}>
                  {opt.label} ({opt.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwapAxes}
              title="Intercambiar ejes X e Y"
              className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <ArrowLeftRight size={16} />
            </button>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Eje Vertical (Y)</label>
            <select
              value={yKey}
              onChange={(e) => setYKey(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {axisOptions.map((opt) => (
                <option key={`y-${opt.key}`} value={opt.key}>
                  {opt.label} ({opt.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Color por</label>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="shed">Caseta</option>
                <option value="breed">Estirpe</option>
                <option value="farm">Granja</option>
                <option value="none">Sin agrupar</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTrendline}
              onChange={(e) => setShowTrendline(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Mostrar línea de tendencia lineal
          </label>
          {isSampled && (
            <p className="text-xs text-slate-500 tabular-nums">
              Visualizando {renderedCount.toLocaleString('es-MX')} puntos representativos; los estadísticos se calculan
              sobre los {correlation.n.toLocaleString('es-MX')} registros.
            </p>
          )}
        </div>
      </section>

      {/* Main Scatter Plot + Statistical Readout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {xOption.label} vs. {yOption.label}
              </h3>
              <p className="text-xs text-slate-500">
                Cada punto representa una muestra individual · Haz clic en la matriz inferior para cambiar el cruce
              </p>
            </div>
          </div>

          {correlation.n < 2 ? (
            <div className="flex-1 min-h-[380px] flex flex-col items-center justify-center text-center px-6 py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <ScatterChartIcon size={36} className="text-slate-400 mb-3" />
              <p className="text-sm font-semibold text-slate-700">No hay suficientes datos emparejados</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Ajusta o restablece los filtros superiores para visualizar la relación entre {xOption.label} y{' '}
                {yOption.label}.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          ) : (
            <div className="w-full h-[420px]">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsScatterChart margin={{ top: 16, right: 20, bottom: 24, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={xOption.label}
                    unit={` ${xOption.unit}`}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    label={{
                      value: `${xOption.label} (${xOption.unit})`,
                      position: 'insideBottom',
                      offset: -14,
                      style: { fontSize: 11, fill: '#475569', fontWeight: 600 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={yOption.label}
                    unit={` ${yOption.unit}`}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    width={52}
                    label={{
                      value: `${yOption.label} (${yOption.unit})`,
                      angle: -90,
                      position: 'insideLeft',
                      style: { textAnchor: 'middle', fontSize: 11, fill: '#475569', fontWeight: 600 },
                    }}
                  />
                  <ZAxis range={[42, 42]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: '#94a3b8' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload;
                      if (!pt || pt.x === undefined || pt.y === undefined) return null;
                      return (
                        <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs space-y-1.5">
                          <div className="font-semibold text-slate-900">
                            {pt.farm} · Caseta {pt.shed}
                          </div>
                          <div className="text-slate-500">
                            {pt.breed} · Edad {pt.age} sem · {pt.date}
                          </div>
                          <div className="pt-1 border-t border-slate-100 space-y-0.5 tabular-nums">
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-500">{xOption.label}:</span>
                              <span className="font-semibold text-slate-900">
                                {Number(pt.x).toFixed(2)} {xOption.unit}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-500">{yOption.label}:</span>
                              <span className="font-semibold text-slate-900">
                                {Number(pt.y).toFixed(2)} {yOption.unit}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  {groupBy !== 'none' && (
                    <Legend
                      verticalAlign="top"
                      height={34}
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                  )}
                  {groupedSeries.map((series) => (
                    <Scatter
                      key={series.name}
                      name={series.name}
                      data={series.points}
                      fill={series.color}
                      fillOpacity={0.72}
                    />
                  ))}
                  {trendSegment && (
                    <ReferenceLine
                      segment={trendSegment}
                      stroke="#0f172a"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      ifOverflow="extendDomain"
                    />
                  )}
                </RechartsScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Statistical Readout Panel */}
        <aside className="lg:col-span-4 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">Diagnóstico de relación</p>
              <h3 className={`text-xl font-bold mt-1 ${interpretation.toneClass}`}>
                {interpretation.strengthLabel}
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{interpretation.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">Coeficiente r</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {correlation.r !== null ? correlation.r.toFixed(3) : '—'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{interpretation.directionLabel}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Explicación (R²)</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {correlation.rSquared !== null ? `${(correlation.rSquared * 100).toFixed(1)}%` : '—'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Varianza explicada</p>
              </div>
            </div>

            {correlation.slope !== null && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-600">Pendiente estimada</p>
                <p className="text-sm text-slate-700 leading-relaxed tabular-nums">
                  Por cada <span className="font-semibold">+1 {xOption.unit}</span> en {xOption.label},{' '}
                  {yOption.label} cambia en{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {correlation.slope >= 0 ? '+' : ''}
                    {correlation.slope.toFixed(3)} {yOption.unit}
                  </span>
                  .
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Promedio {xOption.label}</span>
              <span className="font-mono font-semibold text-slate-900">
                {correlation.n > 0 ? `${correlation.meanX.toFixed(2)} ${xOption.unit}` : '—'}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Promedio {yOption.label}</span>
              <span className="font-mono font-semibold text-slate-900">
                {correlation.n > 0 ? `${correlation.meanY.toFixed(2)} ${yOption.unit}` : '—'}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Rango {xOption.label}</span>
              <span className="font-mono text-slate-700">
                {correlation.n > 0 ? `${correlation.minX.toFixed(1)} – ${correlation.maxX.toFixed(1)}` : '—'}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Rango {yOption.label}</span>
              <span className="font-mono text-slate-700">
                {correlation.n > 0 ? `${correlation.minY.toFixed(1)} – ${correlation.maxY.toFixed(1)}` : '—'}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Pairwise Correlation Matrix */}
      <section className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Matriz General de Correlaciones (r)</h3>
            <p className="text-xs text-slate-500">
              Haz clic en cualquier celda para graficar ese par de variables arriba
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span>+1.0 Directa fuerte</span>
            <span aria-hidden="true">·</span>
            <span>0 Sin relación</span>
            <span aria-hidden="true">·</span>
            <span>-1.0 Inversa fuerte</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="py-3 px-3 text-left font-semibold text-slate-600">Variable</th>
                {axisOptions.map((col) => (
                  <th key={`mh-${col.key}`} className="py-3 px-3 text-center font-semibold text-slate-600 whitespace-nowrap">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixData.map((row) => {
                const rowOpt = axisOptions.find((o) => o.key === row.rowKey)!;
                return (
                  <tr key={`mr-${row.rowKey}`}>
                    <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                      {rowOpt.label} <span className="text-slate-400 font-normal">({rowOpt.unit})</span>
                    </td>
                    {axisOptions.map((col) => {
                      const cell = row.values[col.key];
                      const isDiag = row.rowKey === col.key;
                      const isSelectedPair =
                        (xKey === row.rowKey && yKey === col.key) || (xKey === col.key && yKey === row.rowKey);

                      return (
                        <td key={`mc-${row.rowKey}-${col.key}`} className="p-1 text-center">
                          <button
                            type="button"
                            disabled={isDiag || cell.r === null}
                            onClick={() => {
                              setXKey(row.rowKey);
                              setYKey(col.key);
                            }}
                            title={
                              isDiag
                                ? rowOpt.label
                                : `Ver ${rowOpt.label} vs. ${col.label} (${cell.n} muestras)`
                            }
                            className={`w-full py-2 px-2 rounded-lg font-mono tabular-nums transition-colors ${getMatrixCellClass(
                              cell.r,
                              isDiag
                            )} ${
                              isSelectedPair && !isDiag
                                ? 'ring-2 ring-slate-900'
                                : !isDiag && cell.r !== null
                                ? 'hover:ring-1 hover:ring-slate-300 cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            {isDiag ? '1.00' : cell.r !== null ? cell.r.toFixed(2) : '—'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
