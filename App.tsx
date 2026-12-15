
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Activity, BarChart2, TrendingUp, Loader, Egg, PieChart, ClipboardList, LogOut, FileSpreadsheet, FileText, Download, LayoutDashboard, Link2, AlertTriangle, Database, UserCircle, Settings, UploadCloud, Monitor,
  // Added missing icons to resolve errors on lines 352, 362, and 377
  CheckCircle, FileUp, ScatterChart as ScatterChartIcon
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';

import { calculateAllStats, calculateMonthlyAverages } from './utils/dataUtils';
import { EggData, ChartConfig, TabType, QualityStandardsConfig, MetricConfig, UserProfile, DataSourceType } from './types';
import { ChartModal, MetricCard, SidebarItem, EggMonitorLogo, SidebarLogout, FileUploader } from './components/UI';
import { DashboardChart, GaugeChart } from './components/Charts';
import { CorrelationAnalysis } from './components/CorrelationAnalysis';
import { DataSummaryView } from './components/DataSummaryView';
import { ReportShedInterpretation } from './components/ReportInterpretation';
import { LoginScreen } from './components/LoginScreen';

const METRIC_CONFIG: MetricConfig = {
    weight: { name: 'Peso Huevo', color: '#3b82f6', unit: 'g', icon: Egg },
    breakingStrength: { name: 'Resistencia', color: '#f97316', unit: 'kgf', icon: Activity },
    shellThickness: { name: 'Espesor', color: '#10b981', unit: 'mm', icon: TrendingUp },
    yolkColor: { name: 'Color Yema', color: '#eab308', unit: 'Escala', icon: PieChart },
    haughUnits: { name: 'Unid. Haugh', color: '#a855f7', unit: 'HU', icon: BarChart2 },
};

const QUALITY_STANDARDS: QualityStandardsConfig = {
    weight: { min: 45, max: 80, ranges: { poor: [45, 52], acceptable: [52, 65], optimal: [65, 80] } },
    breakingStrength: { min: 2.0, max: 5.0, ranges: { poor: [2.0, 2.8], acceptable: [2.8, 3.8], optimal: [3.8, 5.0] } },
    shellThickness: { min: 0.25, max: 0.45, ranges: { poor: [0.25, 0.30], acceptable: [0.30, 0.38], optimal: [0.38, 0.45] } },
    yolkColor: { min: 5, max: 13, ranges: { poor: [5, 7.5], acceptable: [7.5, 10.5], optimal: [10.5, 13] } },
    haughUnits: { min: 40, max: 110, ranges: { poor: [40, 65], acceptable: [65, 90], optimal: [90, 110] } }
};

const AUTH_KEY = 'egg_monitor_credentials';
const SHEET_URL_KEY = 'egg_monitor_sheet_url';
const DATA_SOURCE_PREF_KEY = 'egg_monitor_data_source_pref';
const LOCAL_DATA_KEY = 'egg_monitor_local_data';

export default function App() {
    // Auth & Data State
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [authChecking, setAuthChecking] = useState(true);
    const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
    const [credentials, setCredentials] = useState<{user: string, pass: string} | null>(null);
    
    const [liveData, setLiveData] = useState<EggData[]>([]);
    const [localData, setLocalData] = useState<EggData[]>([]);
    const [currentDataSource, setCurrentDataSource] = useState<DataSourceType>('live');
    const [googleSheetUrl, setGoogleSheetUrl] = useState<string | null>(null);
    const [localFileName, setLocalFileName] = useState<string>('');
    
    const [isLoadingData, setIsLoadingData] = useState(false);
    const [dataError, setDataError] = useState<string | null>(null);
    
    // Filtros
    const [selectedFarm, setSelectedFarm] = useState('Todos');
    const [selectedShed, setSelectedShed] = useState('Todos');
    const [selectedAge, setSelectedAge] = useState('Todos');
    const [selectedBreed, setSelectedBreed] = useState('Todos');
    const [selectedClient, setSelectedClient] = useState('Todos');
    const [selectedMetaqualix, setSelectedMetaqualix] = useState('Todos'); 
    const [endDate, setEndDate] = useState('2030-12-31');
    const [startDate, setStartDate] = useState('2020-01-01');
    
    // UI State
    const [activeTab, setActiveTab] = useState<TabType>('dashboard'); 
    const [zoomedChart, setZoomedChart] = useState<ChartConfig | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    // Get displayed data based on source
    const activeData = useMemo(() => {
        return currentDataSource === 'live' ? liveData : localData;
    }, [currentDataSource, liveData, localData]);

    // Initial Load
    useEffect(() => {
        const storedUrl = localStorage.getItem(SHEET_URL_KEY);
        if (storedUrl) setGoogleSheetUrl(storedUrl);

        const storedPref = localStorage.getItem(DATA_SOURCE_PREF_KEY) as DataSourceType;
        if (storedPref) setCurrentDataSource(storedPref);

        const storedLocalData = localStorage.getItem(LOCAL_DATA_KEY);
        if (storedLocalData) {
            try {
                const parsed = JSON.parse(storedLocalData);
                setLocalData(parsed.data);
                setLocalFileName(parsed.fileName);
            } catch (e) { console.error("Error loading local data storage"); }
        }

        const storedCreds = localStorage.getItem(AUTH_KEY);
        if (storedCreds && storedUrl) {
            try {
                const parsedCreds = JSON.parse(storedCreds);
                setCredentials(parsedCreds);
                performLogin(parsedCreds.user, parsedCreds.pass, storedUrl, true);
            } catch (e) {
                setAuthChecking(false);
            }
        } else {
            setAuthChecking(false);
        }
    }, []);
    
    const performLogin = async (user: string, pass: string, url: string, isAuto: boolean = false) => {
        try {
            const loginUrl = `${url}?action=login&user=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}`;
            const response = await fetch(loginUrl);
            const data = await response.json();

            if (data.status === 'success') {
                const profile: UserProfile = {
                    user: data.user,
                    role: data.role === 'admin' ? 'admin' : 'cliente',
                    assignedClient: data.assignedClient
                };
                setUserProfile(profile);
                setCredentials({ user, pass });
                setIsAuthenticated(true);
                localStorage.setItem(AUTH_KEY, JSON.stringify({ user, pass }));
                fetchDataFromSheet(url, { user, pass });
                return { success: true };
            } else {
                if (isAuto) handleLogout();
                return { success: false, message: data.message };
            }
        } catch (error) {
            console.error("Login error:", error);
            if (isAuto) setAuthChecking(false);
            return { success: false, message: "Error de conexión con el servidor." };
        } finally {
            if (isAuto) setAuthChecking(false);
        }
    };

    const fetchDataFromSheet = async (url: string, creds: { user: string, pass: string }) => {
        setIsLoadingData(true);
        setDataError(null);
        try {
            const dataUrl = `${url}?action=getData&user=${encodeURIComponent(creds.user)}&password=${encodeURIComponent(creds.pass)}`;
            const response = await fetch(dataUrl);
            if (!response.ok) throw new Error(`Error HTTP ${response.status}`);
            const textData = await response.text();
            let data;
            try { data = JSON.parse(textData); } catch (e) { throw new Error("Respuesta inválida del servidor."); }
            if (data.status === 'error') throw new Error(data.message);
            if (!Array.isArray(data)) throw new Error("Formato de datos incorrecto.");

            // IMPROVED: Filter out definitively empty rows before mapping
            const cleanData = data.filter((row: any) => {
                const keys = Object.keys(row);
                if (keys.length === 0) return false;
                // Check if at least one meaningful field has a value
                return keys.some(k => row[k] !== null && row[k] !== undefined && String(row[k]).trim() !== '');
            });

            const parsedData: EggData[] = cleanData.map((row: any) => mapToEggData(row))
                .filter(d => d.date && d.farm !== 'N/A')
                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

            // Update global range if needed to ensure all data is visible
            if (parsedData.length > 0) {
                const dates = parsedData.map(d => new Date(d.date).getTime());
                const minD = Math.min(...dates);
                const maxD = Math.max(...dates);
                
                const first = new Date(minD).toISOString().split('T')[0];
                const last = new Date(maxD).toISOString().split('T')[0];
                
                // Only auto-expand if the current range is default or excludes data
                if (startDate === '2020-01-01' || new Date(startDate).getTime() > minD) setStartDate(first);
                if (endDate === '2030-12-31' || new Date(endDate).getTime() < maxD) setEndDate(last);
            }

            setLiveData(parsedData);
        } catch (error: any) {
            console.error("Error fetching data:", error);
            setDataError(error.message);
        } finally {
            setIsLoadingData(false);
        }
    };

    const mapToEggData = (row: any): EggData => {
        const getValue = (keys: string[]) => {
            const rowKeys = Object.keys(row);
            for (const k of keys) {
                // Try exact match, then trimmed, then case-insensitive trimmed
                if (row[k] !== undefined && row[k] !== null) return row[k];
                
                const targetKey = k.toLowerCase().trim();
                const actualKey = rowKeys.find(rk => rk.toLowerCase().trim() === targetKey);
                if (actualKey !== undefined && row[actualKey] !== null) return row[actualKey];
            }
            return null;
        };

        const rawDate = getValue(['Fecha', 'Date', 'fecha', 'Day', 'Día']);
        let dateValue: string | null = null; 

        if (rawDate) {
            if (rawDate instanceof Date) {
                dateValue = rawDate.toISOString();
            } else if (typeof rawDate === 'number' && rawDate > 30000) {
                const excelDate = new Date((rawDate - 25569) * 86400 * 1000);
                dateValue = excelDate.toISOString();
            } else if (typeof rawDate === 'string' && rawDate.trim() !== '') {
                // Check if it's already ISO
                if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
                    const parsed = new Date(rawDate);
                    if (!isNaN(parsed.getTime())) dateValue = parsed.toISOString();
                } 
                
                if (!dateValue) {
                    // Try to parse DD/MM/YYYY or MM/DD/YYYY
                    const parts = rawDate.split(/[\/\s-]/).filter(p => p.trim() !== '');
                    if (parts.length >= 3) {
                        let d, m, y;
                        if (parts[0].length === 4) { // YYYY-MM-DD
                            [y, m, d] = parts;
                        } else if (parts[2].length === 4) { // DD/MM/YYYY or MM/DD/YYYY
                            [d, m, y] = parts;
                            const val1 = parseInt(d);
                            const val2 = parseInt(m);
                            
                            // If first val > 12, it MUST be the day (DD/MM/YYYY)
                            // If second val > 12, it MUST be the day (MM/DD/YYYY)
                            // Default to DD/MM/YYYY as it's common in Spanish locales
                            if (val1 > 12) {
                                // Already [d, m, y]
                            } else if (val2 > 12) {
                                [m, d] = [d, m];
                            }
                        }
                        
                        if (y && m && d) {
                            const manualParsed = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
                            if (!isNaN(manualParsed.getTime())) {
                                dateValue = manualParsed.toISOString();
                            }
                        }
                    }
                }

                // If still no luck, try native
                if (!dateValue) {
                    const parsed = new Date(rawDate);
                    if (!isNaN(parsed.getTime())) dateValue = parsed.toISOString();
                }
            }
        }

        const getNumber = (keys: string[]) => {
            const val = getValue(keys);
            if (val === null || val === undefined || val === '') return null;
            const parsed = parseFloat(String(val));
            return isNaN(parsed) ? null : parsed;
        };

        return {
            date: (dateValue || new Date().toISOString()) as any,
            farm: String(getValue(['Granja', 'Farm', 'granja']) || 'N/A'),
            shed: String(getValue(['Caseta', 'Shed', 'caseta']) || 'N/A'),
            age: String(getValue(['Edad', 'Age', 'edad']) || '0'),
            breed: String(getValue(['Estirpe', 'Breed', 'estirpe']) || 'N/A'),
            client: String(getValue(['Cliente', 'Client', 'cliente']) || 'General'),
            metaqualixId: String(getValue(['Metaqualix', 'MQX', 'id']) || 'N/A'),
            weight: getNumber(['Peso', 'Weight', 'peso']),
            breakingStrength: getNumber(['Resistencia', 'Strength', 'resistencia']),
            shellThickness: getNumber(['Espesor', 'Thickness', 'espesor']),
            yolkColor: getNumber(['Color', 'Yolk', 'color']),
            haughUnits: getNumber(['Haugh', 'HU', 'haugh']),
        };
    };

    const handleFileSelect = (file: File) => {
        setIsLoadingData(true);
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const bstr = e.target?.result;
                const workbook = XLSX.read(bstr, { type: 'binary', cellDates: true });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const json = XLSX.utils.sheet_to_json(worksheet, { defval: null });
                
                const parsedData = json.map(row => mapToEggData(row))
                    .filter(d => d.date && d.farm !== 'N/A') // Ensure we have a valid date and meaningful content
                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                
                // Adjust date filters to show all info for local file
                if (parsedData.length > 0) {
                    const firstDate = parsedData[0].date.split('T')[0];
                    const lastDate = parsedData[parsedData.length - 1].date.split('T')[0];
                    setStartDate(firstDate);
                    setEndDate(lastDate);
                }

                setLocalData(parsedData);
                setLocalFileName(file.name);
                setCurrentDataSource('local');
                localStorage.setItem(DATA_SOURCE_PREF_KEY, 'local');
                localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify({ fileName: file.name, data: parsedData }));
                setActiveTab('dashboard');
            } catch (err) {
                alert("Error al procesar el archivo. Asegúrate de que el formato sea válido.");
            } finally {
                setIsLoadingData(false);
            }
        };
        reader.readAsBinaryString(file);
    };

    const clearLocalData = () => {
        setLocalData([]);
        setLocalFileName('');
        localStorage.removeItem(LOCAL_DATA_KEY);
        if (currentDataSource === 'local') {
            setCurrentDataSource('live');
            localStorage.setItem(DATA_SOURCE_PREF_KEY, 'live');
        }
    };

    const handleUrlSave = (newUrl: string) => {
        localStorage.setItem(SHEET_URL_KEY, newUrl);
        setGoogleSheetUrl(newUrl);
    };

    const handleLoginSubmit = async (user: string, pass: string) => {
        if (!googleSheetUrl) return { success: false, message: "URL no configurada" };
        return await performLogin(user, pass, googleSheetUrl);
    };

    const handleLogout = () => {
        localStorage.removeItem(AUTH_KEY);
        setIsAuthenticated(false);
        setUserProfile(null);
        setCredentials(null);
        setLiveData([]);
        setAuthChecking(false);
    };

    const handleDownloadPDF = async () => {
        const reportElement = document.getElementById('report-container');
        if (!reportElement) return;
        setIsExporting(true);
        const originalStyleWidth = reportElement.style.width;
        try {
            reportElement.style.width = '1200px';
            window.dispatchEvent(new Event('resize'));
            await new Promise((resolve) => setTimeout(resolve, 180));

            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = 210;
            const pdfHeight = 297;
            const margin = 10;
            const contentWidth = pdfWidth - 2 * margin;
            const contentHeight = pdfHeight - 2 * margin;

            const captureElement = async (el: HTMLElement) => {
                const canvas = await html2canvas(el, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: '#ffffff',
                    logging: false,
                    windowWidth: 1200,
                });
                const imgData = canvas.toDataURL('image/jpeg', 0.88);
                const imgHeight = (canvas.height * contentWidth) / canvas.width;
                return { imgData, imgHeight, imgWidth: contentWidth };
            };

            const headerEl = document.getElementById('report-header');
            const shedEls = Array.from(reportElement.querySelectorAll('[data-pdf-shed="true"]')) as HTMLElement[];
            const comparativeEl = document.getElementById('report-comparative');
            const footerEl = document.getElementById('report-footer');

            const headerShot = headerEl ? await captureElement(headerEl) : null;
            const addPageHeader = () => {
                if (!headerShot) return;
                pdf.addImage(headerShot.imgData, 'JPEG', margin, currentY, headerShot.imgWidth, headerShot.imgHeight);
                currentY += headerShot.imgHeight + 5;
            };

            let currentY = margin;
            let hasUsedFirstPage = false;

            if (shedEls.length === 0 && headerShot) {
                addPageHeader();
                hasUsedFirstPage = true;
            }

            for (let i = 0; i < shedEls.length; i++) {
                const shedShot = await captureElement(shedEls[i]);

                if (i > 0) {
                    pdf.addPage();
                    currentY = margin;
                }

                addPageHeader();

                // Ensure a single shed always fits cleanly on one page without clipping
                let drawWidth = shedShot.imgWidth;
                let drawHeight = shedShot.imgHeight;
                const availableHeight = margin + contentHeight - currentY;

                if (drawHeight > availableHeight) {
                    const scaleFactor = availableHeight / drawHeight;
                    drawHeight = availableHeight;
                    drawWidth = shedShot.imgWidth * scaleFactor;
                }

                const drawX = margin + (contentWidth - drawWidth) / 2;
                pdf.addImage(shedShot.imgData, 'JPEG', drawX, currentY, drawWidth, drawHeight);
                currentY += drawHeight + 6;
                hasUsedFirstPage = true;
            }

            if (comparativeEl) {
                if (hasUsedFirstPage) {
                    pdf.addPage();
                    currentY = margin;
                }
                addPageHeader();
                const compShot = await captureElement(comparativeEl);
                let drawWidth = compShot.imgWidth;
                let drawHeight = compShot.imgHeight;
                const availableHeight = margin + contentHeight - currentY;
                if (drawHeight > availableHeight) {
                    const scaleFactor = availableHeight / drawHeight;
                    drawHeight = availableHeight;
                    drawWidth = compShot.imgWidth * scaleFactor;
                }
                const drawX = margin + (contentWidth - drawWidth) / 2;
                pdf.addImage(compShot.imgData, 'JPEG', drawX, currentY, drawWidth, drawHeight);
                currentY += drawHeight + 6;
                hasUsedFirstPage = true;
            }

            if (footerEl) {
                const footerShot = await captureElement(footerEl);
                if (hasUsedFirstPage && currentY + footerShot.imgHeight > margin + contentHeight) {
                    pdf.addPage();
                    currentY = margin;
                    addPageHeader();
                } else if (!hasUsedFirstPage) {
                    addPageHeader();
                }
                pdf.addImage(footerShot.imgData, 'JPEG', margin, currentY, footerShot.imgWidth, footerShot.imgHeight);
            }

            pdf.save(`Reporte_Calidad_Huevo_${new Date().toISOString().split('T')[0]}.pdf`);
        } catch (error) {
            console.error("Error al generar PDF:", error);
            alert("Error al generar el PDF.");
        } finally {
            reportElement.style.width = originalStyleWidth;
            window.dispatchEvent(new Event('resize'));
            setIsExporting(false);
        }
    };

    const getFilteredDataForOptions = (excludeFilter: string | null) => {
        return activeData.filter(d => {
            const dDatePart = d.date.split('T')[0];
            return (dDatePart >= startDate && dDatePart <= endDate) &&
                   (excludeFilter === 'farm' || selectedFarm === 'Todos' || d.farm === selectedFarm) &&
                   (excludeFilter === 'shed' || selectedShed === 'Todos' || d.shed === selectedShed) &&
                   (excludeFilter === 'age' || selectedAge === 'Todos' || d.age === selectedAge) &&
                   (excludeFilter === 'breed' || selectedBreed === 'Todos' || d.breed === selectedBreed) &&
                   (excludeFilter === 'client' || selectedClient === 'Todos' || d.client === selectedClient) &&
                   (excludeFilter === 'metaqualix' || selectedMetaqualix === 'Todos' || d.metaqualixId === selectedMetaqualix);
        });
    };

    const FARMS = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('farm').map(d => d.farm).filter(Boolean)))].sort(), [activeData, selectedShed, selectedAge, selectedBreed, selectedClient, selectedMetaqualix, startDate, endDate]);
    const SHEDS = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('shed').map(d => d.shed).filter(Boolean)))].sort(), [activeData, selectedFarm, selectedAge, selectedBreed, selectedClient, selectedMetaqualix, startDate, endDate]);
    const AGES = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('age').map(d => d.age).filter(Boolean)))].sort(), [activeData, selectedFarm, selectedShed, selectedBreed, selectedClient, selectedMetaqualix, startDate, endDate]);
    const BREEDS = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('breed').map(d => d.breed).filter(Boolean)))].sort(), [activeData, selectedFarm, selectedShed, selectedAge, selectedClient, selectedMetaqualix, startDate, endDate]);
    const CLIENTS = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('client').map(d => d.client).filter(Boolean) as string[]))].sort(), [activeData, selectedFarm, selectedShed, selectedAge, selectedBreed, selectedMetaqualix, startDate, endDate]);
    const METAQUALIX = useMemo(() => ['Todos', ...Array.from(new Set(getFilteredDataForOptions('metaqualix').map(d => d.metaqualixId).filter(Boolean)))].sort(), [activeData, selectedFarm, selectedShed, selectedAge, selectedBreed, selectedClient, startDate, endDate]);
    
    useEffect(() => {
        if (selectedFarm !== 'Todos' && !FARMS.includes(selectedFarm)) setSelectedFarm('Todos');
        if (selectedShed !== 'Todos' && !SHEDS.includes(selectedShed)) setSelectedShed('Todos');
        if (selectedAge !== 'Todos' && !AGES.includes(selectedAge)) setSelectedAge('Todos');
        if (selectedBreed !== 'Todos' && !BREEDS.includes(selectedBreed)) setSelectedBreed('Todos');
        if (selectedClient !== 'Todos' && !CLIENTS.includes(selectedClient)) setSelectedClient('Todos');
        if (selectedMetaqualix !== 'Todos' && !METAQUALIX.includes(selectedMetaqualix)) setSelectedMetaqualix('Todos');
    }, [FARMS, SHEDS, AGES, BREEDS, CLIENTS, METAQUALIX]);

    const filteredData = useMemo(() => getFilteredDataForOptions(null), [activeData, selectedFarm, selectedShed, selectedAge, selectedBreed, selectedClient, selectedMetaqualix, startDate, endDate]);

    const globalAverages = useMemo(() => {
        const avg: {[key: string]: string} = {};
        Object.keys(METRIC_CONFIG).forEach(key => {
            const result = calculateAllStats(filteredData, key);
            avg[key] = result.mean.toFixed(2);
        });
        return avg;
    }, [filteredData]);

    const monthlyData = useMemo(() => calculateMonthlyAverages(filteredData, Object.keys(METRIC_CONFIG)), [filteredData]);
    const shedDataSummary = useMemo(() => {
        const sheds = Array.from(new Set(filteredData.map(d => d.shed))).filter(Boolean);
        return sheds.map(shed => {
            const currentShedData = filteredData.filter(d => d.shed === shed);
            const stats: any = { shed, raw: currentShedData };
            Object.keys(METRIC_CONFIG).forEach(key => { stats[key] = calculateAllStats(currentShedData, key); });
            return stats;
        });
    }, [filteredData]);

    const reportClientName = useMemo(() => {
        if (userProfile?.role === 'cliente' && userProfile.assignedClient) {
            return userProfile.assignedClient;
        }
        if (selectedClient !== 'Todos') {
            return selectedClient;
        }
        const uniqueClients = Array.from(new Set(filteredData.map(d => d.client).filter(Boolean) as string[]));
        if (uniqueClients.length === 0) return 'General';
        if (uniqueClients.length <= 3) return uniqueClients.join(', ');
        return `${uniqueClients.slice(0, 2).join(', ')} (+${uniqueClients.length - 2})`;
    }, [userProfile, selectedClient, filteredData]);

    const reportFarmName = useMemo(() => {
        if (selectedFarm !== 'Todos') return selectedFarm;
        const uniqueFarms = Array.from(new Set(filteredData.map(d => d.farm).filter(Boolean)));
        if (uniqueFarms.length === 1) return uniqueFarms[0];
        return 'Todas las granjas';
    }, [selectedFarm, filteredData]);

    const dataDateBounds = useMemo(() => {
        if (activeData.length === 0) return { min: '2020-01-01', max: '2030-12-31' };
        const dates = activeData.map(d => d.date.split('T')[0]).filter(Boolean).sort();
        return { min: dates[0] || '2020-01-01', max: dates[dates.length - 1] || '2030-12-31' };
    }, [activeData]);

    const hasActiveFilters =
        selectedFarm !== 'Todos' ||
        selectedShed !== 'Todos' ||
        selectedAge !== 'Todos' ||
        selectedBreed !== 'Todos' ||
        selectedClient !== 'Todos' ||
        selectedMetaqualix !== 'Todos' ||
        startDate !== dataDateBounds.min ||
        endDate !== dataDateBounds.max;

    const resetFilters = () => {
        setSelectedFarm('Todos');
        setSelectedShed('Todos');
        setSelectedAge('Todos');
        setSelectedBreed('Todos');
        setSelectedClient('Todos');
        setSelectedMetaqualix('Todos');
        setStartDate(dataDateBounds.min);
        setEndDate(dataDateBounds.max);
    };
    
    if (authChecking) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><Loader className="animate-spin text-blue-600" /></div>;
    if (!isAuthenticated) return <LoginScreen onLogin={handleLoginSubmit} hasUrl={!!googleSheetUrl} onSetUrl={handleUrlSave} />;

    const renderContent = () => {
        const smartFilterBar = (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-2 mb-4 text-slate-800 font-bold"><Activity size={18} className="text-blue-600"/><h3>Filtros Inteligentes (Cascada)</h3></div>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Granja</label><select value={selectedFarm} onChange={(e) => setSelectedFarm(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{FARMS.map(f => <option key={f} value={f}>{f}</option>)}</select></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Caseta</label><select value={selectedShed} onChange={(e) => setSelectedShed(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{SHEDS.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Edad</label><select value={selectedAge} onChange={(e) => setSelectedAge(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{AGES.map(a => <option key={a} value={a}>{a}</option>)}</select></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Estirpe</label><select value={selectedBreed} onChange={(e) => setSelectedBreed(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{BREEDS.map(b => <option key={b} value={b}>{b}</option>)}</select></div>
                    {userProfile?.role === 'admin' ? (
                        <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Cliente</label><select value={selectedClient} onChange={(e) => setSelectedClient(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{CLIENTS.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
                    ) : (
                        <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Cliente</label><div className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-500 font-medium truncate">{userProfile?.assignedClient}</div></div>
                    )}
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">No. Metaqualix</label><select value={selectedMetaqualix} onChange={(e) => setSelectedMetaqualix(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">{METAQUALIX.map(m => <option key={String(m)} value={String(m)}>{String(m)}</option>)}</select></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Desde</label><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" /></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Hasta</label><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" /></div>
                </div>
            </div>
        );

        if (activeTab === 'datasource' && userProfile?.role === 'admin') {
            return (
                <div className="flex-1 p-6 md:p-10 overflow-auto">
                    <div className="max-w-4xl mx-auto space-y-8">
                        <div><h2 className="text-3xl font-bold text-slate-800 tracking-tight">Gestión de Fuente de Datos</h2><p className="text-slate-500">Configura el origen de los registros de calidad</p></div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <button 
                                onClick={() => { setCurrentDataSource('live'); localStorage.setItem(DATA_SOURCE_PREF_KEY, 'live'); }}
                                className={`p-6 rounded-3xl border-2 transition-all text-left flex flex-col gap-4 ${currentDataSource === 'live' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                            >
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${currentDataSource === 'live' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                    <Monitor size={24} />
                                </div>
                                <div><p className="font-bold text-slate-800 text-lg">Conexión en Vivo</p><p className="text-sm text-slate-500">Sincronización automática con Google Sheets.</p></div>
                                {currentDataSource === 'live' && <div className="mt-auto flex items-center gap-2 text-blue-600 font-bold text-xs uppercase tracking-widest"><CheckCircle size={14}/> Activo</div>}
                            </button>
                            <button 
                                onClick={() => { setCurrentDataSource('local'); localStorage.setItem(DATA_SOURCE_PREF_KEY, 'local'); }}
                                className={`p-6 rounded-3xl border-2 transition-all text-left flex flex-col gap-4 ${currentDataSource === 'local' ? 'border-green-600 bg-green-50/50' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                            >
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${currentDataSource === 'local' ? 'bg-green-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                    <FileSpreadsheet size={24} />
                                </div>
                                <div><p className="font-bold text-slate-800 text-lg">Carga Local (CSV/Excel)</p><p className="text-sm text-slate-500">Ideal para análisis de archivos históricos.</p></div>
                                {currentDataSource === 'local' && <div className="mt-auto flex items-center gap-2 text-green-600 font-bold text-xs uppercase tracking-widest"><CheckCircle size={14}/> Activo</div>}
                            </button>
                        </div>

                        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
                            {currentDataSource === 'live' ? (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3"><UploadCloud className="text-blue-600" /><h3 className="font-bold text-xl text-slate-800">Parámetros de Google Sheets</h3></div>
                                    <div className="space-y-4">
                                        <div><label className="block text-xs font-bold text-slate-400 uppercase mb-2">Endpoint de Google Apps Script</label><input type="url" value={googleSheetUrl || ''} onChange={(e) => setGoogleSheetUrl(e.target.value)} className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="https://script.google.com/macros/s/..." /></div>
                                        <div className="flex gap-3 pt-4"><button onClick={() => { if(googleSheetUrl) handleUrlSave(googleSheetUrl); if(credentials && googleSheetUrl) fetchDataFromSheet(googleSheetUrl, credentials); }} disabled={isLoadingData} className="flex-1 bg-blue-600 text-white font-bold py-4 rounded-2xl hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-100">{isLoadingData ? <Loader className="animate-spin" size={20}/> : 'Actualizar y Sincronizar'}</button></div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3"><FileUp className="text-green-600" /><h3 className="font-bold text-xl text-slate-800">Cargar Archivo de Datos</h3></div>
                                    <FileUploader onFileSelect={handleFileSelect} currentFileName={localFileName} onClear={clearLocalData} isLoading={isLoadingData} />
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            );
        }

        if (isLoadingData) {
            return <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
                <Loader className="animate-spin text-blue-600 mb-4" size={32}/>
                <p className="font-medium">Procesando registros...</p>
                <p className="text-xs">Sincronizando con {currentDataSource === 'live' ? 'la nube' : 'archivo local'}.</p>
            </div>;
        }

        return (
            <main className="flex-1 p-6 md:p-10 overflow-auto">
                {activeTab === 'report' && (
                    <div className="space-y-8 max-w-7xl mx-auto">
                        <header className="flex justify-between items-center mb-6">
                            <div><h2 className="text-3xl font-bold text-slate-800 tracking-tight">Reporte de Calidad de Huevo</h2><p className="text-slate-500 text-sm">Análisis detallado para la gestión de calidad</p></div>
                            <button onClick={handleDownloadPDF} disabled={isExporting} className="flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-white px-6 py-3 rounded-xl text-sm font-bold shadow-xl transition-all disabled:opacity-50">{isExporting ? <Loader className="animate-spin" size={18} /> : <Download size={18} />}{isExporting ? 'Generando Archivo...' : 'Exportar Reporte Completo'}</button>
                        </header>
                        <div className="bg-white p-10 rounded-3xl shadow-2xl border border-slate-100" id="report-container">
                            <div id="report-header">
                                <div className="flex justify-between items-start border-b border-slate-200 pb-6 mb-5">
                                    <div className="flex items-center gap-5"><div className="p-3.5 bg-slate-50 rounded-2xl shadow-inner"><EggMonitorLogo size={54} /></div><div><h1 className="text-3xl font-extrabold text-slate-900">Reporte de Calidad de Huevo</h1><div className="flex items-center gap-3 mt-1.5"><p className="text-slate-500 font-medium text-sm">Emisión: {new Date().toLocaleDateString()}</p><span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span><p className="text-blue-600 font-bold uppercase tracking-wider text-xs">Análisis de Producción</p></div></div></div>
                                    <div className="text-right space-y-1"><p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Datos del Reporte</p><p className="text-lg font-extrabold text-slate-900">Cliente: {reportClientName}</p><p className="text-sm font-semibold text-slate-600">{reportFarmName}{selectedMetaqualix !== 'Todos' && ` • MQX: ${selectedMetaqualix}`}</p><div className="inline-block mt-2 px-3 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-lg border border-green-100">{filteredData.length} Muestras Verificadas</div></div>
                                </div>
                                <div className="flex justify-center mb-6 border-b border-slate-50 pb-4"><h2 className="text-3xl font-extrabold tracking-tight select-none pointer-events-none"><span className="text-cyan-500">Egg</span><span className="text-yellow-400">Monitor</span></h2></div>
                            </div>
                            <div className="space-y-16 mb-16">
                                {shedDataSummary.map((item, index) => (
                                    <div key={`shed-report-${index}`} data-pdf-shed="true" className="group bg-white pb-2">
                                        <div className="flex items-center gap-4 mb-8"><div><h3 className="text-2xl font-bold text-slate-900">Análisis Caseta {item.shed}</h3><p className="text-sm text-slate-500 font-medium">Evaluación individual de parámetros de calidad</p></div><div className="ml-auto h-[1px] flex-grow bg-slate-100 max-w-[400px]"></div></div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6 mb-8">{Object.keys(METRIC_CONFIG).map(key => (<GaugeChart key={`shed-${item.shed}-${key}`} metricKey={key} value={item[key].mean} standards={QUALITY_STANDARDS} metricConfig={METRIC_CONFIG} />))}</div>
                                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                                            <table className="w-full text-sm text-left">
                                                <thead><tr className="bg-slate-50 border-b border-slate-200"><th className="px-6 py-4 font-bold text-slate-700">Métrica de Calidad</th><th className="px-6 py-4 font-bold text-slate-700 text-center">Mínimo</th><th className="px-6 py-4 font-bold text-slate-700 text-center">Promedio</th><th className="px-6 py-4 font-bold text-slate-700 text-center">Máximo</th><th className="px-6 py-4 font-bold text-slate-700 text-center">Desv. Est.</th></tr></thead>
                                                <tbody className="divide-y divide-slate-100">{Object.keys(METRIC_CONFIG).map(key => (<tr key={`row-${item.shed}-${key}`} className="hover:bg-slate-50/50 transition-colors"><td className="px-6 py-4"><div className="flex items-center gap-3"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: METRIC_CONFIG[key].color }}></div><span className="font-semibold text-slate-800">{METRIC_CONFIG[key].name}</span><span className="text-[10px] text-slate-400 font-normal uppercase">({METRIC_CONFIG[key].unit})</span></div></td><td className="px-6 py-4 text-center text-slate-600 font-medium">{item[key].min.toFixed(2)}</td><td className="px-6 py-4 text-center"><span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold">{item[key].mean.toFixed(2)}</span></td><td className="px-6 py-4 text-center text-slate-600 font-medium">{item[key].max.toFixed(2)}</td><td className="px-6 py-4 text-center text-slate-400 font-mono text-xs">{item[key].std.toFixed(2)}</td></tr>))}</tbody>
                                            </table>
                                        </div>
                                        <ReportShedInterpretation
                                            shedName={item.shed}
                                            shedData={item.raw}
                                            metricConfig={METRIC_CONFIG}
                                            qualityStandards={QUALITY_STANDARDS}
                                        />
                                    </div>
                                ))}
                            </div>
                            <div id="report-comparative" className="mb-12 pt-8 border-t border-slate-200 bg-white">
                                <div className="flex items-center gap-3 mb-8 border-l-4 border-blue-600 pl-4"><LayoutDashboard className="text-blue-600" /><h2 className="text-2xl font-bold text-slate-800">Comparativa Global entre Casetas</h2></div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">{Object.keys(METRIC_CONFIG).map(key => (<div key={`comp-${key}`} className="bg-slate-50/50 p-6 rounded-2xl border border-slate-100"><h3 className="text-sm font-bold text-slate-600 mb-4 flex justify-between items-center">{METRIC_CONFIG[key].name} ({METRIC_CONFIG[key].unit})<span className="text-[10px] text-slate-400 font-normal">Comparativo Promedios</span></h3><div className="h-[200px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={shedDataSummary.map(s => ({ name: s.shed, val: s[key].mean }))}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="name" tick={{fontSize: 10}} stroke="#94a3b8" /><YAxis tick={{fontSize: 10}} stroke="#94a3b8" domain={['auto', 'auto']} /><Tooltip cursor={{fill: '#f1f5f9'}} contentStyle={{borderRadius: '12px', border: 'none'}} /><Bar dataKey="val" name="Promedio" radius={[6, 6, 0, 0]}>{shedDataSummary.map((entry, index) => (<Cell key={`cell-${index}`} fill={METRIC_CONFIG[key].color} />))}</Bar></BarChart></ResponsiveContainer></div></div>))}</div>
                            </div>
                            <div id="report-footer" className="pt-8 border-t border-slate-200 space-y-5">
                                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 leading-relaxed space-y-1.5">
                                    <p className="font-bold text-slate-800">
                                        Nota sobre valores de referencia generales
                                    </p>
                                    <p>
                                        Este reporte emplea un rango general único para todas las casetas; sin embargo, los valores esperados pueden variar según la <strong className="text-slate-700">edad de la gallina, estirpe genética y estándar comercial</strong>:
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 pt-1">
                                        <p><strong className="text-slate-700">Peso Huevo:</strong> Óptimo 65–80 g · Aceptable 52–65 g <span className="text-slate-500">(56–64 g esperado en aves jóvenes o inicio/pico de postura)</span>.</p>
                                        <p><strong className="text-slate-700">Espesor:</strong> Óptimo 0.38–0.45 mm · Aceptable 0.30–0.38 mm.</p>
                                        <p><strong className="text-slate-700">Color Yema:</strong> Óptimo 10.5–13 · Aceptable 7.5–10.5 <span className="text-slate-500">(según pigmentación requerida por el cliente)</span>.</p>
                                        <p><strong className="text-slate-700">Unid. Haugh:</strong> Óptimo 90–110 HU · Aceptable 65–90 HU <span className="text-slate-500">(72–85 HU es excelente calidad comercial en aves de mediana/avanzada edad)</span>.</p>
                                    </div>
                                </div>
                                <div className="flex justify-between items-center text-slate-400 text-[10px] font-bold uppercase tracking-widest">
                                    <p>© {new Date().getFullYear()} EggMonitor AI System - Confidencial</p>
                                    <p>Generado por: Laboratorio</p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                {activeTab === 'dashboard' && (
                     <div className="space-y-8">
                        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div><h2 className="text-3xl font-bold text-slate-800 tracking-tight">Panel de Control</h2><p className="text-slate-500">Vista de {userProfile?.role === 'admin' ? 'Administrador' : userProfile?.assignedClient}</p></div>
                            <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl border border-slate-200 shadow-sm">
                                <span className={`w-2 h-2 rounded-full ${currentDataSource === 'live' ? 'bg-blue-500 animate-pulse' : 'bg-green-500'}`}></span>
                                <span className="text-xs font-bold text-slate-600 uppercase tracking-tighter">Fuente: {currentDataSource === 'live' ? 'Google Sheets' : 'Archivo CSV/Excel'}</span>
                            </div>
                        </header>
                        {smartFilterBar}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">{Object.keys(METRIC_CONFIG).map(key => (<MetricCard key={key} title={METRIC_CONFIG[key].name} value={globalAverages[key]} unit={METRIC_CONFIG[key].unit} icon={METRIC_CONFIG[key].icon} color={METRIC_CONFIG[key].color} data={filteredData} dataKey={key} onZoom={() => setZoomedChart({ title: METRIC_CONFIG[key].name, data: filteredData, dataKey: key, color: METRIC_CONFIG[key].color, type: 'line' })} />))}</div>
                        
                        <div className="pt-10 border-t border-slate-200 mt-10">
                            <div className="flex items-center gap-3 mb-6">
                                <BarChart2 className="text-blue-600" size={24} />
                                <h3 className="text-2xl font-bold text-slate-800 tracking-tight">Histogramas de Distribución</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {Object.keys(METRIC_CONFIG).map(key => (<DashboardChart key={`hist-${key}`} title={`Distribución: ${METRIC_CONFIG[key].name}`} data={filteredData} dataKey={key} color={METRIC_CONFIG[key].color} chartId={`hist-chart-${key}`} onDownload={() => {}} scriptsReady={true} type="histogram" onZoom={() => setZoomedChart({ title: `Distribución: ${METRIC_CONFIG[key].name}`, data: filteredData, dataKey: key, color: METRIC_CONFIG[key].color, type: 'histogram', xAxisKey: 'rangeLabel' })} metricConfig={METRIC_CONFIG} />))}
                            </div>
                        </div>
                    </div>
                )}
                {activeTab === 'monthly-averages' && ( <div className="space-y-8"><header><h2 className="text-3xl font-bold text-slate-800 tracking-tight">Promedios Mensuales</h2></header><div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{Object.keys(METRIC_CONFIG).map(key => (<DashboardChart key={`monthly-${key}`} title={`Mensual: ${METRIC_CONFIG[key].name}`} data={monthlyData} dataKey={key} color={METRIC_CONFIG[key].color} chartId={`monthly-chart-${key}`} onDownload={() => {}} scriptsReady={true} onZoom={() => setZoomedChart({ title: `Promedio Mensual: ${METRIC_CONFIG[key].name}`, data: monthlyData, dataKey: key, color: METRIC_CONFIG[key].color, type: 'line' })} metricConfig={METRIC_CONFIG} />))}</div></div> )}
                {activeTab === 'summary' && (
                    <DataSummaryView
                        data={filteredData}
                        metricConfig={METRIC_CONFIG}
                        qualityStandards={QUALITY_STANDARDS}
                    />
                )}
                {activeTab === 'correlations' && (
                    <CorrelationAnalysis
                        data={filteredData}
                        metricConfig={METRIC_CONFIG}
                        filterBar={smartFilterBar}
                        hasActiveFilters={hasActiveFilters}
                        onResetFilters={resetFilters}
                    />
                )}
            </main>
        );
    };

    return (
        <div className="flex flex-col md:flex-row min-h-screen bg-slate-50">
            <aside className="w-full md:w-64 bg-white border-r border-slate-200 p-6 flex flex-col">
                <div className="flex items-center gap-3 mb-8 px-2"><EggMonitorLogo size={40} /><h1 className="text-xl font-bold text-slate-900 leading-tight">EggMonitor <span className="text-blue-600 block text-xs">AI ANALYTICS</span></h1></div>
                <div className="mb-6 px-4 py-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3"><div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600"><UserCircle size={20} /></div><div className="overflow-hidden"><p className="text-xs font-bold text-slate-800 truncate">{userProfile?.user}</p><p className="text-[10px] text-slate-500 truncate uppercase tracking-wider">{userProfile?.role === 'admin' ? 'Administrador' : 'Cliente'}</p></div></div>
                <nav className="flex-grow space-y-1">
                    <SidebarItem icon={Activity} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
                    <SidebarItem icon={TrendingUp} label="Promedios Mensuales" active={activeTab === 'monthly-averages'} onClick={() => setActiveTab('monthly-averages')} />
                    <SidebarItem icon={FileText} label="Resumen de Datos" active={activeTab === 'summary'} onClick={() => setActiveTab('summary')} />
                    <SidebarItem icon={ScatterChartIcon} label="Correlaciones" active={activeTab === 'correlations'} onClick={() => setActiveTab('correlations')} />
                    <SidebarItem icon={ClipboardList} label="Reporte de Calidad" active={activeTab === 'report'} onClick={() => setActiveTab('report')} />
                    {userProfile?.role === 'admin' && (<div className="pt-4 mt-4 border-t border-slate-100"><SidebarItem icon={Database} label="Fuente de Datos" active={activeTab === 'datasource'} onClick={() => setActiveTab('datasource')} /></div>)}
                </nav>
                <div className="pt-6 border-t border-slate-100"><SidebarLogout onClick={handleLogout} /></div>
            </aside>
            {renderContent()}
            {zoomedChart && <ChartModal chartConfig={zoomedChart} onClose={() => setZoomedChart(null)} metricConfig={METRIC_CONFIG} />}
        </div>
    );
}
