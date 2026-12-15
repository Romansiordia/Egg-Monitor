
import { LucideIcon } from 'lucide-react';

export type DataSourceType = 'live' | 'local';

export interface UserProfile {
  user: string;
  role: 'admin' | 'cliente';
  assignedClient: string;
}

export interface EggData {
  date: string;
  farm: string;
  shed: string;
  age: string;
  breed: string;
  client?: string; 
  metaqualixId?: string;
  weight: number | null;
  breakingStrength: number | null;
  shellThickness: number | null;
  yolkColor: number | null;
  haughUnits: number | null;
  [key: string]: string | number | null | undefined;
}

export interface MetricConfigItem {
  name: string;
  color: string;
  unit: string;
  icon: LucideIcon;
}

export interface MetricConfig {
  [key: string]: MetricConfigItem;
}

export interface ChartConfig {
  type: 'line' | 'bar' | 'histogram';
  title: string;
  data: any[];
  dataKey: string;
  color: string;
  xAxisKey?: string;
}

export interface ChatSource {
  uri?: string;
  title?: string;
}

export interface ChatMessageData {
  role: 'user' | 'model';
  text: string;
  sources?: ChatSource[];
}

export interface FilterState {
  selectedFarm: string;
  selectedShed: string;
  selectedAge: string;
  selectedBreed: string;
  selectedClient: string;
  selectedMetaqualix: string;
  startDate: string;
  endDate: string;
  recordCount: number;
}

export type TabType = 'dashboard' | 'histograms' | 'monthly-averages' | 'summary' | 'correlations' | 'report' | 'datasource';

export interface CorrelationPoint {
  x: number;
  y: number;
  farm: string;
  shed: string;
  breed: string;
  age: string;
  date: string;
  group: string;
}

export interface CorrelationResult {
  points: CorrelationPoint[];
  n: number;
  r: number | null;
  rSquared: number | null;
  slope: number | null;
  intercept: number | null;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  meanX: number;
  meanY: number;
}

export interface DetailedMetricSummary {
  mean: number;
  std: number;
  min: number;
  max: number;
  count: number;
  cv: number | null;
  status: 'optimal' | 'acceptable' | 'poor' | 'unknown';
  distribution: {
    optimalPct: number;
    acceptablePct: number;
    poorPct: number;
  };
  periodComparison: {
    hasComparison: boolean;
    comparisonMode: 'date_range' | 'sample_group' | 'none';
    firstMean: number | null;
    secondMean: number | null;
    delta: number | null;
    deltaPct: number | null;
    firstCount: number;
    secondCount: number;
  };
  shedExtremes: {
    hasMultipleSheds: boolean;
    highest: { shed: string; mean: number; count: number } | null;
    lowest: { shed: string; mean: number; count: number } | null;
  };
}

export interface QualityStandard {
  min: number;
  max: number;
  ranges: {
    poor: [number, number];
    acceptable: [number, number];
    optimal: [number, number];
  };
}

export interface QualityStandardsConfig {
  [key: string]: QualityStandard;
}
