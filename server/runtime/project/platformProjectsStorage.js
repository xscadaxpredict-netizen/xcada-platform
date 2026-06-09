'use strict';

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

let db;

function init(settings) {
    // 🔹 point to EXISTING platform db
    const dbPath = path.join(
        settings.appDir,
        'platform',
        'database',
        'platform.db'
    );

    console.log('Platform DB Path:', dbPath);

    // ❗ DB must already exist
    if (!fs.existsSync(dbPath)) {
        console.error('platform.db not found, projects will not load/save');
        return;
    }

    // ✅ open existing DB (read + write)
    db = new sqlite3.Database(
        dbPath,
        sqlite3.OPEN_READWRITE,
        (err) => {
            if (err) {
                console.error('Platform DB open failed:', err);
            } else {
                console.log('Platform DB opened (existing)');
                // Ensure blueprints table exists
                db.run(`CREATE TABLE IF NOT EXISTS blueprints (id TEXT PRIMARY KEY, name TEXT, value TEXT)`);
            }
        }
    );
}

function setProject(id, data) {
    return new Promise((resolve, reject) => {
        const value = JSON.stringify(data);
        db.run(
            `INSERT OR REPLACE INTO projects (name, value) VALUES (?, ?)`,
            [id, value],
            err => err ? reject(err) : resolve()
        );
    });
}

function getProjects() {
    return new Promise((resolve, reject) => {
        db.all(`SELECT value FROM projects`, (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(r => JSON.parse(r.value)));
        });
    });
}

function deleteProject(id) {
    return new Promise((resolve, reject) => {
        db.run(
            `DELETE FROM projects WHERE name = ?`,
            [id],
            err => err ? reject(err) : resolve()
        );
    });
}

function setBlueprint(id, data) {
    return new Promise((resolve, reject) => {
        const value = JSON.stringify(data);
        db.run(
            `INSERT OR REPLACE INTO blueprints (id, name, value) VALUES (?, ?, ?)`,
            [id, data.name || id, value],
            err => err ? reject(err) : resolve()
        );
    });
}

function getBlueprints() {
    return new Promise((resolve, reject) => {
        db.all(`SELECT value FROM blueprints`, (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(r => JSON.parse(r.value)));
        });
    });
}

function deleteBlueprint(id) {
    return new Promise((resolve, reject) => {
        db.run(
            `DELETE FROM blueprints WHERE id = ?`,
            [id],
            err => err ? reject(err) : resolve()
        );
    });
}

module.exports = {
    init,
    setProject,
    getProjects,
    deleteProject,
    setBlueprint,
    getBlueprints,
    deleteBlueprint
};
