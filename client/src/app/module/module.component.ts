import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild, ChangeDetectorRef, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Router } from '@angular/router';

import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

@Component({
  selector: 'app-module',
  templateUrl: './module.component.html',
  styleUrls: ['./module.component.scss']
})
export class ModuleComponent{
    private module: number;
    constructor(
        private router: Router,
        private translateService: TranslateService,
        private dialogRef: MatDialogRef<ModuleComponent>,
    ){}
    
    onDesign(){
        this.module = ModuleType.design;
        this.dialogRef.close({module: this.module,} as ModuleComponentResult);
    }

    onControls(){
        this.module = ModuleType.controls;
        this.dialogRef.close({module: this.module} as ModuleComponentResult);
    }

    onPerformance(){
        this.module = ModuleType.performance;
        this.dialogRef.close({module: this.module} as ModuleComponentResult);
    }

    onLifing(){
        this.module = ModuleType.lifing;
        this.dialogRef.close({module: this.module} as ModuleComponentResult);
    }

    onPrognostics(){
        this.module = ModuleType.prognostics;
        this.dialogRef.close({module: this.module} as ModuleComponentResult);
    }
}

export enum ModuleType{
    "design",
    "controls",
    "performance",
    "lifing",
    "prognostics"
} 

export interface ModuleComponentData{};

export interface ModuleComponentResult{
    module: number
};