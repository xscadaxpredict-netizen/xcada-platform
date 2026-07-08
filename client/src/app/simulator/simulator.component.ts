import { Component, OnDestroy, OnInit } from '@angular/core';
import { GaugesManager } from '../gauges/gauges.component';
import { Subscription } from 'rxjs';

import { HmiService } from '../_services/hmi.service';
import { TesterService } from '../tester/tester.service';
import { ProjectService } from '../_services/project.service';

@Component({
    selector: 'app-simulator',
    templateUrl: './simulator.component.html',
    styleUrls: ['./simulator.component.css']
})
export class SimulatorComponent implements OnInit, OnDestroy {

    show = false;
    items: any[] = [];
    output: string[] = [];
    subscription: Subscription;

    // Simulation fields
    viewItems: { [id: string]: any } = {};
    tagInputs: { [name: string]: number } = {};
    uniqueTags: string[] = [];
    componentOutputs: { [id: string]: { name: string, type: string, result: string } } = {};

    // Graph modal fields
    showGraphModal = false;
    activeGraphUrl = '';
    activeGraphName = '';

    // Playback trend graph fields
    showTrendGraph = false;
    isPlaying = false;
    tickCount = 0;
    simulationHistory: { value: number, label: string }[] = [];
    svgPath = '';
    svgAreaPath = '';
    playbackInterval: any;

    constructor(
        private hmiService: HmiService,
        private gaugesManager: GaugesManager,
        private testerService: TesterService,
        private projectService: ProjectService
    ) { }

    ngOnInit() {
        this.testerService.change.subscribe(isOpen => {
            this.show = isOpen;
            if (isOpen) {
                this.calculateSimulations();
                this.applyPointersToDom();
            } else {
                this.stopPlayback();
            }
        });

        this.gaugesManager.onevent.subscribe(event => {
            if (event.dbg) {
                this.addOutput(event.dbg);
            }
        });
    }

    ngOnDestroy() {
        this.stopPlayback();
    }

    setSignal(sig: any) {
        this.hmiService.setSignalValue(sig);
        this.addOutput(' > ' + sig.source + ' - ' + sig.name + ' = ' + sig.value);
    }

    setSignals(items: any) {
        this.items = items;
    }

    setViewItems(items: any) {
        this.stopPlayback();
        this.showTrendGraph = false;
        this.tickCount = 0;
        this.simulationHistory = [];
        this.svgPath = '';
        this.svgAreaPath = '';

        this.viewItems = items;
        this.uniqueTags = [];
        this.tagInputs = {};
        this.componentOutputs = {};

        const tagsSet = new Set<string>();

        // Parse all items in the view
        Object.values(this.viewItems).forEach((item: any) => {
            if (item.property) {
                const activeScript = this.resolveActiveScript(item);

                if (activeScript) {
                    const regex = /getTag\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
                    let match;
                    while ((match = regex.exec(activeScript)) !== null) {
                        tagsSet.add(match[1]);
                    }
                }
            }
        });

        this.uniqueTags = Array.from(tagsSet);

        // Fetch current values of each tag
        this.uniqueTags.forEach(tag => {
            this.tagInputs[tag] = this.getTagValue(tag);
        });

        this.calculateSimulations();
        this.applyPointersToDom();
    }

    applyPointersToDom() {
        setTimeout(() => {
            Object.values(this.viewItems).forEach((item: any) => {
                if (item.property && item.property.graph) {
                    const element = document.getElementById(item.id);
                    if (element) {
                        element.style.cursor = 'pointer';
                    }
                }
            });
        }, 300);
    }

    getTagValue(tagName: string): number {
        const devices = Object.values(this.projectService.getDevices());
        for (const device of devices as any[]) {
            if (device.tags) {
                for (const tag of Object.values(device.tags) as any[]) {
                    if (tag.name === tagName || tag.id === tagName) {
                        const valObj = this.hmiService.variables[tag.id];
                        const val = valObj ? valObj.value : (tag.value || 0);
                        return isNaN(Number(val)) ? 0 : Number(val);
                    }
                }
            }
        }
        return 0;
    }

    onTagValueChange(tagName: string, value: any) {
        this.tagInputs[tagName] = isNaN(Number(value)) ? 0 : Number(value);
        this.calculateSimulations();
        if (this.showTrendGraph) {
            // Plot manual changes onto the trend graph too
            this.addTrendPoint();
        }
    }

    resolveActiveScript(item: any): string {
        if (!item || !item.property) return '';
        
        // If there's a linked global script, fetch it
        if (item.property.linkedScriptId) {
            const scripts = this.projectService.getScripts();
            const linked = scripts.find((s: any) => s.id === item.property.linkedScriptId);
            if (linked && linked.code) {
                return linked.code;
            }
        }

        // Otherwise fallback to local script blocks
        const simType = item.property.selectedSimulationType || 'operation';
        if (simType === 'operation') {
            return item.property.operationScript || item.property.logicScript || '';
        } else if (simType === 'degradation') {
            return item.property.degradationScript || '';
        } else if (simType === 'prediction') {
            return item.property.predictionScript || '';
        }
        return '';
    }

    calculateSimulations() {
        this.componentOutputs = {};

        Object.values(this.viewItems).forEach((item: any) => {
            if (item.property) {
                const activeScript = this.resolveActiveScript(item);

                if (activeScript) {
                    try {
                        let resultValue = '';
                        const context = {
                            getTag: (name: string) => {
                                return this.tagInputs[name] !== undefined ? this.tagInputs[name] : 0;
                            },
                            setResult: (val: any) => {
                                resultValue = String(val);
                            }
                        };
                        const runScript = new Function('getTag', 'setResult', 'make', 'model', 'dataSheet', activeScript);
                        runScript(context.getTag, context.setResult, item.property.make, item.property.model, item.property.dataSheet);
                        this.componentOutputs[item.id] = {
                            name: item.name || item.id,
                            type: item.type,
                            result: resultValue || 'No output set'
                        };

                        this.updateDomTooltip(item.id, resultValue || 'No output set');

                    } catch (err) {
                        this.componentOutputs[item.id] = {
                            name: item.name || item.id,
                            type: item.type,
                            result: 'Error: ' + err.message
                        };
                        this.updateDomTooltip(item.id, 'Error executing simulation');
                    }
                }
            }
        });
    }

    updateDomTooltip(itemId: string, tooltipText: string) {
        const element = document.getElementById(itemId);
        if (element) {
            element.setAttribute('title', tooltipText);
            
            let titleEl: any = element.querySelector('title');
            if (!titleEl) {
                titleEl = <any>document.createElementNS('http://www.w3.org/2000/svg', 'title');
                element.appendChild(titleEl);
            }
            titleEl.textContent = tooltipText;
        }
    }

    hasGraph(itemId: string): boolean {
        const item = this.viewItems[itemId];
        return !!(item && item.property && item.property.graph);
    }

    showGraphForId(itemId: string) {
        const item = this.viewItems[itemId];
        if (item && item.property && item.property.graph) {
            this.activeGraphUrl = item.property.graph;
            this.activeGraphName = item.name || item.id;
            this.showGraphModal = true;
        }
    }

    closeGraphModal() {
        this.showGraphModal = false;
        this.activeGraphUrl = '';
        this.activeGraphName = '';
    }

    // Playback trend line logic
    onToggleTrendGraph() {
        if (!this.showTrendGraph) {
            this.stopPlayback();
        } else {
            this.resetSimulation();
        }
    }

    togglePlayback() {
        if (this.isPlaying) {
            this.stopPlayback();
        } else {
            this.isPlaying = true;
            this.playbackInterval = setInterval(() => {
                this.runSimulationTick();
            }, 1000);
        }
    }

    stopPlayback() {
        this.isPlaying = false;
        if (this.playbackInterval) {
            clearInterval(this.playbackInterval);
            this.playbackInterval = null;
        }
    }

    resetSimulation() {
        this.stopPlayback();
        this.tickCount = 0;
        this.simulationHistory = [];
        this.svgPath = '';
        this.svgAreaPath = '';

        // Restore start variables
        this.uniqueTags.forEach(tag => {
            this.tagInputs[tag] = this.getTagValue(tag);
        });

        this.calculateSimulations();
    }

    runSimulationTick() {
        this.tickCount++;

        // Advance simulation variables dynamically
        Object.keys(this.tagInputs).forEach(tag => {
            let base = this.tagInputs[tag] || 0;
            
            // Special continuously increasing variables
            if (tag === 'RunHours' || tag.toLowerCase().includes('time')) {
                this.tagInputs[tag] = base + 100;
            } else if (tag === 'StartCycles') {
                this.tagInputs[tag] = base + 25;
            } 
            // General fluctuating variables (Current, Flow, Level, Temp, etc)
            else {
                // If base is 0, give it a small starting kick so it can fluctuate
                if (base === 0) {
                    if (tag.toLowerCase().includes('level') || tag.toLowerCase().includes('percent')) base = 50;
                    else if (tag.toLowerCase().includes('flow')) base = 100;
                    else if (tag.toLowerCase().includes('current')) base = 10;
                    else base = 20;
                }
                
                // Add +/- 5% noise
                const noise = (Math.random() - 0.5) * (base * 0.1 + 1);
                this.tagInputs[tag] = Math.max(0, parseFloat((base + noise).toFixed(2)));
            }
        });

        this.calculateSimulations();
        this.addTrendPoint();
    }

    addTrendPoint() {
        const outputs = Object.values(this.componentOutputs);
        if (outputs.length > 0) {
            const val = this.extractNumericValue(outputs[0].result);
            this.simulationHistory.push({
                value: val,
                label: `Tick ${this.tickCount}`
            });

            // Keep the last 15 ticks for readability
            if (this.simulationHistory.length > 15) {
                this.simulationHistory.shift();
            }

            this.generateSvgPath();
        }
    }

    extractNumericValue(resultStr: string): number {
        if (!resultStr) return 0;
        
        // 1. Check percentage value
        const matchPercent = resultStr.match(/(\d+(?:\.\d+)?)\s*%/);
        if (matchPercent) {
            return parseFloat(matchPercent[1]);
        }

        // 2. Check fractional health score out of 100
        const matchSlash = resultStr.match(/(\d+(?:\.\d+)?)\s*\/\s*100/);
        if (matchSlash) {
            return parseFloat(matchSlash[1]);
        }

        // 3. Check specific efficiency term
        const matchEff = resultStr.match(/Efficiency:\s*(\d+(?:\.\d+)?)/i);
        if (matchEff) {
            return parseFloat(matchEff[1]);
        }

        // 4. Default to first decimal or integer match in string
        const matchNum = resultStr.match(/(\d+(?:\.\d+)?)/);
        if (matchNum) {
            return parseFloat(matchNum[1]);
        }

        return 0;
    }

    generateSvgPath() {
        if (this.simulationHistory.length < 2) {
            this.svgPath = '';
            this.svgAreaPath = '';
            return;
        }

        const width = 260; // Chart width (padding from x=30 to x=290)
        const height = 110; // Chart height (padding from y=20 to y=130)
        const xOffset = 30;
        const yOffset = 130; // 0 baseline is at y=130

        const maxX = this.simulationHistory.length - 1;
        let minY = 0;
        let maxY = 100; // default clamp top

        // Dynamically scale if values exceed 100
        this.simulationHistory.forEach(pt => {
            if (pt.value > maxY) {
                maxY = pt.value;
            }
        });

        const pointsStr = this.simulationHistory.map((pt, index) => {
            const x = xOffset + (index / maxX) * width;
            const ratio = (pt.value - minY) / (maxY - minY || 1);
            const y = yOffset - ratio * height;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        });

        this.svgPath = `M ${pointsStr.join(' L ')}`;
        
        // Close area path along baseline
        const firstX = xOffset;
        const lastX = xOffset + (maxX / maxX) * width;
        this.svgAreaPath = `${this.svgPath} L ${lastX.toFixed(1)},${yOffset} L ${firstX.toFixed(1)},${yOffset} Z`;
    }

    addOutput(item: string) {
        this.output.unshift(item);
    }

    close() {
        this.testerService.toggle(false);
    }
}
