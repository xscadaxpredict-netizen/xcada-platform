import { Component, Inject } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';

@Component({
    selector: 'app-export-view-dialog',
    template: `
        <h1 mat-dialog-title>Export View</h1>
        <div mat-dialog-content>
            <p>Do you want to export the view <b>{{data.name}}</b>?</p>
            <mat-checkbox [(ngModel)]="saveAsBlueprint">Save as Blueprint</mat-checkbox>
            <p style="font-size: 12px; color: #888; margin-top: 5px;">
                Blueprints allow you to easily create new designs based on this view in the future.
            </p>
        </div>
        <div mat-dialog-actions style="float: right;">
            <button mat-button (click)="onNoClick()">Cancel</button>
            <button mat-raised-button color="primary" [mat-dialog-close]="{ saveAsBlueprint: saveAsBlueprint }">Export</button>
        </div>
    `
})
export class ExportViewDialogComponent {
    saveAsBlueprint = true;

    constructor(
        public dialogRef: MatDialogRef<ExportViewDialogComponent>,
        @Inject(MAT_DIALOG_DATA) public data: { name: string }
    ) {}

    onNoClick(): void {
        this.dialogRef.close();
    }
}
