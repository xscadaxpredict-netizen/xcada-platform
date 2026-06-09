import { Component, Inject, OnInit } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import { ProjectService } from '../../_services/project.service';

@Component({
    selector: 'app-import-view-dialog',
    template: `
        <h1 mat-dialog-title>Import View</h1>
        <div mat-dialog-content style="min-width: 300px;">
            <mat-radio-group [(ngModel)]="importType" style="display: flex; flex-direction: column; gap: 15px;">
                <mat-radio-button value="file">
                    Upload from File
                    <p style="font-size: 12px; color: #888; margin: 0;">Upload a FUXA View JSON file from your computer.</p>
                </mat-radio-button>
                <mat-radio-button value="blueprint">
                    Select Blueprint
                    <p style="font-size: 12px; color: #888; margin: 0;">Create a new view from a previously saved blueprint.</p>
                </mat-radio-button>
            </mat-radio-group>

            <div *ngIf="importType === 'blueprint'" style="margin-top: 20px;">
                <mat-form-field appearance="fill" style="width: 100%;">
                    <mat-label>Available Blueprints</mat-label>
                    <mat-select [(ngModel)]="selectedBlueprint">
                        <mat-option *ngFor="let bp of blueprints" [value]="bp">
                            {{ bp.name || 'Unnamed Blueprint' }}
                        </mat-option>
                    </mat-select>
                </mat-form-field>
                <div *ngIf="blueprints.length === 0" style="color: #888; font-size: 12px; margin-top: -10px;">
                    No blueprints found. Export a view and check "Save as Blueprint" to create one.
                </div>
            </div>
        </div>
        <div mat-dialog-actions style="float: right;">
            <button mat-button (click)="onNoClick()">Cancel</button>
            <button mat-raised-button color="primary" [disabled]="importType === 'blueprint' && !selectedBlueprint" [mat-dialog-close]="{ type: importType, blueprint: selectedBlueprint }">Proceed</button>
        </div>
    `
})
export class ImportViewDialogComponent implements OnInit {
    importType: 'file' | 'blueprint' = 'file';
    blueprints: any[] = [];
    selectedBlueprint: any = null;

    constructor(
        public dialogRef: MatDialogRef<ImportViewDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: any,
        private projectService: ProjectService
    ) {}

    ngOnInit() {
        this.projectService.getBlueprints().subscribe({
            next: (data) => {
                this.blueprints = data || [];
            },
            error: (err) => {
                console.error('Error fetching blueprints', err);
            }
        });
    }

    onNoClick(): void {
        this.dialogRef.close();
    }
}
