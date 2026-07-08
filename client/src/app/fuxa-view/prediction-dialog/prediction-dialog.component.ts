import { Component, Inject, OnInit } from '@angular/core';
import { MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA, MatLegacyDialogRef as MatDialogRef } from '@angular/material/legacy-dialog';
import { ProjectService } from '../../_services/project.service';
import { HmiService } from '../../_services/hmi.service';

@Component({
    selector: 'app-prediction-dialog',
    templateUrl: './prediction-dialog.component.html',
    styleUrls: ['./prediction-dialog.component.css']
})
export class PredictionDialogComponent implements OnInit {

    domain: string = '';
    
    // Domain specific inputs
    electrical = { voltage: null, current: null, resistance: null };
    mechanical = { mass: null, velocity: null, friction: null };
    fluids = { pressure: null, volume: null, temperature: null };
    
    predictionResult: string = '';

    isCustomScript = false;
    make = '';
    model = '';
    graph = '';
    logicScript = '';
    customTags: string[] = [];
    tagInputs: { [key: string]: any } = {};

    constructor(
        public dialogRef: MatDialogRef<PredictionDialogComponent>,
        private projectService: ProjectService,
        private hmiService: HmiService,
        @Inject(MAT_DIALOG_DATA) public data: any) { }

    ngOnInit(): void {
        const settings = this.data.settings;
        if (settings && settings.property && settings.property.logicScript) {
            this.isCustomScript = true;
            this.make = settings.property.make || '';
            this.model = settings.property.model || '';
            this.graph = settings.property.graph || '';
            this.logicScript = settings.property.logicScript;
            
            // Extract tag names
            const regex = /getTag\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
            const tagsSet = new Set<string>();
            let match;
            while ((match = regex.exec(this.logicScript)) !== null) {
                tagsSet.add(match[1]);
            }
            this.customTags = Array.from(tagsSet);
            
            // Populate inputs with active values
            this.customTags.forEach(tag => {
                this.tagInputs[tag] = this.getTagValue(tag);
            });
        }
    }

    getTagValue(tagName: string): any {
        const devices = Object.values(this.projectService.getDevices());
        for (const device of devices as any[]) {
            if (device.tags) {
                for (const tag of Object.values(device.tags) as any[]) {
                    if (tag.name === tagName || tag.id === tagName) {
                        const valObj = this.hmiService.variables[tag.id];
                        const val = valObj ? valObj.value : (tag.value || 0);
                        return isNaN(Number(val)) ? val : Number(val);
                    }
                }
            }
        }
        return 0;
    }

    onNoClick(): void {
        this.dialogRef.close();
    }

    predict(): void {
        if (this.domain === 'Electrical') {
            if (this.electrical.voltage && this.electrical.current) {
                const power = this.electrical.voltage * this.electrical.current;
                this.predictionResult = `Predicted Power: ${power} Watts`;
            } else if (this.electrical.current && this.electrical.resistance) {
                const voltage = this.electrical.current * this.electrical.resistance;
                this.predictionResult = `Predicted Voltage Drop: ${voltage} Volts`;
            } else {
                this.predictionResult = 'Please enter at least Voltage and Current.';
            }
        } else if (this.domain === 'Mechanical') {
            if (this.mechanical.mass && this.mechanical.velocity) {
                const kineticEnergy = 0.5 * this.mechanical.mass * Math.pow(this.mechanical.velocity, 2);
                this.predictionResult = `Kinetic Energy: ${kineticEnergy} Joules`;
            } else {
                this.predictionResult = 'Please enter Mass and Velocity.';
            }
        } else if (this.domain === 'Fluids') {
            if (this.fluids.pressure && this.fluids.volume && this.fluids.temperature) {
                const nR = (this.fluids.pressure * this.fluids.volume) / this.fluids.temperature;
                this.predictionResult = `n*R value (Ideal Gas): ${nR.toFixed(2)}`;
            } else {
                this.predictionResult = 'Please enter Pressure, Volume, and Temperature.';
            }
        } else {
            this.predictionResult = 'Please select a domain first.';
        }
    }

    runCustomScript(): void {
        try {
            const context = {
                getTag: (name: string) => {
                    return this.tagInputs[name] !== undefined ? this.tagInputs[name] : 0;
                },
                setResult: (val: any) => {
                    this.predictionResult = val;
                }
            };
            
            const runScript = new Function('getTag', 'setResult', this.logicScript);
            runScript(context.getTag, context.setResult);
        } catch (err) {
            this.predictionResult = 'Error executing script: ' + err.message;
        }
    }
}

