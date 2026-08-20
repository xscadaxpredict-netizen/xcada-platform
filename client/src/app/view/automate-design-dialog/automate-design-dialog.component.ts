import { Component, Inject, ViewChild, ElementRef } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import * as XLSX from 'xlsx';
import { XCADA_TEMPLATES } from './xcada-templates';
import { Utils } from '../../_helpers/utils';

interface Block {
    id: number;
    name: string;
    params: any[];
    x: number;
    y: number;
    width: number;
    height: number;
}

interface Connection {
    from: number; // block id
    to: number;   // block id
}

@Component({
    selector: 'app-automate-design-dialog',
    templateUrl: './automate-design-dialog.component.html',
    styleUrls: ['./automate-design-dialog.component.css']
})
export class AutomateDesignDialogComponent {

    state: 'upload' | 'canvas' = 'upload';
    blocks: Block[] = [];
    connections: Connection[] = [];

    activePort: { block: Block, type: 'in' | 'out' } | null = null;
    selectedConnection: Connection | null = null;

    constructor(
        public dialogRef: MatDialogRef<AutomateDesignDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: any
    ) { }

    onNoClick(): void {
        this.dialogRef.close();
    }

    onFileChange(event: any) {
        let input = event.target;
        if (!input.files || input.files.length === 0) return;

        let file = input.files[0];
        let reader = new FileReader();

        reader.onload = (e: any) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array', cellStyles: true });
                const sheetName = workbook.SheetNames[0];
                const sheet = workbook.Sheets[sheetName];

                // Parse row by row using sheet object to inspect styles directly
                this.parseExcelSheet(sheet);
                this.state = 'canvas';
            } catch (err) {
                console.error("Error parsing Excel:", err);
                alert("Failed to parse Excel file.");
            }
        };

        reader.readAsArrayBuffer(file);
    }

    parseExcelSheet(sheet: XLSX.WorkSheet) {
        if (!sheet['!ref']) return;
        const range = XLSX.utils.decode_range(sheet['!ref']);
        let parsedBlocks: Block[] = [];
        let currentBlock: Block | null = null;
        let startedParsing = false;

        for (let r = range.s.r; r <= range.e.r; ++r) {
            // Get cells for columns A, B, C, D (representing index 0, 1, 2, 3)
            const cellA = sheet[XLSX.utils.encode_cell({ c: 0, r })];
            const cellB = sheet[XLSX.utils.encode_cell({ c: 1, r })];
            const cellC = sheet[XLSX.utils.encode_cell({ c: 2, r })];
            const cellD = sheet[XLSX.utils.encode_cell({ c: 3, r })];

            const col0 = cellA ? cellA.v : null;
            const col1 = cellB ? cellB.v : null;
            const col2 = cellC ? cellC.v : null;
            const col3 = cellD ? cellD.v : null;

            // We look for block headers that are solid filled.
            // (e.g. Screen Chamber, Oil & Grease Trap, SBR Basin, etc.)
            const isHeaderRow = cellB && cellB.s && cellB.s.patternType === 'solid';

            if (isHeaderRow && col0 !== null && col0 !== undefined && !isNaN(Number(col0)) && typeof col1 === 'string' && col1.trim() !== '') {
                const blockName = col1.trim();

                // First block starts from Screen Chamber
                if (!startedParsing && blockName.toLowerCase().includes('screen chamber')) {
                    startedParsing = true;
                }

                if (startedParsing) {
                    if (currentBlock) {
                        parsedBlocks.push(currentBlock);
                    }
                    currentBlock = {
                        id: Number(col0),
                        name: blockName,
                        params: [],
                        x: 0,
                        y: 0,
                        width: 300,
                        height: 60
                    };
                }
            } else if (currentBlock && startedParsing && (col0 === null || col0 === undefined || col0 === '') && typeof col1 === 'string' && col1.trim() !== '') {
                // For parameters, we only include them if the value column (col2 / cellC) is highlighted in yellow or red.
                // Yellow: FFFF00, Red/Orange: FAC090, etc. (we check for yellow/red colors)
                let isHighlighted = false;
                if (cellC && cellC.s && cellC.s.patternType === 'solid' && cellC.s.fgColor && cellC.s.fgColor.rgb) {
                    const colorHex = cellC.s.fgColor.rgb.toUpperCase();
                    // Match Yellow (FFFF00), Orange/Peach (FAC090), and general Red tones (FF0000/C00000)
                    if (colorHex === 'FFFF00' || colorHex === 'FAC090' || colorHex === 'FF0000' || colorHex === 'C00000') {
                        isHighlighted = true;
                    }
                }

                if (isHighlighted) {
                    currentBlock.params.push({
                        name: col1.trim(),
                        value: col2 !== undefined && col2 !== null ? col2 : '',
                        unit: col3 !== undefined && col3 !== null ? col3 : ''
                    });
                }
            }
        }

        if (currentBlock) {
            parsedBlocks.push(currentBlock);
        }

        parsedBlocks.sort((a, b) => a.id - b.id);

        // Calculate layout and connections (grid structure: 5 blocks per row)
        let startX = 60;
        let startY = 80;
        let gapX = 270;
        let gapY = 270;

        this.connections = [];
        for (let i = 0; i < parsedBlocks.length; i++) {
            let b = parsedBlocks[i];
            let col = i % 5;
            let rowIdx = Math.floor(i / 5);
            b.x = startX + (col * gapX);
            b.y = startY + (rowIdx * gapY);
            b.height = 60 + (b.params.length * 20) + 10;

            if (i > 0) {
                this.connections.push({
                    from: parsedBlocks[i - 1].id,
                    to: b.id
                });
            }
        }

        this.blocks = parsedBlocks;
    }

    onDragMove(event: any, block: Block) {
        block.x = event.x;
        block.y = event.y;
    }

    onDragStop(event: any, block: Block) {
        block.x = event.x;
        block.y = event.y;
    }

    getConnectionPath(conn: Connection): string {
        let fromBlock = this.blocks.find(b => b.id === conn.from);
        let toBlock = this.blocks.find(b => b.id === conn.to);

        if (!fromBlock || !toBlock) return '';

        // Output port is on the right center
        let fromX = fromBlock.x + fromBlock.width;
        let fromY = fromBlock.y + (fromBlock.height / 2);

        // Input port is on the left center
        let toX = toBlock.x;
        let toY = toBlock.y + (toBlock.height / 2);

        // Calculate the midpoint for orthogonal routing
        let midX = fromX + (toX - fromX) / 2;

        // Draw an orthogonal (right-angled) pipe connection instead of a curvy node arrow
        let path = `M${fromX},${fromY} L${midX},${fromY} L${midX},${toY} L${toX},${toY}`;

        return path;
    }

    onPortClick(event: MouseEvent, block: Block, type: 'in' | 'out') {
        event.stopPropagation();

        if (!this.activePort) {
            this.activePort = { block, type };
        } else {
            // If clicking another port, try to connect
            let fromBlock = null;
            let toBlock = null;

            if (this.activePort.type === 'out' && type === 'in') {
                fromBlock = this.activePort.block;
                toBlock = block;
            } else if (this.activePort.type === 'in' && type === 'out') {
                fromBlock = block;
                toBlock = this.activePort.block;
            }

            if (fromBlock && toBlock && fromBlock.id !== toBlock.id) {
                // Check if connection already exists
                let exists = this.connections.some(c => c.from === fromBlock.id && c.to === toBlock.id);
                if (!exists) {
                    this.connections.push({ from: fromBlock.id, to: toBlock.id });
                }
            }
            this.activePort = null;
        }
    }

    onLineClick(event: MouseEvent, conn: Connection) {
        event.stopPropagation();
        this.selectedConnection = conn;
    }

    onCanvasClick(event: MouseEvent) {
        this.activePort = null;
        this.selectedConnection = null;
    }

    deleteSelectedConnection() {
        if (this.selectedConnection) {
            this.connections = this.connections.filter(c => c !== this.selectedConnection);
            this.selectedConnection = null;
        }
    }

    generateView() {
        console.log("Generating View...");

        // Map the generic Excel block names to the specific FUXA widget template IDs (as arrays for composite shapes)
        const templateKeys = {
            'screen chamber': ['SHE_a3783111-e9454cb4', 'SHE_6c9db977-50aa497a'],
            'oil & grease trap': ['SHE_865c088f-b3ad44d4', 'SHE_46bc80d2-3ec64f5a'],
            'equilization tank': ['OXC_e274ac93-dd4548ff'],
            'raw sewage pump': ['OXC_10fbd25d-a04f4c24'],
            'sbr basin': ['OXC_4fd254df-98bd4198'],
            'sludge wasting': ['OXC_27c8c464-8a364fd1'],
            'sludge holding tank': ['OXC_59b57345-f6334350'],
            'dewatering polyelectrolyte dosing': ['SHE_5f1515f9-f3524357'],
            'dewatering': ['OXC_aac181f2-c0ea40d9'],
            'chlorine contact tank': ['SHE_e1eb622a-5f8f4ef3'],
            'hypo dosing': ['SHE_5f1515f9-f3524357'],
            'filter feed pump': ['OXC_a818eded-d94640d1'],
            'dmf backwash pump': ['OXC_a818eded-d94640d1'],
            'dmf': ['SHE_48ea80ef-eb0140c3'],
            'air scouring blowers': ['OXC_b11f1945-2a664190'],
            'air scouring blower': ['OXC_b11f1945-2a664190'],
            'treated water tank': ['OXC_ac23cc56-b11c440f'],
            'treated water transfer pump': ['OXC_ae8e3d3c-f503446e'],
            'centrate collection sump': ['OXC_ac23cc56-b11c440f']
        };

        const pipeTemplateKey = 'PIE_b875f225-d31d448a';
        let viewItems = {};
        let viewSvg = `<svg width="1500" height="1500" xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:html="http://www.w3.org/1999/xhtml">
 <filter height="200" width="200" y="-3" x="-3" id="blur-filter">
  <feGaussianBlur stdDeviation="3"/>
 </filter>
 <g class="layer">
  <title>Layer 1</title>`;

        // Helper to dynamically extract the original offset from an SVG template
        const getOffset = (svgStr: string) => {
            let xyMatch = svgStr.match(/x="([\d\.]+)"\s+y="([\d\.]+)"/);
            if (xyMatch) return { x: parseFloat(xyMatch[1]), y: parseFloat(xyMatch[2]) };
            let pathMatch = svgStr.match(/d="M([\d\.]+),([\d\.]+)/);
            if (pathMatch) return { x: parseFloat(pathMatch[1]), y: parseFloat(pathMatch[2]) };
            return { x: 0, y: 0 };
        };

        // Process blocks
        for (let block of this.blocks) {
            let keyMatch = Object.keys(templateKeys).find(k => block.name.toLowerCase().includes(k));
            let tplIds = keyMatch ? templateKeys[keyMatch] : templateKeys['equilization tank'];

            // Skip if somehow template is still null
            if (!tplIds || tplIds.length === 0) continue;

            // Calculate relative offset based on the primary (first) shape of the composite group
            let primaryTemplate = XCADA_TEMPLATES[tplIds[0]];
            let offset = getOffset(primaryTemplate.svgTemplate);
            let dx = block.x - offset.x;
            let dy = block.y - offset.y;

            for (let tplId of tplIds) {
                let templateObj = XCADA_TEMPLATES[tplId];
                if (!templateObj) continue;

                let newId = templateObj.id.split('_')[0] + '_' + Utils.getShortGUID();

                // Clone property
                let newItem = JSON.parse(JSON.stringify(templateObj));
                newItem.id = newId;
                newItem.name = block.name;

                // Generate SVG string
                let svgBlock = templateObj.svgTemplate;
                svgBlock = svgBlock.replace(new RegExp(templateObj.id, 'g'), newId); // Replace IDs

                // Safely inject or combine the transform attribute on the root <g> tag
                let gTagEnd = svgBlock.indexOf('>');
                let gTag = svgBlock.substring(0, gTagEnd + 1);
                let restOfSvg = svgBlock.substring(gTagEnd + 1);

                let newTransform = `translate(${dx}, ${dy})`;
                if (gTag.includes('transform="')) {
                    // Combine with existing transform
                    gTag = gTag.replace(/transform="/, `transform="${newTransform} `);
                } else {
                    // Inject new transform
                    gTag = gTag.replace(/<g /, `<g transform="${newTransform}" `);
                }
                svgBlock = gTag + restOfSvg;

                viewSvg += `\n${svgBlock}`;
                viewItems[newId] = newItem;
            }
        }

        // Process Connections (Pipes)
        // Process Connections (Pipes) - Disabled to keep layout simple and prevent large size mismatched lines
        /*
        for (let conn of this.connections) {
            let pipeTpl = XCADA_TEMPLATES[pipeTemplateKey];
            let newId = 'PIE_' + Utils.getShortGUID();
            
            let newItem = JSON.parse(JSON.stringify(pipeTpl));
            newItem.id = newId;
            newItem.name = 'pipe_' + Utils.getShortGUID();

            let pathStr = this.getConnectionPath(conn);
            
            // Generate the pipe SVG
            let svgBlock = pipeTpl.svgTemplate;
            svgBlock = svgBlock.replace(new RegExp(pipeTpl.id, 'g'), newId);
            
            // Fix internal path IDs so they are completely unique for each pipe instance
            svgBlock = svgBlock.replace(/id="bPIE_[^"]*"/g, `id="b${newId}"`);
            svgBlock = svgBlock.replace(/id="pPIE_[^"]*"/g, `id="p${newId}"`);
            svgBlock = svgBlock.replace(/id="cPIE_[^"]*"/g, `id="c${newId}"`);
            
            // The FUXA pipe has 3 paths: border, pipe, content. We need to replace their 'd' attributes
            svgBlock = svgBlock.replace(/d="[^"]*"/g, `d="${pathStr}"`);

            viewSvg += `\n${svgBlock}`;
            viewItems[newId] = newItem;
        }
        */

        viewSvg += `\n </g>\n</svg>`;

        let finalView = {
            name: "Automated Process Workflow",
            type: "svg",
            items: viewItems,
            svgcontent: viewSvg,
            profile: {
                width: 1500,
                height: 1500,
                bkcolor: "#ffffffff",
                margin: 10,
                align: "topCenter",
                gridType: "fixed",
                viewRenderDelay: 0
            },
            property: {
                events: [{ actoptions: "" }],
                actions: []
            },
            // Embed the logical process flow (Nodes + Edges) directly into the view 
            // so that future intelligence or software engines can easily read the process logic!
            flowData: {
                blocks: this.blocks,
                connections: this.connections
            }
        };

        this.dialogRef.close({ view: finalView });
    }
}
