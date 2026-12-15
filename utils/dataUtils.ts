
import { EggData } from '../types';

export const calculateAllStats = (data: EggData[], key: string) => {
    // Treat 0 and negatives as invalid/missing for these quality parameters
    const values = data.map(d => d[key]).filter((v): v is number => typeof v === 'number' && !isNaN(v) && v > 0);
    if (values.length === 0) return { mean: 0, std: 0, min: 0, max: 0 };
    const sum = values.reduce((acc, val) => acc + val, 0);
    const mean = sum / values.length;
    const sqDiffs = values.map(val => Math.pow(val - mean, 2));
    const avgSqDiff = sqDiffs.reduce((acc, val) => acc + val, 0) / values.length;
    const std = Math.sqrt(avgSqDiff);
    return { mean, std, min: Math.min(...values), max: Math.max(...values) };
};

export const getHistogramData = (data: EggData[], key: string, bins = 12) => {
    const values = data.map(d => d[key]).filter((v): v is number => typeof v === 'number' && !isNaN(v) && v > 0);
    if (values.length === 0) return [];
    const min = Math.min(...values); 
    const max = Math.max(...values);
    if (min === max) return [{ range: `${min.toFixed(2)}`, rangeLabel: `${min.toFixed(2)}`, count: values.length }];
    const binWidth = (max - min) / bins;
    const histogram = Array.from({ length: bins }, (_, i) => ({ 
        range: `${(min + i * binWidth).toFixed(1)}`,
        rangeLabel: `${(min + i * binWidth).toFixed(2)} - ${(min + (i + 1) * binWidth).toFixed(2)}`,
        count: 0 
    }));
    values.forEach(value => {
        let binIndex = Math.floor((value - min) / binWidth);
        if (binIndex === bins) binIndex--;
        if (histogram[binIndex]) histogram[binIndex].count++;
    });
    return histogram;
};

export const calculateMonthlyAverages = (data: EggData[], metricKeys: string[]) => {
    if (data.length === 0) return [];
    
    // Grouped structure: { monthKey: { metric: { sum, count } } }
    const grouped: { [key: string]: any } = {};
    
    data.forEach(d => {
        const monthKey = d.date.substring(0, 7); // YYYY-MM
        if (!grouped[monthKey]) {
            grouped[monthKey] = { dateLabel: monthKey.replace('-', '/') };
            metricKeys.forEach(key => { grouped[monthKey][key] = { sum: 0, count: 0 }; });
        }
        
        metricKeys.forEach(key => {
            const val = d[key];
            // Filter out 0 or invalid values
            if (typeof val === 'number' && !isNaN(val) && val > 0) {
                grouped[monthKey][key].sum += val;
                grouped[monthKey][key].count++;
            }
        });
    });
    
    const averages = Object.keys(grouped).map(monthKey => {
        const item = grouped[monthKey];
        const avg: any = { 
            date: monthKey, 
            dateLabel: item.dateLabel 
        };
        metricKeys.forEach(key => {
            const metric = item[key];
            avg[key] = metric.count > 0 ? parseFloat((metric.sum / metric.count).toFixed(2)) : 0;
        });
        return avg;
    });

    return averages.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
};

export const parseNumericField = (d: EggData, key: string): number | null => {
    if (key === 'age') {
        if (!d.age) return null;
        const match = String(d.age).replace(',', '.').match(/\d+(\.\d+)?/);
        if (!match) return null;
        const val = parseFloat(match[0]);
        return !isNaN(val) && val > 0 ? val : null;
    }
    const raw = d[key];
    return typeof raw === 'number' && !isNaN(raw) && raw > 0 ? raw : null;
};

export const calculateCorrelation = (
    data: EggData[],
    xKey: string,
    yKey: string,
    groupBy: 'shed' | 'breed' | 'farm' | 'none' = 'shed'
) => {
    const points: {
        x: number;
        y: number;
        farm: string;
        shed: string;
        breed: string;
        age: string;
        date: string;
        group: string;
    }[] = [];

    for (const d of data) {
        const x = parseNumericField(d, xKey);
        const y = parseNumericField(d, yKey);
        if (x === null || y === null) continue;
        const group =
            groupBy === 'none'
                ? 'Todas las muestras'
                : String((groupBy === 'shed' ? d.shed : groupBy === 'breed' ? d.breed : d.farm) || 'Sin dato');
        points.push({
            x,
            y,
            farm: d.farm,
            shed: d.shed,
            breed: d.breed,
            age: d.age,
            date: d.date ? d.date.split('T')[0] : '',
            group,
        });
    }

    const n = points.length;
    if (n === 0) {
        return {
            points: [],
            n: 0,
            r: null,
            rSquared: null,
            slope: null,
            intercept: null,
            minX: 0,
            maxX: 0,
            minY: 0,
            maxY: 0,
            meanX: 0,
            meanY: 0,
        };
    }

    let sumX = 0;
    let sumY = 0;
    let minX = points[0].x;
    let maxX = points[0].x;
    let minY = points[0].y;
    let maxY = points[0].y;

    for (const p of points) {
        sumX += p.x;
        sumY += p.y;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }

    const meanX = sumX / n;
    const meanY = sumY / n;

    if (n < 2) {
        return {
            points,
            n,
            r: null,
            rSquared: null,
            slope: null,
            intercept: null,
            minX,
            maxX,
            minY,
            maxY,
            meanX,
            meanY,
        };
    }

    let num = 0;
    let denX = 0;
    let denY = 0;
    for (const p of points) {
        const dx = p.x - meanX;
        const dy = p.y - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
    }

    const r = denX > 0 && denY > 0 ? num / Math.sqrt(denX * denY) : null;
    const rSquared = r !== null ? r * r : null;
    const slope = denX > 0 ? num / denX : null;
    const intercept = slope !== null ? meanY - slope * meanX : null;

    return {
        points,
        n,
        r,
        rSquared,
        slope,
        intercept,
        minX,
        maxX,
        minY,
        maxY,
        meanX,
        meanY,
    };
};

export const calculateDetailedMetricSummary = (
    data: EggData[],
    key: string,
    standard?: { ranges: { poor: [number, number]; acceptable: [number, number]; optimal: [number, number] } }
) => {
    const validRecords = data
        .map(d => ({
            val: d[key],
            dateMs: new Date(d.date).getTime(),
            shed: d.shed || 'N/A',
        }))
        .filter((item): item is { val: number; dateMs: number; shed: string } =>
            typeof item.val === 'number' && !isNaN(item.val) && item.val > 0
        )
        .sort((a, b) => a.dateMs - b.dateMs);

    const count = validRecords.length;
    if (count === 0) {
        return {
            mean: 0,
            std: 0,
            min: 0,
            max: 0,
            count: 0,
            cv: null,
            status: 'unknown' as const,
            distribution: { optimalPct: 0, acceptablePct: 0, poorPct: 0 },
            periodComparison: {
                hasComparison: false,
                comparisonMode: 'none' as const,
                firstMean: null,
                secondMean: null,
                delta: null,
                deltaPct: null,
                firstCount: 0,
                secondCount: 0,
            },
            shedExtremes: {
                hasMultipleSheds: false,
                highest: null,
                lowest: null,
            },
        };
    }

    const values = validRecords.map(r => r.val);
    const sum = values.reduce((acc, v) => acc + v, 0);
    const mean = sum / count;
    const avgSqDiff = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / count;
    const std = Math.sqrt(avgSqDiff);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const cv = mean > 0 ? (std / mean) * 100 : null;

    // Status & distribution against QUALITY_STANDARDS
    let status: 'optimal' | 'acceptable' | 'poor' | 'unknown' = 'unknown';
    let optimalCount = 0;
    let acceptableCount = 0;
    let poorCount = 0;

    if (standard) {
        status =
            mean < standard.ranges.poor[1]
                ? 'poor'
                : mean < standard.ranges.acceptable[1]
                ? 'acceptable'
                : 'optimal';

        for (const v of values) {
            if (v < standard.ranges.poor[1]) poorCount++;
            else if (v < standard.ranges.acceptable[1]) acceptableCount++;
            else optimalCount++;
        }
    }

    const distribution = {
        optimalPct: count > 0 ? (optimalCount / count) * 100 : 0,
        acceptablePct: count > 0 ? (acceptableCount / count) * 100 : 0,
        poorPct: count > 0 ? (poorCount / count) * 100 : 0,
    };

    // Period comparison: split chronologically by midpoint date (or sample index if dates are identical)
    let firstHalf: number[] = [];
    let secondHalf: number[] = [];
    let rawMode: 'date_range' | 'sample_group' | 'none' = 'none';

    if (count >= 4) {
        const minDate = validRecords[0].dateMs;
        const maxDate = validRecords[count - 1].dateMs;
        if (!isNaN(minDate) && !isNaN(maxDate) && maxDate > minDate) {
            const midDate = minDate + (maxDate - minDate) / 2;
            firstHalf = validRecords.filter(r => r.dateMs <= midDate).map(r => r.val);
            secondHalf = validRecords.filter(r => r.dateMs > midDate).map(r => r.val);
            if (firstHalf.length > 0 && secondHalf.length > 0) {
                rawMode = 'date_range';
            }
        }
        if (firstHalf.length === 0 || secondHalf.length === 0) {
            const midIdx = Math.floor(count / 2);
            firstHalf = values.slice(0, midIdx);
            secondHalf = values.slice(midIdx);
            rawMode = 'sample_group';
        }
    }

    const hasComparison = firstHalf.length >= 2 && secondHalf.length >= 2;
    const comparisonMode: 'date_range' | 'sample_group' | 'none' = hasComparison ? rawMode : 'none';
    const firstMean = hasComparison ? firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length : null;
    const secondMean = hasComparison ? secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length : null;
    const delta = firstMean !== null && secondMean !== null ? secondMean - firstMean : null;
    const deltaPct = delta !== null && firstMean && firstMean > 0 ? (delta / firstMean) * 100 : null;

    // Shed extremes
    const shedMap = new Map<string, { sum: number; count: number }>();
    for (const r of validRecords) {
        if (!r.shed || r.shed === 'N/A') continue;
        const entry = shedMap.get(r.shed) || { sum: 0, count: 0 };
        entry.sum += r.val;
        entry.count++;
        shedMap.set(r.shed, entry);
    }

    const shedAverages = Array.from(shedMap.entries())
        .map(([shed, info]) => ({ shed, mean: info.sum / info.count, count: info.count }))
        .sort((a, b) => b.mean - a.mean);

    const hasMultipleSheds = shedAverages.length >= 2;

    return {
        mean,
        std,
        min,
        max,
        count,
        cv,
        status,
        distribution,
        periodComparison: {
            hasComparison,
            comparisonMode,
            firstMean,
            secondMean,
            delta,
            deltaPct,
            firstCount: firstHalf.length,
            secondCount: secondHalf.length,
        },
        shedExtremes: {
            hasMultipleSheds,
            highest: hasMultipleSheds ? shedAverages[0] : null,
            lowest: hasMultipleSheds ? shedAverages[shedAverages.length - 1] : null,
        },
    };
};


