'use strict';

const fs = require('fs');
const path = require('path');

let currentProject = null;

function setCurrentProject(project) {
    currentProject = project;
}

function getCurrentProject() {
    return currentProject;
}

function getProjectWorkDir(baseWorkDir) {
    // fallback when no project selected
    if (!currentProject || !currentProject.id) {
        return baseWorkDir;
    }

    const projectDir = path.join(
        baseWorkDir,
        'projects',
        currentProject.id
    );

    // 🔥 CRITICAL: ensure project folder exists
    if (!fs.existsSync(projectDir)) {
        fs.mkdirSync(projectDir, { recursive: true });
    }

    // 🔥 ensure upload directory exists
    const uploadDir = path.join(projectDir, '_upload_files');
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    return projectDir;
}

module.exports = {
    setCurrentProject,
    getCurrentProject,
    getProjectWorkDir
};
