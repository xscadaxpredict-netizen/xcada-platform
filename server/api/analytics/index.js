/**
 * 'api/analytics': Analytics API to fetch historical data from InfluxDB
 */

var express = require("express");

var runtime;
var secureFnc;

module.exports = {
    init: function (_runtime, _secureFnc) {
        runtime = _runtime;
        secureFnc = _secureFnc;
    },
    app: function () {
        var analyticsApp = express();
        analyticsApp.use(function (req, res, next) {
            if (!runtime.project) {
                res.status(404).end();
            } else {
                next();
            }
        });

        analyticsApp.get("/api/analytics/schema", secureFnc, function (req, res) {
            try {
                if (runtime.daqStorage && runtime.daqStorage.getMeasurements) {
                    runtime.daqStorage.getMeasurements().then(result => {
                        res.json(result);
                    }).catch(err => {
                        res.status(500).json({ error: "influxdb_error", message: err.toString() });
                    });
                } else {
                    res.status(400).json({ error: "not_supported", message: "Analytics is only supported with InfluxDB." });
                }
            } catch (err) {
                res.status(400).json({ error: "unexpected_error", message: err.toString() });
            }
        });

        analyticsApp.get("/api/analytics/query", secureFnc, function (req, res) {
            try {
                if (req.query && req.query.tagIds && req.query.from && req.query.to) {
                    var tagIds = JSON.parse(req.query.tagIds);
                    var from = parseInt(req.query.from);
                    var to = parseInt(req.query.to);
                    var window = req.query.window; // optional aggregate window e.g., '1h', '5m'

                    if (runtime.daqStorage && runtime.daqStorage.queryTagData) {
                        var dbfncs = [];
                        for (let i = 0; i < tagIds.length; i++) {
                            dbfncs.push(runtime.daqStorage.queryTagData(tagIds[i], from, to, window));
                        }
                        Promise.all(dbfncs).then(values => {
                            var result = {};
                            for (let i = 0; i < tagIds.length; i++) {
                                result[tagIds[i]] = values[i] || [];
                            }
                            res.json(result);
                        }).catch(err => {
                            res.status(500).json({ error: "influxdb_error", message: err.toString() });
                        });
                    } else {
                         res.status(400).json({ error: "not_supported", message: "Analytics is only supported with InfluxDB." });
                    }
                } else {
                    res.status(400).json({ error: "missing_params", message: "Missing required parameters (tagIds, from, to)" });
                }
            } catch (err) {
                res.status(400).json({ error: "unexpected_error", message: err.toString() });
            }
        });

        analyticsApp.get("/api/analytics/stats", secureFnc, function (req, res) {
            try {
                if (req.query && req.query.tagIds && req.query.from && req.query.to) {
                    var tagIds = JSON.parse(req.query.tagIds);
                    var from = parseInt(req.query.from);
                    var to = parseInt(req.query.to);

                    if (runtime.daqStorage && runtime.daqStorage.getStats) {
                        var dbfncs = [];
                        for (let i = 0; i < tagIds.length; i++) {
                            dbfncs.push(runtime.daqStorage.getStats(tagIds[i], from, to));
                        }
                        Promise.all(dbfncs).then(values => {
                            var result = {};
                            for (let i = 0; i < tagIds.length; i++) {
                                result[tagIds[i]] = values[i];
                            }
                            res.json(result);
                        }).catch(err => {
                            res.status(500).json({ error: "influxdb_error", message: err.toString() });
                        });
                    } else {
                        res.status(400).json({ error: "not_supported", message: "Analytics is only supported with InfluxDB." });
                    }
                } else {
                    res.status(400).json({ error: "missing_params", message: "Missing required parameters (tagIds, from, to)" });
                }
            } catch (err) {
                res.status(400).json({ error: "unexpected_error", message: err.toString() });
            }
        });

        return analyticsApp;
    }
}
