/**
 * 'api/project': Project API to GET/POST project data
 */

var express = require("express");
const authJwt = require('../jwt-helper');
const fs = require('fs');
const path = require('path');
const os = require('os');

var runtime;
var secureFnc;
var checkGroupsFnc;

function readPlatformLimits() {
    try {
        const limitsPath = path.join(runtime.settings.dbDir, 'fuxa-limits.json');
        if (!fs.existsSync(limitsPath)) {
            return null;
        }
        return JSON.parse(fs.readFileSync(limitsPath, 'utf8'));
    } catch (err) {
        runtime.logger.error("Error reading platform limits: " + err);
        return null;
    }
}

function isLimitSet(value) {
    return value !== undefined && value !== null && Number.isFinite(Number(value));
}

function isUserDevice(device) {
    return device && device.id !== '0' && device.type !== 'FuxaServer' && device.type !== 'internal';
}

function isUserTag(tag) {
    return tag && (tag.sysType === undefined || tag.sysType === null);
}

function getUserDevices(devices) {
    return Object.values(devices || {}).filter(isUserDevice);
}

function countUserTags(devices) {
    return getUserDevices(devices).reduce((total, device) => {
        return total + Object.values(device.tags || {}).filter(isUserTag).length;
    }, 0);
}

function getPlatformUsage(project) {
    const limits = readPlatformLimits() || {};
    const devices = project?.devices || {};
    return {
        limits: {
            maxViews: limits.maxViews,
            maxDevices: limits.maxDevices,
            maxTags: limits.maxTags
        },
        used: {
            views: (project?.hmi?.views || []).length,
            devices: getUserDevices(devices).length,
            tags: countUserTags(devices)
        }
    };
}

function makeLimitError(type, limit) {
    return {
        error: "limit_exceeded",
        message: `Platform Engine Limit: Cannot exceed the maximum limit of ${limit} ${type}.`
    };
}

function validateProjectSnapshot(project, limits) {
    const views = project?.hmi?.views || [];
    const devices = project?.devices || {};

    if (isLimitSet(limits.maxViews) && views.length > Number(limits.maxViews)) {
        return makeLimitError('views', limits.maxViews);
    }
    if (isLimitSet(limits.maxDevices) && getUserDevices(devices).length > Number(limits.maxDevices)) {
        return makeLimitError('devices', limits.maxDevices);
    }
    if (isLimitSet(limits.maxTags) && countUserTags(devices) > Number(limits.maxTags)) {
        return makeLimitError('tags', limits.maxTags);
    }
    return null;
}

function validateProjectDataChange(cmd, incomingData, limits) {
    const currentProject = runtime.project.getProjectData ? runtime.project.getProjectData() : {};
    const projectedProject = JSON.parse(JSON.stringify(currentProject || {}));
    projectedProject.hmi = projectedProject.hmi || {};
    projectedProject.hmi.views = projectedProject.hmi.views || [];
    projectedProject.devices = projectedProject.devices || {};

    if (cmd === 'set-view') {
        const index = projectedProject.hmi.views.findIndex(view => view.id === incomingData.id);
        if (index >= 0) {
            projectedProject.hmi.views[index] = incomingData;
        } else {
            projectedProject.hmi.views.push(incomingData);
        }
    } else if (cmd === 'del-view') {
        projectedProject.hmi.views = projectedProject.hmi.views.filter(view => view.id !== incomingData.id);
    } else if (cmd === 'set-device') {
        projectedProject.devices[incomingData.id] = incomingData;
    } else if (cmd === 'del-device') {
        delete projectedProject.devices[incomingData.id];
    } else {
        return null;
    }

    return validateProjectSnapshot(projectedProject, limits);
}

module.exports = {
    init: function (_runtime, _secureFnc, _checkGroupsFnc) {
        runtime = _runtime;
        secureFnc = _secureFnc;
        checkGroupsFnc = _checkGroupsFnc;
    },
    app: function () {
        var prjApp = express();
        prjApp.use(function(req,res,next) {
            if (!runtime.project) {
                res.status(404).end();
            } else {
                next();
            }
        });
        
        /**
         * GET Project data
         * Take from project storage and reply
         */
        prjApp.get("/api/project", secureFnc, function(req, res) {
            const permission = checkGroupsFnc(req);
            runtime.project.getProject(req.userId, permission).then(result => {
                // res.header("Access-Control-Allow-Origin", "*");
                // res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
                if (result) {
                    res.json(result);
                } else {
                    res.status(404).end();
                    runtime.logger.error("api get project: Not Found!");
                }
            }).catch(function(err) {
                if (err && err.code) {
                    if (err.code !== 'ERR_HTTP_HEADERS_SENT') {
                        res.status(400).json({error:err.code, message: err.message});
                        runtime.logger.error("api get project: " + err.message);
                    }
                } else {
                    res.status(400).json({error:"unexpected_error", message: err});
                    runtime.logger.error("api get project: " + err);
                }
            });
        });

        prjApp.get("/api/platformUsage", secureFnc, function(req, res) {
            res.json(getPlatformUsage(runtime.project.getProjectData ? runtime.project.getProjectData() : {}));
        });

        prjApp.get("/internal/usage", function(req, res) {
            res.json(getPlatformUsage(runtime.project.getProjectData ? runtime.project.getProjectData() : {}));
        });

        /**
         * POST Project data
         * Set to project storage
         */
        prjApp.post("/api/project", secureFnc, function(req, res, next) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api post project: Tocken Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api post project: Unauthorized");
            } else {
                const limits = readPlatformLimits();
                const limitError = limits ? validateProjectSnapshot(req.body, limits) : null;
                if (limitError) {
                    return res.status(400).json(limitError);
                }
                runtime.project.setProject(req.body).then(function(data) {
                    runtime.restart(true).then(function(result) {
                        res.end();
                    });
                }).catch(function(err) {
                    if (err && err.code) {
                        res.status(400).json({error:err.code, message: err.message});
                        runtime.logger.error("api post project: " + err.message);
                    } else {
                        res.status(400).json({error:"unexpected_error", message: err});
                        runtime.logger.error("api post project: " + err);
                    }
                });
            }
        });

        /**
         * POST Single Project data
         * Set the value (general/view/device/...) to project storage
         */
        prjApp.post("/api/projectData", secureFnc, function(req, res, next) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api post projectData: Tocken Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api post projectData: Unauthorized");
            } else {
                const limits = readPlatformLimits();
                const limitError = limits ? validateProjectDataChange(req.body.cmd, req.body.data, limits) : null;
                if (limitError) {
                    return res.status(400).json(limitError);
                }

                runtime.project.setProjectData(req.body.cmd, req.body.data).then(setres => {
                    runtime.update(req.body.cmd, req.body.data).then(result => {
                        res.end();
                    });
                }).catch(function(err) {
                    if (err && err.code) {
                        res.status(400).json({error:err.code, message: err.message});
                        runtime.logger.error("api post projectData: " + err.message);
                    } else {
                        res.status(400).json({error:"unexpected_error", message: err});
                        runtime.logger.error("api post projectData: " + err);
                    }
                });
            }
        });

        /**
         * GET Project demo data
         * Take the project demo file from server folder
         */
        prjApp.get("/api/projectdemo", secureFnc, function (req, res) {
            const data = runtime.project.getProjectDemo();
            // res.header("Access-Control-Allow-Origin", "*");
            // res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
            if (data) {
                res.json(data);
            } else {
                res.status(404).end();
                runtime.logger.error("api get project: Not Found!");
            }
        });

        /**
         * GET Device property like security
         * Take from project storage and reply
         */
        prjApp.get("/api/device", secureFnc, function(req, res) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api get device: Tocken Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api get device: Unauthorized");
            } else {
                runtime.project.getDeviceProperty(req.query).then(result => {
                    // res.header("Access-Control-Allow-Origin", "*");
                    // res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
                    if (result) {
                        res.json(result);
                    } else {
                        res.end();
                    }
                }).catch(function(err) {
                    if (err && err.code) {
                        res.status(400).json({error:err.code, message: err.message});
                        runtime.logger.error("api get device: " + err.message);
                    } else {
                        res.status(400).json({error:"unexpected_error", message: err});
                        runtime.logger.error("api get device: " + err);
                    }
                });
            }
        });

        /**
         * POST Device property
         * Set to project storage
         */
        prjApp.post("/api/device", secureFnc, function(req, res, next) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api post device: Tocken Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api post device: Unauthorized");
            } else {
                runtime.project.setDeviceProperty(req.body.params).then(function(data) {
                    res.end();
                }).catch(function(err) {
                    if (err && err.code) {
                        res.status(400).json({error:err.code, message: err.message});
                        runtime.logger.error("api post device: " + err.message);
                    } else {
                        res.status(400).json({error:"unexpected_error", message: err});
                        runtime.logger.error("api post device: " + err);
                    }
                });
            }
        });

        /**
         * POST Upload file resource
         * images will be in media file saved
         */
        prjApp.post('/api/upload', function (req, res) {
            const file = req.body.resource;
            const destination = req.body.destination;
            try {
                let basedata = file.data;
                let encoding = {};
                // let basedata = file.data.replace(/^data:.*,/, '');
                // let basedata = file.data.replace(/^data:image\/png;base64,/, "");
                let fileName = file.name.replace(new RegExp('../', 'g'), '');
                let fullPath = file.fullPath || file.name;
                fullPath = fullPath.replace(/(\.\.[/\\])/g, '');
                fullPath = path.normalize(fullPath).replace(/^(\.\.[/\\])+/, '');

                if (file.type !== 'svg') {
                    basedata = file.data.replace(/^data:.*,/, '');
                    encoding = {encoding: 'base64'};
                }
                let filePath = path.join(runtime.settings.uploadFileDir, fullPath || fileName);
                if (destination) {
                    let destinationDir = path.resolve(runtime.settings.appDir, `_${destination}`);
                    if (process.versions.electron) {
                        const userDataDir = process.env.userDir || path.join(os.homedir(), '.fuxa');
                        destinationDir = path.join(userDataDir, `_${destination}`);
                    }
                    filePath = path.join(destinationDir, fullPath || fileName);
                    const dir = path.dirname(filePath);
                    if (!fs.existsSync(dir)) {
                        fs.mkdirSync(dir, { recursive: true });
                    }
                }
                fs.writeFileSync(filePath, basedata, encoding);
                let result = {'location': '/' + runtime.settings.httpUploadFileStatic + '/' + fullPath || fileName };
                res.json(result);
            } catch (err) {
                if (err && err.code) {
                    res.status(400).json({error: err.code, message: err.message});
                    runtime.logger.error("api upload: " + err.message);
                } else {
                    res.status(400).json({error:"unexpected_error", message: err});
                    runtime.logger.error("api upload: " + err);
                }
            }
        });

        prjApp.get("/api/blueprints", secureFnc, function(req, res) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api get blueprints: Token Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api get blueprints: Unauthorized");
            } else {
                runtime.project.getBlueprints().then(result => {
                    res.json(result || []);
                }).catch(function(err) {
                    res.status(400).json({error:"unexpected_error", message: err});
                    runtime.logger.error("api get blueprints: " + err);
                });
            }
        });

        prjApp.post("/api/blueprints", secureFnc, function(req, res, next) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api post blueprints: Token Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api post blueprints: Unauthorized");
            } else {
                runtime.project.setBlueprint(req.body).then(function() {
                    res.end();
                }).catch(function(err) {
                    res.status(400).json({error:"unexpected_error", message: err});
                    runtime.logger.error("api post blueprints: " + err);
                });
            }
        });

        prjApp.delete("/api/blueprints", secureFnc, function(req, res, next) {
            const permission = checkGroupsFnc(req);
            if (res.statusCode === 403) {
                runtime.logger.error("api delete blueprints: Token Expired");
            } else if (!authJwt.hasPermission(req, 'xcada:design')) {
                res.status(401).json({error:"unauthorized_error", message: "Unauthorized!"});
                runtime.logger.error("api delete blueprints: Unauthorized");
            } else {
                runtime.project.deleteBlueprint(req.query.id).then(function() {
                    res.end();
                }).catch(function(err) {
                    res.status(400).json({error:"unexpected_error", message: err});
                    runtime.logger.error("api delete blueprints: " + err);
                });
            }
        });

        return prjApp;
    }
}
