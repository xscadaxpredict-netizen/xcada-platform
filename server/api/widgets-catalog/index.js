const fs = require('fs');
const path = require('path');
const express = require('express');

let runtime;

function scanWidgets(baseDir, currentDir, result) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);

        if (entry.isDirectory()) {
            scanWidgets(baseDir, fullPath, result);
            continue;
        }

        if (entry.isFile() && entry.name === 'index.json') {
            const meta = JSON.parse(fs.readFileSync(fullPath, 'utf8'));

            const relativePath = path
                .relative(baseDir, path.dirname(fullPath))
                .replace(/\\/g, '/');

            const parts = relativePath.split('/');

            const groupName = parts[0];                 // Electrical / Fluid Machines
            const hasSubGroup = parts.length > 2;       // depth check
            const subGroupName = hasSubGroup ? parts[1] : null;

            // 🔹 Find or create group
            let group = result.groups.find(g => g.name === groupName);
            if (!group) {
                group = { name: groupName, items: [], subGroups: [] };
                result.groups.push(group);
            }

            const widgetItem = {
                name: meta.name,
                type: meta.type,
                path: relativePath,
                preview: `${relativePath}/${meta.preview}`,
                widget: `${relativePath}/${meta.widget}`
            };

            if (!hasSubGroup) {
                // ✅ DIRECT ITEM (Electrical case)
                group.items.push(widgetItem);
            } else {
                // ✅ SUB-GROUP ITEM (Fluid Machines case)
                let subGroup = group.subGroups.find(sg => sg.name === subGroupName);
                if (!subGroup) {
                    subGroup = { name: subGroupName, items: [] };
                    group.subGroups.push(subGroup);
                }

                subGroup.items.push(widgetItem);
            }
        }
    }
}

module.exports = {
    init: function (_runtime) {
        runtime = _runtime;
    },
    

    app: function () {
        const widgetsCatalogApp = express();


        /**
         * GET widgets catalog metadata
         */
        widgetsCatalogApp.get('/api/widgets-catalog', (req, res) => {
            try {
                const catalogRoot = path.join(__dirname, '..', '..', 'widgets-catalog');

                const result = { groups: [] };

                if (!fs.existsSync(catalogRoot)) {
                    return res.json(result);
                }

                scanWidgets(catalogRoot,catalogRoot,result);

                // fs.readdirSync(catalogRoot, { withFileTypes: true })
                //     .filter(dir => dir.isDirectory())
                //     .forEach(groupDir => {

                //         const groupPath = path.join(catalogRoot, groupDir.name);
                //         const group = { name: groupDir.name, items: [] };

                //         fs.readdirSync(groupPath, { withFileTypes: true })
                //             .filter(w => w.isDirectory())
                //             .forEach(widgetDir => {

                //                 const widgetPath = path.join(groupPath, widgetDir.name);
                //                 const indexFile = path.join(widgetPath, 'index.json');
                //                 if (!fs.existsSync(indexFile)) return;

                //                 const meta = JSON.parse(fs.readFileSync(indexFile, 'utf8'));

                //                 group.items.push({
                //                     name: meta.name,
                //                     type: meta.type,
                //                     path: `${groupDir.name}/${widgetDir.name}`,
                //                     preview: `${groupDir.name}/${widgetDir.name}/${meta.preview}`
                //                 });
                //             });

                //         if (group.items.length) {
                //             result.groups.push(group);
                //         }
                //     });

                res.json(result);

            } catch (err) {
                res.status(500).json({ error: 'unexpected_error' });
            }
        });

        /**
         * POST install widget into _widgets/<GROUP>/<WIDGET>
         */
        widgetsCatalogApp.post(
            '/api/widgets/install',
            express.json(),
            (req, res) => {
                try {
                    const { url, name, group } = req.body;

                    if (!url || !name || !group) {
                        return res.status(400).json({ error: 'missing_parameters' });
                    }

                    // Source: widgets-catalog/<group>/<widget>
                    const catalogRoot = path.join(__dirname, '..', '..', 'widgets-catalog');
                    const srcWidgetPath = path.join(catalogRoot, url);

                    if (!fs.existsSync(srcWidgetPath)) {
                        return res.status(404).json({ error: 'widget_not_found' });
                    }

                    // Destination: server/_widgets/<group>/<widget>
                    const widgetsRoot = runtime.settings.widgetsFileDir;
                    const groupDestPath = path.join(widgetsRoot, group);
                    const widgetDestPath = path.join(groupDestPath, name);

                    // ✅ create group folder if not exists
                    if (!fs.existsSync(groupDestPath)) {
                        fs.mkdirSync(groupDestPath, { recursive: true });
                    }

                    // ✅ already installed? Let's just force update it!
                    let alreadyInstalled = false;
                    if (fs.existsSync(widgetDestPath)) {
                        alreadyInstalled = true;
                    }

                    fs.cpSync(srcWidgetPath, widgetDestPath, { recursive: true, force: true });

                    res.json({ success: true, alreadyInstalled });

                } catch (err) {
                    res.status(500).json({ error: 'install_failed' });
                }
            }
        );

        return widgetsCatalogApp;
    }
};
