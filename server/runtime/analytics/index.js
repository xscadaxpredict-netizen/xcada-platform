/**
 * Analytics Engine Manager
 * Scans the project for components with analytics enabled, runs the Math Engine,
 * and outputs results back into the runtime values.
 */

'use strict';

const mathEngine = require('./mathEngine');

function AnalyticsManager(_runtime) {
    var runtime = _runtime;
    var logger = runtime.logger;
    var project = runtime.project;
    var devices = runtime.devices;
    var timerInterval = null;
    var activeConfigs = [];

    this.start = function () {
        return new Promise((resolve, reject) => {
            logger.info('analytics check start', true);
            this.load();
            timerInterval = setInterval(() => {
                this.compute();
            }, 5000);
            resolve();
        });
    };

    this.stop = function () {
        return new Promise((resolve, reject) => {
            logger.info('analytics stop', true);
            if (timerInterval) {
                clearInterval(timerInterval);
                timerInterval = null;
            }
            resolve();
        });
    };

    this.load = function () {
        activeConfigs = [];
        // Extract views from project blueprint
        project.getProject().then(prj => {
            if (prj && prj.views) {
                prj.views.forEach(view => {
                    if (view.items) {
                        for (const key in view.items) {
                            const item = view.items[key];
                            if (item.property && item.property.analytics && item.property.analytics.enabled) {
                                activeConfigs.push({
                                    id: item.id,
                                    name: item.name,
                                    config: item.property.analytics
                                });
                            }
                        }
                    }
                });
            }
            logger.info(`analytics loaded ${activeConfigs.length} asset configurations`, true);
        }).catch(err => {
            logger.error(`analytics load error: ${err}`);
        });
    };

    this.compute = function () {
        if (!activeConfigs.length) return;

        // Get live values from devices
        const liveValues = devices.getTagsValues() || {};

        activeConfigs.forEach(asset => {
            // Compute results
            const results = mathEngine.compute(asset.config, liveValues);

            // Log or update virtual tags in devices/events (for frontend to consume)
            for (const [key, value] of Object.entries(results)) {
                // To avoid creating dummy variables, we can publish these computed tags 
                // under a virtual device or emit them directly via socket events
                // For this tier, we will emit them using runtime.events
                runtime.events.emit('device-value:changed', {
                    id: `analytics_${asset.id}_${key}`,
                    value: value,
                    timestamp: new Date().getTime()
                });
            }
        });
    };
}

module.exports = {
    create: function (runtime) {
        return new AnalyticsManager(runtime);
    }
};
