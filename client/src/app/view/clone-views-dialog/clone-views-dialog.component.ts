import { Component, AfterViewInit, OnDestroy, OnInit, Inject } from '@angular/core';
import { MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA } from '@angular/material/legacy-dialog';
import { Subscription } from 'rxjs';
import { CloneViewDialogData } from '../view-list/view-list.component';
import { View, ViewModuleType } from '../../_models/hmi';

@Component({
    selector: 'app-clone-views-dialog',
    templateUrl: './clone-views-dialog.component.html',
    styleUrls: ['./clone-views-dialog.component.css']
})
export class CloneViewComponent implements OnInit {
    groups = undefined;
    designView: View[];
    constrolsView: View[];

    constructor(
        private dialogRef: MatDialogRef<CloneViewComponent>,
        @Inject(MAT_DIALOG_DATA) public data: CloneViewDialogData
    ){}

    ngOnInit(): void {
        this.designView = this.data.design.views;
        this.constrolsView = this.data.controls.views;

        this.groups = [{
            'name': 'Design',
            'views': this.designView,
            'enabled': this.data.design.enabled
        },
        {
            'name': 'Controls',
            'views': this.constrolsView,
            'enabled': this.data.controls.enabled
        }]
    }
    onCloneView(v:View){
        this.dialogRef.close(v);
    }

    onNoClick(){
        this.dialogRef.close();
    }
}
