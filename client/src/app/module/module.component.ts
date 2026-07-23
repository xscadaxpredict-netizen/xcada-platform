import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild, ChangeDetectorRef, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Router } from '@angular/router';

import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

import { AuthService } from '../_services/auth.service';
import { ToastrService } from 'ngx-toastr';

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
        private authService: AuthService,
        private toastr: ToastrService
    ){}
    
    private checkAccess(permission: string, moduleType: ModuleType) {
        if (!this.authService.hasPermission(permission)) {
            this.toastr.error(`You do not have access to the ${ModuleType[moduleType]} module.`);
            return;
        }
        this.module = moduleType;
        this.dialogRef.close({module: this.module} as ModuleComponentResult);
    }

    onDesign(){
        this.checkAccess('xcada:design', ModuleType.design);
    }

    onControls(){
        this.checkAccess('xcada:controls', ModuleType.controls);
    }

    onPerformance(){
        this.checkAccess('xcada:performance', ModuleType.performance);
    }

    onLifing(){
        this.checkAccess('xcada:lifing', ModuleType.lifing);
    }

    onPrognostics(){
        this.checkAccess('xcada:prognostics', ModuleType.prognostics);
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