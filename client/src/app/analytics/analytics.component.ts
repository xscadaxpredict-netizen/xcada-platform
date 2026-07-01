import { Component, OnInit, OnDestroy, ViewChild, ElementRef, ChangeDetectorRef } from '@angular/core';
import { InfluxExplorerService, InfluxConnection, QueryOptions } from './analytics.service';

declare const uPlot: any;

@Component({
  selector: 'app-analytics',
  templateUrl: './analytics.component.html',
  styleUrls: ['./analytics.component.css']
})
export class AnalyticsDashboardComponent implements OnInit, OnDestroy {

  @ViewChild('chartContainer', { static: false }) chartContainer: ElementRef;

  // ── Connection ──────────────────────────────────────────────────────────
  showConnectionForm = false;
  isConnected = false;
  isTesting = false;
  connectionError = '';
  editConn: InfluxConnection = { url: '', token: '', org: '', bucket: '' };

  // ── Schema ──────────────────────────────────────────────────────────────
  measurements: string[] = [];
  selectedMeasurements: string[] = [];
  groups: string[] = [];
  selectedGroups: string[] = [];
  tags: string[] = [];
  selectedTags: string[] = [];

  // Detected schema keys
  groupKey = 'group';
  tagKey = 'tag';

  // ── View state ──────────────────────────────────────────────────────────
  chartType = 'graph';
  isLoading = false;
  hasData = false;
  errorMsg = '';

  // ── Time range ──────────────────────────────────────────────────────────
  timePresets = [
    { label: 'Past 1h',  ms: 1 * 60 * 60 * 1000 },
    { label: 'Past 6h',  ms: 6 * 60 * 60 * 1000 },
    { label: 'Past 24h', ms: 24 * 60 * 60 * 1000 },
    { label: 'Past 7d',  ms: 7 * 24 * 60 * 60 * 1000 },
    { label: 'Past 30d', ms: 30 * 24 * 60 * 60 * 1000 },
  ];
  selectedPreset: any = this.timePresets[2];
  isCustomRange = false;
  customFrom = '';
  customTo   = '';

  // ── Aggregation options ─────────────────────────────────────────────────
  aggregationWindows = [
    { label: 'Auto',   value: 'auto' },
    { label: 'Raw (No Agg)', value: 'raw' },
    { label: '1 min',  value: '1m'  },
    { label: '5 min',  value: '5m'  },
    { label: '10 min', value: '10m' },
    { label: '30 min', value: '30m' },
    { label: '1 hour', value: '1h'  },
    { label: '3 hours', value: '3h' },
    { label: '6 hours', value: '6h' },
    { label: '12 hours', value: '12h' },
    { label: '1 day',  value: '1d'  },
  ];
  aggregationFns = [
    { label: 'Mean',  value: 'mean' },
    { label: 'Max',   value: 'max'  },
    { label: 'Min',   value: 'min'  },
    { label: 'Last',  value: 'last' },
    { label: 'Sum',   value: 'sum'  },
  ];
  selectedWindow = 'auto';
  selectedFn     = 'mean';
  rawRowLimit    = 10000;

  // result meta (from backend)
  resultMeta: { windowEvery: string; totalPoints: number; rawMode: boolean } = null;
  currentRawOffset = 0;
  canLoadMore = false;
  currentRawData: any = {};

  // ── Chart state ─────────────────────────────────────────────────────────
  private uplotInstance: any = null;
  private chartData: any[][] = null;
  tableData: any[] = [];
  displayedColumns: string[] = ['time'];
  stats: any = {};

  readonly SERIES_COLORS = [
    '#00a3ff', '#3cb44b', '#ffe119', '#f58231',
    '#911eb4', '#46f0f0', '#f032e6', '#e6194b',
    '#ff6b6b', '#a05195', '#2f9e44', '#f3b700'
  ];

  constructor(
    private explorerService: InfluxExplorerService,
    private cdr: ChangeDetectorRef
  ) {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    this.customTo   = this._toDatetimeLocal(now);
    this.customFrom = this._toDatetimeLocal(dayAgo);
  }

  ngOnInit(): void {
    if (this.explorerService.connection) {
      this.editConn = { ...this.explorerService.connection };
      this._verifyAndLoad();
    } else {
      this.showConnectionForm = true;
    }
  }

  ngOnDestroy(): void { this._destroyChart(); }

  // ── Connection ──────────────────────────────────────────────────────────
  testConnection() {
    this.isTesting = true;
    this.connectionError = '';
    this.explorerService.testConnection(this.editConn).subscribe(
      result => {
        this.isTesting = false;
        this.explorerService.saveConnection(this.editConn);
        this.isConnected = true;
        this.showConnectionForm = false;
        this.measurements = result.measurements || [];
        if (this.measurements.length > 0) this.toggleMeasurement(this.measurements[0]);
      },
      err => {
        this.isTesting = false;
        this.connectionError = err?.error?.message || 'Connection failed. Check URL, token, org, and bucket.';
      }
    );
  }

  disconnectAndReconfigure() {
    this.explorerService.clearConnection();
    this._resetState();
    this.showConnectionForm = true;
    this.connectionError = '';
  }

  private _verifyAndLoad() {
    this.explorerService.getMeasurements().subscribe(
      data => {
        this.isConnected = true;
        this.showConnectionForm = false;
        this.measurements = data || [];
        if (this.measurements.length > 0) this.toggleMeasurement(this.measurements[0]);
      },
      () => { this.isConnected = false; this.showConnectionForm = true; this.connectionError = 'Saved connection failed. Please re-enter credentials.'; }
    );
  }

  private _resetState() {
    this.isConnected = false;
    this.measurements = []; this.groups = []; this.tags = [];
    this.selectedMeasurements = []; this.selectedGroups = []; this.selectedTags = [];
    this.hasData = false; this.chartData = null; this.resultMeta = null;
    this.groupKey = 'group'; this.tagKey = 'tag';
    this._destroyChart();
  }

  // ── Schema navigation ───────────────────────────────────────────────────
  toggleMeasurement(m: string) {
    const idx = this.selectedMeasurements.indexOf(m);
    if (idx > -1) this.selectedMeasurements.splice(idx, 1);
    else this.selectedMeasurements.push(m);

    this.groups = []; this.selectedGroups = [];
    this.tags = []; this.selectedTags = [];

    if (this.selectedMeasurements.length === 0) return;

    // Use the first measurement to detect the schema layout
    const refMeas = this.selectedMeasurements[0];

    // 1. Detect schema keys first
    this.explorerService.getSchema(refMeas).subscribe(
      schema => {
        this.groupKey = schema?.groupKey || 'group';
        this.tagKey = schema?.tagKey || 'tag';

        // 2. Fetch groups using detected groupKey for ALL selected measurements
        this.explorerService.getGroups(this.selectedMeasurements, this.groupKey).subscribe(
          data => { this.groups = (data as any)?.groups || data || []; },
          () => { this.groups = []; }
        );
      },
      () => {
        // Fallback
        this.groupKey = 'group'; this.tagKey = 'tag';
        this.explorerService.getGroups(this.selectedMeasurements, 'group').subscribe(
          data => { this.groups = (data as any)?.groups || data || []; },
          () => { this.groups = []; }
        );
      }
    );
  }

  toggleGroup(g: string) {
    const idx = this.selectedGroups.indexOf(g);
    if (idx > -1) this.selectedGroups.splice(idx, 1);
    else this.selectedGroups.push(g);
    this.tags = []; this.selectedTags = [];
    if (this.selectedGroups.length === 0) return;
    this.explorerService.getTags(this.selectedMeasurements, this.groupKey, this.tagKey, this.selectedGroups).subscribe(
      data => { this.tags = data || []; this.selectedTags = this.selectedTags.filter(t => this.tags.includes(t)); },
      () => { this.tags = []; }
    );
  }

  toggleTag(tag: string) {
    const idx = this.selectedTags.indexOf(tag);
    if (idx > -1) this.selectedTags.splice(idx, 1);
    else this.selectedTags.push(tag);
  }

  // ── Time range ──────────────────────────────────────────────────────────
  selectPreset(p: any) { this.selectedPreset = p; this.isCustomRange = false; }
  selectCustom()       { this.selectedPreset = null; this.isCustomRange = true; }

  private _getTimeRange(): { from: number; to: number } {
    if (this.isCustomRange) {
      return { from: new Date(this.customFrom).getTime(), to: new Date(this.customTo).getTime() };
    }
    const to = Date.now();
    return { from: to - this.selectedPreset.ms, to };
  }

  // ── Tab switching ───────────────────────────────────────────────────────
  switchView(type: string) {
    this.chartType = type;
    if (type === 'graph' && this.chartData) setTimeout(() => this._renderChart(), 100);
  }

  // ── Submit ──────────────────────────────────────────────────────────────
  submit() {
    if (this.selectedMeasurements.length === 0 || this.selectedTags.length === 0) return;
    this.isLoading = true;
    this.errorMsg = '';
    this.resultMeta = null;
    this.currentRawOffset = 0;
    this.canLoadMore = false;
    this.currentRawData = {};

    const { from, to } = this._getTimeRange();

    this.explorerService.queryData(
      this.selectedMeasurements,
      this.selectedGroups,
      this.selectedTags,
      this.groupKey,
      this.tagKey,
      from,
      to,
      { every: this.selectedWindow, fn: this.selectedFn, rowLimit: this.rawRowLimit, offset: this.currentRawOffset }
    ).subscribe(
      resp => {
        this.isLoading = false;
        const data = resp.data || resp;  // handle both shaped & legacy response
        this.currentRawData = data;
        this.resultMeta = resp.meta || null;
        this.canLoadMore = this.selectedWindow === 'raw' && resp.meta?.totalPoints > 0;
        
        this._buildChartData(data);
        this._processTableData(data);
        this._computeStats(data);
        this.displayedColumns = ['time', ...this.selectedTags];
        this.hasData = true;
        this.cdr.detectChanges();
        if (this.chartType === 'graph') setTimeout(() => this._renderChart(), 100);
      },
      err => {
        this.isLoading = false;
        this.errorMsg = err?.error?.message || 'Query failed. Please check your selection.';
        console.error('Query failed', err);
      }
    );
  }

  loadMoreRaw() {
    if (this.selectedWindow !== 'raw') return;
    this.isLoading = true;
    this.currentRawOffset += this.rawRowLimit;
    const { from, to } = this._getTimeRange();

    this.explorerService.queryData(
      this.selectedMeasurements,
      this.selectedGroups,
      this.selectedTags,
      this.groupKey,
      this.tagKey,
      from,
      to,
      { every: this.selectedWindow, fn: this.selectedFn, rowLimit: this.rawRowLimit, offset: this.currentRawOffset }
    ).subscribe(
      resp => {
        this.isLoading = false;
        const newData = resp.data || resp;
        this.resultMeta = resp.meta || null;
        
        // Merge
        let addedPoints = 0;
        Object.keys(newData).forEach(tag => {
          if (!this.currentRawData[tag]) this.currentRawData[tag] = [];
          this.currentRawData[tag].push(...newData[tag]);
          addedPoints += newData[tag].length;
        });

        this.canLoadMore = addedPoints > 0;

        this._buildChartData(this.currentRawData);
        this._processTableData(this.currentRawData);
        this._computeStats(this.currentRawData);
        this.cdr.detectChanges();
        if (this.chartType === 'graph') setTimeout(() => this._renderChart(), 100);
      },
      err => {
        this.isLoading = false;
        this.errorMsg = err?.error?.message || 'Load more failed.';
        this.currentRawOffset -= this.rawRowLimit; // Revert offset
      }
    );
  }

  // ── Chart (raw uPlot) ───────────────────────────────────────────────────
  private _buildChartData(data: any) {
    const xmap: Record<number, Record<string, number>> = {};
    const tsSet = new Set<number>();
    this.selectedTags.forEach(tag => {
      (data[tag] || []).forEach((pt: any) => {
        const tSec = Math.floor(pt.dt / 1000);
        tsSet.add(tSec);
        if (!xmap[tSec]) xmap[tSec] = {};
        xmap[tSec][tag] = pt.value;
      });
    });
    const sortedTs = Array.from(tsSet).sort((a, b) => a - b);
    const result: any[] = [sortedTs];
    this.selectedTags.forEach(tag => {
      result.push(sortedTs.map(t => xmap[t]?.[tag] !== undefined ? xmap[t][tag] : null));
    });
    this.chartData = result;
  }

  private _renderChart() {
    const el: HTMLElement = this.chartContainer?.nativeElement;
    if (!el || !this.chartData) return;
    this._destroyChart();
    el.innerHTML = '';

    const w = el.clientWidth  || 800;
    const h = el.clientHeight || 400;

    const fmtDate = uPlot.fmtDate('{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}');
    const series: any[] = [
      { value: (_s: any, v: number) => v ? fmtDate(new Date(v * 1000)) : '--' },
      ...this.selectedTags.map((tag, i) => ({
        label: tag,
        stroke: this.SERIES_COLORS[i % this.SERIES_COLORS.length],
        width:  2,
        spanGaps: true
      }))
    ];
    const tooltipPlugin = (tags: string[], seriesColors: string[]) => {
      let tooltip: HTMLElement;
      return {
        hooks: {
          init: (u: any) => {
            tooltip = document.createElement("div");
            tooltip.style.display = "none";
            tooltip.style.position = "absolute";
            tooltip.style.background = "rgba(30, 30, 30, 0.9)";
            tooltip.style.color = "#eee";
            tooltip.style.padding = "8px 12px";
            tooltip.style.borderRadius = "4px";
            tooltip.style.pointerEvents = "none";
            tooltip.style.zIndex = "100";
            tooltip.style.fontFamily = "monospace";
            tooltip.style.fontSize = "12px";
            tooltip.style.boxShadow = "0 4px 10px rgba(0,0,0,0.5)";
            tooltip.style.border = "1px solid #444";
            u.root.querySelector(".u-over").appendChild(tooltip);
          },
          setCursor: (u: any) => {
            const { left, top, idx } = u.cursor;
            if (idx === null || left < 0 || top < 0) {
              tooltip.style.display = "none";
              return;
            }

            const dataTime = u.data[0][idx];
            if (dataTime == null) return;
            const dateStr = new Date(dataTime * 1000).toLocaleString();

            let html = `<div style="margin-bottom:6px; border-bottom:1px solid #555; padding-bottom:4px; font-weight:bold">${dateStr}</div>`;
            html += `<table style="width:100%; border-collapse:collapse;">`;
            html += `<tr><th style="text-align:left; padding-right:20px; color:#999; font-weight:normal; border-bottom:1px solid #444">Tag</th><th style="text-align:right; color:#999; font-weight:normal; border-bottom:1px solid #444">Value</th></tr>`;

            let hasData = false;
            tags.forEach((tag, i) => {
              const val = u.data[i + 1][idx];
              if (val != null) {
                hasData = true;
                const color = seriesColors[i % seriesColors.length];
                html += `<tr>
                    <td style="color:${color}; padding-right:20px; padding-top:4px">${tag}</td>
                    <td style="text-align:right; padding-top:4px; font-weight:bold">${val}</td>
                </tr>`;
              }
            });
            html += `</table>`;

            if (!hasData) {
              tooltip.style.display = "none";
              return;
            }

            tooltip.innerHTML = html;
            tooltip.style.display = "block";

            const over = u.root.querySelector(".u-over");
            const overRect = over.getBoundingClientRect();

            // Measure tooltip size
            const ttRect = tooltip.getBoundingClientRect();
            let ttLeft = left + 20;
            let ttTop = top + 20;

            if (ttLeft + ttRect.width > overRect.width) {
              ttLeft = left - ttRect.width - 20;
            }
            if (ttTop + ttRect.height > overRect.height) {
              ttTop = top - ttRect.height - 20;
            }

            tooltip.style.left = ttLeft + "px";
            tooltip.style.top = ttTop + "px";
          },
          destroy: (u: any) => {
            if (tooltip && tooltip.parentNode) {
              tooltip.parentNode.removeChild(tooltip);
            }
          }
        }
      };
    };

    const opts: any = {
      title: '',
      width: w,
      height: h - 4,
      series,
      axes: [
        { stroke: '#8e91a1', ticks: { stroke: '#252530' }, grid: { stroke: '#252530', width: 1 } },
        { stroke: '#8e91a1', ticks: { stroke: '#252530' }, grid: { stroke: '#252530', width: 1 } }
      ],
      cursor: { drag: { x: true, y: false } },
      legend: { show: false },
      plugins: [ tooltipPlugin(this.selectedTags, this.SERIES_COLORS) ]
    };
    try { this.uplotInstance = new uPlot(opts, this.chartData, el); }
    catch (e) { console.error('uPlot render error', e); }
  }

  private _destroyChart() {
    if (this.uplotInstance) { try { this.uplotInstance.destroy(); } catch { } this.uplotInstance = null; }
  }

  // ── Table & Stats ───────────────────────────────────────────────────────
  private _processTableData(data: any) {
    const xmap: any = {}; const tsSet = new Set<number>();
    this.selectedTags.forEach(tag => {
      (data[tag] || []).forEach((pt: any) => {
        tsSet.add(pt.dt);
        if (!xmap[pt.dt]) xmap[pt.dt] = { time: new Date(pt.dt).toLocaleString() };
        xmap[pt.dt][tag] = pt.value;
      });
    });
    this.tableData = Array.from(tsSet).sort((a, b) => b - a).map(t => xmap[t]);
  }

  private _computeStats(data: any) {
    this.stats = {};
    this.selectedTags.forEach(tag => {
      const vals: number[] = (data[tag] || []).map((p: any) => p.value).filter((v: any) => v !== null && !isNaN(v));
      if (vals.length > 0) {
        this.stats[tag] = {
          min:  Math.min(...vals),
          max:  Math.max(...vals),
          avg:  vals.reduce((a, b) => a + b, 0) / vals.length,
          last: vals[vals.length - 1],
          count: vals.length
        };
      }
    });
  }

  exportCSV() {
    let csv = ['Time', ...this.selectedTags].join(',') + '\n';
    this.tableData.forEach(row => {
      csv += `"${row.time}",` + this.selectedTags.map(t => row[t] !== undefined ? row[t] : '').join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'explorer.csv'; a.click();
    window.URL.revokeObjectURL(url);
  }

  private _toDatetimeLocal(d: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
