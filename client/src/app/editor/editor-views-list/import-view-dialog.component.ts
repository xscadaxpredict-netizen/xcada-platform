import { Component, Inject, OnInit } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import { ProjectService } from '../../_services/project.service';

@Component({
    selector: 'app-import-view-dialog',
    template: `
        <h1 mat-dialog-title>Import View</h1>
        <div mat-dialog-content style="min-width: 300px;">
            <p style="font-size: 14px; margin-bottom: 20px;">Upload an XCADA View JSON file from your computer.</p>
        </div>
        <div mat-dialog-actions style="float: right;">
            <button mat-button (click)="onNoClick()">Cancel</button>
            <button mat-raised-button color="primary" [mat-dialog-close]="{ type: 'file' }">Proceed</button>
        </div>
    `
})
export class ImportViewDialogComponent {
    
    constructor(
        public dialogRef: MatDialogRef<ImportViewDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: any
    ) {}

    onNoClick(): void {
        this.dialogRef.close();
    }
}
