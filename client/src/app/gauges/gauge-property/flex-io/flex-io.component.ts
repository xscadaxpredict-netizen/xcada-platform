import { Component, Input, OnInit, ChangeDetectorRef } from '@angular/core';
import { ProjectService } from '../../../_services/project.service';
import { UploadFile } from '../../../_models/project';
import { GaugeProperty } from '../../../_models/hmi';
import { Script } from '../../../_models/script';

@Component({
    selector: 'flex-io',
    templateUrl: './flex-io.component.html',
    styleUrls: ['./flex-io.component.scss']
})
export class FlexIoComponent implements OnInit {
    @Input() property: any;
    @Input() data: any;

    items: any[] = [];
    scripts: Script[] = [];
    showScriptModal = false;
    showConfigModal = false;
    editingItem: any = null;
    scriptBuffer = '';

    codeMirrorOptions = {
        lineNumbers: true,
        theme: 'material',
        mode: 'javascript',
        lineWrapping: true
    };

    private operationSampleScript = `// ===== Sample Operation Script =====
// Calculates differential head and hydraulic efficiency.
var flow = getTag('Flow_m3_h');      // Flow rate in m3/h
var inletP = getTag('InletPress_bar'); // Suction Pressure in bar
var outletP = getTag('OutletPress_bar'); // Discharge Pressure in bar
var power = getTag('MotorPower_kW');  // Electric Power input in kW

var head = (outletP - inletP) * 10.197; // conversion from bar to meters of head
var waterPower = (flow * head * 9.81 * 1000) / (3600 * 1000); // kW
var efficiency = power > 0 ? (waterPower / power) * 100 : 0;

setResult('Flow: ' + flow.toFixed(1) + ' m³/h, Head: ' + head.toFixed(1) + ' m, Efficiency: ' + efficiency.toFixed(1) + '%');
`;

    private degradationSampleScript = `// ===== Sample Degradation Script =====
// Calculates wear index based on runtime and cycle count.
var runtime = getTag('RunHours');
var starts = getTag('StartCycles');

var wearPercent = (runtime / 20000) * 80 + (starts / 5000) * 20;
wearPercent = Math.min(100, Math.max(0, wearPercent));

if (wearPercent < 30) {
    setResult('DEGRADATION: Low (' + wearPercent.toFixed(1) + '%) — Optimal condition');
} else if (wearPercent < 70) {
    setResult('DEGRADATION: Moderate (' + wearPercent.toFixed(1) + '%) — Wear detected, monitor status');
} else {
    setResult('DEGRADATION: Severe (' + wearPercent.toFixed(1) + '%) — Maintenance needed soon');
}
`;

    private predictionSampleScript = `// ===== Sample Prediction Script =====
// Predicts bearing lifetime using vibration and oil temperature.
var vibration = getTag('Vibration_mm_s'); // mm/s RMS
var oilTemp = getTag('OilTemp_C');        // °C

var score = 100;
if (vibration > 7.1) {
    score -= 45;
} else if (vibration > 4.5) {
    score -= 25;
} else if (vibration > 2.8) {
    score -= 10;
}

if (oilTemp > 85) {
    score -= 35;
} else if (oilTemp > 70) {
    score -= 15;
}

score = Math.max(0, score);
if (score >= 80) {
    setResult('HEALTH SCORE: ' + score + '/100 (HEALTHY) — No action');
} else if (score >= 50) {
    setResult('HEALTH SCORE: ' + score + '/100 (WARNING) — Inspect bearings');
} else {
    setResult('HEALTH SCORE: ' + score + '/100 (ALERT) — Schedule bearing replacement');
}
`;

    categories = ['Pump', 'Blower', 'Valve', 'Custom'];

    private templates = {
        'Pump': {
            coeffA: -0.002,
            coeffB: 0.5,
            coeffC: 60,
            maxFlow: 150
        },
        'Blower': {
            maxRPM: 3600,
            designPressureBar: 1.2,
            tempLimitC: 85,
            inletDiameterMm: 200
        },
        'Valve': {
            openingTimeSec: 5.0,
            closingTimeSec: 4.5,
            leakageRatePercentage: 0.05,
            pressureDropCoeff: 1.8
        },
        'Custom': {
            maxFlow: 100,
            powerKW: 15,
            warningTemp: 80
        }
    };

    constructor(
        private projectService: ProjectService,
        private cdr: ChangeDetectorRef
    ) {}

    ngOnInit() {
        this.scripts = this.projectService.getScripts() || [];
        if (this.data && this.data.settings) {
            let item = this.data.settings;
            if (!item.property) {
                item.property = new GaugeProperty();
            }
            if (!item.property.selectedSimulationType) {
                item.property.selectedSimulationType = 'operation';
            }
            if (item.property.linkedScriptId === undefined) {
                item.property.linkedScriptId = null;
            }
            if (!item.property.category) {
                item.property.category = 'Custom';
            }
            this.items = [item];
        }
    }

    /**
     * Called by GaugePropertyComponent.onOkClick() to get the custom properties.
     * Returns an object with make, model, graph, logicScript, and the specific simulation properties.
     */
    getIo() {
        const settingsId = this.data?.settings?.id;
        if (settingsId) {
            const currentItem = this.items.find(item => item.id === settingsId);
            if (currentItem && currentItem.property) {
                return {
                    make: currentItem.property.make || '',
                    model: currentItem.property.model || '',
                    category: currentItem.property.category || 'Custom',
                    dataSheet: currentItem.property.dataSheet || '',
                    graph: currentItem.property.graph || '',
                    logicScript: currentItem.property.logicScript || '',
                    selectedSimulationType: currentItem.property.selectedSimulationType || 'operation',
                    linkedScriptId: currentItem.property.linkedScriptId || null,
                    operationScript: currentItem.property.operationScript || '',
                    degradationScript: currentItem.property.degradationScript || '',
                    predictionScript: currentItem.property.predictionScript || ''
                };
            }
        }
        return {};
    }

    onAddIo() {
        // No-op since we are removing parameters
    }

    onCategoryChange(item: any) {
        if (item && item.property && item.property.category) {
            const template = this.templates[item.property.category];
            if (template) {
                item.property.dataSheet = JSON.stringify(template, null, 2);
            }
        }
    }

    onDataSheetFocus(item: any) {
        if (!item.property.dataSheet || item.property.dataSheet.trim() === '') {
            const cat = item.property.category || 'Custom';
            const template = this.templates[cat] || this.templates['Custom'];
            item.property.dataSheet = JSON.stringify(template, null, 2);
        }
    }

    onSimTypeChange(item: any) {
        this.cdr.detectChanges();
    }

    openScriptEditor(item: any) {
        this.editingItem = item;
        let type = item.property.selectedSimulationType || 'operation';
        let script = '';
        if (type === 'operation') {
            script = item.property.operationScript || (item.property.logicScript && !item.property.degradationScript && !item.property.predictionScript ? item.property.logicScript : '');
        } else if (type === 'degradation') {
            script = item.property.degradationScript || '';
        } else if (type === 'prediction') {
            script = item.property.predictionScript || '';
        }
        this.scriptBuffer = script;
        this.showScriptModal = true;
    }

    closeScriptEditor() {
        this.showScriptModal = false;
        this.editingItem = null;
        this.scriptBuffer = '';
    }

    saveScript() {
        if (this.editingItem) {
            let type = this.editingItem.property.selectedSimulationType || 'operation';
            if (type === 'operation') {
                this.editingItem.property.operationScript = this.scriptBuffer;
            } else if (type === 'degradation') {
                this.editingItem.property.degradationScript = this.scriptBuffer;
            } else if (type === 'prediction') {
                this.editingItem.property.predictionScript = this.scriptBuffer;
            }
            // Always set logicScript to the currently active simulation type's script for legacy/direct fallback use
            this.editingItem.property.logicScript = this.scriptBuffer;
        }
        this.closeScriptEditor();
        this.cdr.detectChanges();
    }

    loadSampleScript() {
        if (this.editingItem) {
            let type = this.editingItem.property.selectedSimulationType || 'operation';
            if (type === 'operation') {
                this.scriptBuffer = this.operationSampleScript;
            } else if (type === 'degradation') {
                this.scriptBuffer = this.degradationSampleScript;
            } else if (type === 'prediction') {
                this.scriptBuffer = this.predictionSampleScript;
            }
        }
    }

    onUploadGraph(event: any, item: any) {
        if (event.target.files && event.target.files[0]) {
            const file = event.target.files[0];
            const filename = file.name;
            const fileToUpload = {
                type: filename.split('.').pop().toLowerCase(),
                name: filename.split('/').pop(),
                data: null
            };
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    fileToUpload.data = reader.result;
                    this.projectService.uploadFile(fileToUpload).subscribe((result: UploadFile) => {
                        if (result && result.location) {
                            item.property.graph = result.location;
                            this.cdr.detectChanges();
                        }
                    }, err => {
                        console.error('Error uploading graph image:', err);
                    });
                } catch (e) {
                    console.error('Error reading file:', e);
                }
            };
            if (fileToUpload.type === 'svg') {
                reader.readAsText(file);
            } else {
                reader.readAsDataURL(file);
            }
        }
    }

    getScriptName(scriptId: string): string {
        const found = this.scripts.find(s => s.id === scriptId);
        return found ? found.name : 'Unknown';
    }

    hasLocalScript(item: any): boolean {
        if (!item || !item.property) return false;
        return !!(item.property.operationScript || item.property.degradationScript || item.property.predictionScript || item.property.logicScript);
    }

    getAttachedScripts(item: any): string {
        if (!item || !item.property) return '';
        const attached = [];
        if (item.property.operationScript) attached.push('Operation');
        if (item.property.degradationScript) attached.push('Degradation');
        if (item.property.predictionScript) attached.push('Prediction');
        if (attached.length === 0 && item.property.logicScript) {
            attached.push('Legacy');
        }
        return attached.join(', ');
    }
}
