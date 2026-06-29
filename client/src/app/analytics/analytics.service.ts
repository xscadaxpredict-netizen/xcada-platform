import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

const STORAGE_KEY = 'xcada.influx-explorer.connection';

export interface InfluxConnection {
  url: string;
  token: string;
  org: string;
  bucket: string;
}

export interface QueryOptions {
  every: string;   // "auto" | "raw" | "1m" | "5m" | "10m" | "30m" | "1h" | "3h" | "6h" | "12h" | "1d"
  fn: string;      // "mean" | "max" | "min" | "last" | "sum"
  rowLimit?: number; // only used when every="raw"
  offset?: number;   // pagination offset for raw mode
}

@Injectable({ providedIn: 'root' })
export class InfluxExplorerService {

  private _connection: InfluxConnection = null;

  constructor(private http: HttpClient) {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { this._connection = JSON.parse(saved); } catch { }
    }
  }

  get connection(): InfluxConnection { return this._connection; }

  saveConnection(conn: InfluxConnection) {
    this._connection = conn;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conn));
  }

  clearConnection() {
    this._connection = null;
    localStorage.removeItem(STORAGE_KEY);
  }

  testConnection(conn: InfluxConnection): Observable<any> {
    return this.http.post('/api/influx-explorer/test', conn);
  }

  getMeasurements(): Observable<string[]> {
    return this.http.get<string[]>('/api/influx-explorer/measurements', { params: this._buildParams() });
  }

  getSchema(measurement: string): Observable<any> {
    return this.http.get<any>('/api/influx-explorer/schema', { params: this._buildParams({ measurement }) });
  }

  getGroups(measurements: string[], groupKey: string): Observable<string[]> {
    return this.http.get<string[]>('/api/influx-explorer/groups', { params: this._buildParams({ measurements: JSON.stringify(measurements), groupKey }) });
  }

  getTags(measurements: string[], groupKey: string, tagKey: string, groups: string[]): Observable<string[]> {
    return this.http.get<string[]>('/api/influx-explorer/tags', {
      params: this._buildParams({ measurements: JSON.stringify(measurements), groupKey, tagKey, groups: JSON.stringify(groups) })
    });
  }

  queryData(
    measurements: string[], groups: string[], tags: string[],
    groupKey: string, tagKey: string,
    from: number, to: number,
    opts: QueryOptions
  ): Observable<any> {
    return this.http.get<any>('/api/influx-explorer/query', {
      params: this._buildParams({
        measurements: JSON.stringify(measurements),
        groups: JSON.stringify(groups),
        tags: JSON.stringify(tags),
        groupKey,
        tagKey,
        from: from.toString(),
        to: to.toString(),
        every: opts.every,
        fn: opts.fn,
        rowLimit: (opts.rowLimit || 500).toString(),
        offset: (opts.offset || 0).toString()
      })
    });
  }

  private _buildParams(extra: Record<string, string> = {}): HttpParams {
    if (!this._connection) return new HttpParams();
    let p = new HttpParams()
      .set('url', this._connection.url)
      .set('token', this._connection.token)
      .set('org', this._connection.org)
      .set('bucket', this._connection.bucket);
    Object.entries(extra).forEach(([k, v]) => { p = p.set(k, v); });
    return p;
  }
}
