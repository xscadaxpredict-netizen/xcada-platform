/**
 * 'api/influx-explorer': Standalone InfluxDB Explorer API
 *
 * Schema: measurement=xpsystem.name, tag "group"=tag_group.name, tag "tag"=tag.name, field "value"
 *
 * Optimisation:
 *   - If `every` param is "auto"  → auto-calculate window to return ~400 pts per tag
 *   - If `every` param is a duration (e.g. "5m") → use aggregateWindow(every: X, fn: Y)
 *   - If `every` param is "raw"   → return raw data but hard-limited to `limit` rows per tag (default 500)
 */
'use strict';

var express = require('express');
var { InfluxDB } = require('@influxdata/influxdb-client');

// ── helpers ──────────────────────────────────────────────────────────────────

/** Pick a sensible aggregation window to yield ~targetPts points for a time range. */
function autoWindow(fromMs, toMs, targetPts) {
    const rangeMs = toMs - fromMs;
    const windowMs = rangeMs / (targetPts || 400);
    const intervals = [
        { ms: 60000,           label: '1m'  },
        { ms: 5 * 60000,       label: '5m'  },
        { ms: 10 * 60000,      label: '10m' },
        { ms: 30 * 60000,      label: '30m' },
        { ms: 3600000,         label: '1h'  },
        { ms: 3 * 3600000,     label: '3h'  },
        { ms: 6 * 3600000,     label: '6h'  },
        { ms: 12 * 3600000,    label: '12h' },
        { ms: 24 * 3600000,    label: '1d'  },
        { ms: 7 * 24 * 3600000, label: '7d' },
    ];
    for (const iv of intervals) {
        if (iv.ms >= windowMs) return iv.label;
    }
    return '7d';
}

module.exports = {
    init: function (_runtime, _secureFnc) {},
    app: function () {
        var explorerApp = express();

        // ─── Test connection ─────────────────────────────────────────────
        explorerApp.post('/api/influx-explorer/test', function (req, res) {
            try {
                const { url, token, org, bucket } = req.body;
                if (!url || !token || !org || !bucket) return res.status(400).json({ error: 'missing_params' });
                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);
                const query = `import "influxdata/influxdb/schema"\nschema.measurements(bucket: "${bucket}")`;
                const results = [];
                queryApi.queryRows(query, {
                    next(row, meta) { const o = meta.toObject(row); if (o._value) results.push(o._value); },
                    error(err) { res.status(500).json({ error: 'connection_failed', message: err.message || err.toString() }); },
                    complete() { res.json({ status: 'ok', measurements: results }); }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        // ─── List measurements ───────────────────────────────────────────
        explorerApp.get('/api/influx-explorer/measurements', function (req, res) {
            try {
                const { url, token, org, bucket } = req.query;
                if (!url || !token || !org || !bucket) return res.status(400).json({ error: 'missing_params' });
                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);
                const query = `import "influxdata/influxdb/schema"\nschema.measurements(bucket: "${bucket}")`;
                const results = [];
                queryApi.queryRows(query, {
                    next(row, meta) { const o = meta.toObject(row); if (o._value) results.push(o._value); },
                    error(err) { res.status(500).json({ error: 'query_failed', message: err.message || err.toString() }); },
                    complete() { res.json(results); }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        // ─── Detect Schema for Measurement ───────────────────────────────
        explorerApp.get('/api/influx-explorer/schema', function (req, res) {
            try {
                const { url, token, org, bucket, measurement } = req.query;
                if (!url || !token || !org || !bucket || !measurement) return res.status(400).json({ error: 'missing_params' });
                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);
                const query = `import "influxdata/influxdb/schema"\nschema.measurementTagKeys(bucket: "${bucket}", measurement: "${measurement}", start: -365d)`;
                const keys = [];
                queryApi.queryRows(query, {
                    next(row, meta) { const o = meta.toObject(row); if (o._value && !o._value.startsWith('_')) keys.push(o._value); },
                    error(err) { res.status(500).json({ error: 'query_failed', message: err.message || err.toString() }); },
                    complete() {
                        let groupKey = 'group';
                        let tagKey = 'tag';

                        if (keys.includes('device')) groupKey = 'device';
                        else if (keys.includes('group')) groupKey = 'group';
                        else if (keys.length > 0) groupKey = keys[0];

                        if (keys.includes('name')) tagKey = 'name';
                        else if (keys.includes('tag')) tagKey = 'tag';
                        else if (keys.includes('id')) tagKey = 'id';
                        else if (keys.length > 1) tagKey = keys.filter(k => k !== groupKey)[0] || tagKey;

                        res.json({ groupKey, tagKey, allKeys: keys });
                    }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        // ─── List groups ─────────────────────────────────────────────────
        explorerApp.get('/api/influx-explorer/groups', function (req, res) {
            try {
                const { url, token, org, bucket, measurements, groupKey } = req.query;
                if (!url || !token || !org || !bucket || !measurements) return res.status(400).json({ error: 'missing_params' });
                
                const measurementList = JSON.parse(measurements);
                if (measurementList.length === 0) return res.json({ groups: [], groupKey: groupKey || 'group' });
                
                const gKey = groupKey || 'group';
                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);
                
                const measFilter = measurementList.map(m => `r._measurement == "${m}"`).join(' or ');
                
                const query = `import "influxdata/influxdb/schema"
schema.tagValues(
    bucket: "${bucket}",
    tag: "${gKey}",
    predicate: (r) => ${measFilter},
    start: -365d
)`;
                const results = [];
                queryApi.queryRows(query, {
                    next(row, meta) { const o = meta.toObject(row); if (o._value) results.push(o._value); },
                    error(err) { res.status(500).json({ error: 'query_failed', message: err.message || err.toString() }); },
                    complete() { res.json(results); }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        // ─── List tags for selected groups ───────────────────────────────
        explorerApp.get('/api/influx-explorer/tags', function (req, res) {
            try {
                const { url, token, org, bucket, measurements, groups, groupKey, tagKey } = req.query;
                if (!url || !token || !org || !bucket || !measurements) return res.status(400).json({ error: 'missing_params' });
                
                const measurementList = JSON.parse(measurements);
                if (measurementList.length === 0) return res.json([]);
                
                const groupList = groups ? JSON.parse(groups) : [];
                const gKey = groupKey || 'group';
                const tKey = tagKey || 'tag';
                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);

                const measFilter = measurementList.map(m => `r._measurement == "${m}"`).join(' or ');
                let predicate = `(${measFilter})`;
                if (groupList.length > 0) {
                    predicate += ` and (${groupList.map(g => `r["${gKey}"] == "${g}"`).join(' or ')})`;
                }
                const query = `import "influxdata/influxdb/schema"
schema.tagValues(bucket: "${bucket}", tag: "${tKey}", predicate: (r) => ${predicate}, start: -365d)`;
                const results = [];
                queryApi.queryRows(query, {
                    next(row, meta) { const o = meta.toObject(row); if (o._value) results.push(o._value); },
                    error(err) { res.status(500).json({ error: 'query_failed', message: err.message || err.toString() }); },
                    complete() { res.json(results); }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        // ─── Query time-series data (with aggregation support) ───────────
        explorerApp.get('/api/influx-explorer/query', function (req, res) {
            try {
                const {
                    url, token, org, bucket,
                    measurements, groups, tags,
                    groupKey, tagKey,
                    from, to,
                    every,          // "auto" | "raw" | "1m" | "5m" | "10m" | "30m" | "1h" | ...
                    fn,             // "mean" | "max" | "min" | "last" | "sum"
                    rowLimit,       // only for "raw" mode (default 500)
                    offset          // pagination offset for raw mode
                } = req.query;

                if (!url || !token || !org || !bucket || !measurements || !tags || !from || !to) {
                    return res.status(400).json({ error: 'missing_params' });
                }

                const measurementList = JSON.parse(measurements);
                if (measurementList.length === 0) return res.json({ data: {}, meta: { totalPoints: 0 }});

                const tagList   = JSON.parse(tags);
                const groupList = groups ? JSON.parse(groups) : [];
                const gKey      = groupKey || 'group';
                const tKey      = tagKey || 'tag';
                const fromMs    = parseInt(from);
                const toMs      = parseInt(to);
                const fromDate  = new Date(fromMs);
                const toDate    = new Date(toMs);

                const queryApi = new InfluxDB({ url, token }).getQueryApi(org);

                // Build filters
                const measFilter = `(${measurementList.map(m => `r._measurement == "${m}"`).join(' or ')})`;
                let groupFilter = '';
                if (groupList.length > 0) {
                    groupFilter = ` and (${groupList.map(g => `r["${gKey}"] == "${g}"`).join(' or ')})`;
                }
                const tagFilter = tagList.map(t => `r["${tKey}"] == "${t}"`).join(' or ');

                // Resolve aggregation window
                const rawMode   = every === 'raw';
                const windowEvery = (every === 'auto' || !every)
                    ? autoWindow(fromMs, toMs, 400)
                    : every;
                const aggFn     = fn || 'mean';
                const limit     = parseInt(rowLimit) || 500;
                const rawOffset = parseInt(offset) || 0;

                // Build Flux query
                let fluxQuery = `from(bucket: "${bucket}")
  |> range(start: ${fromDate.toISOString()}, stop: ${toDate.toISOString()})
  |> filter(fn: (r) => ${measFilter}${groupFilter})
  |> filter(fn: (r) => ${tagFilter})
  |> filter(fn: (r) => r._field == "value")`;

                if (rawMode) {
                    // Raw: hard limit per tag-table with offset for pagination
                    fluxQuery += `\n  |> limit(n: ${limit}, offset: ${rawOffset})`;
                } else {
                    // Aggregated
                    fluxQuery += `\n  |> aggregateWindow(every: ${windowEvery}, fn: ${aggFn}, createEmpty: false)`;
                }

                fluxQuery += `\n  |> keep(columns: ["_time", "_value", "${tKey}"])`;

                const resultMap = {};
                tagList.forEach(t => { resultMap[t] = []; });

                queryApi.queryRows(fluxQuery, {
                    next(row, meta) {
                        const o = meta.toObject(row);
                        const tagName = o[tKey];
                        if (tagName && resultMap[tagName] !== undefined) {
                            resultMap[tagName].push({ dt: new Date(o._time).getTime(), value: o._value });
                        }
                    },
                    error(err) { res.status(500).json({ error: 'query_failed', message: err.message || err.toString() }); },
                    complete() {
                        // Include meta info
                        const totalPoints = Object.values(resultMap).reduce((s, arr) => s + arr.length, 0);
                        res.json({ data: resultMap, meta: { windowEvery: rawMode ? 'raw' : windowEvery, totalPoints, rawMode } });
                    }
                });
            } catch (err) { res.status(500).json({ error: 'unexpected_error', message: err.toString() }); }
        });

        return explorerApp;
    }
};
