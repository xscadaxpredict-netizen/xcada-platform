import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild, ChangeDetectorRef, ElementRef, Inject, Output, EventEmitter } from '@angular/core';
import { Subject, Subscription, takeUntil } from 'rxjs';
import { ActivatedRoute, Route } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Router } from '@angular/router';

import { MatLegacyDialog as MatDialog, MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA  } from '@angular/material/legacy-dialog';
import { ModuleComponent } from '../../module/module.component';
import { ModuleType, ModuleComponentData, ModuleComponentResult } from '../../module/module.component';
import { DocProfile, View, ViewModuleType, ViewType } from '../../_models/hmi';
import { ViewPropertyComponent, ViewPropertyType } from '../../editor/view-property/view-property.component';
import { ProjectService } from '../../_services/project.service';
import { Hmi } from '../../_models/hmi';
import { Utils } from '../../_helpers/utils';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../gui-helpers/confirm-dialog/confirm-dialog.component';
import { HmiService } from '../../_services/hmi.service';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { EditNameComponent, EditNameData } from '../../gui-helpers/edit-name/edit-name.component';
import { CloneViewComponent } from '../clone-views-dialog/clone-views-dialog.component';
import { ImportViewDialogComponent } from '../../editor/editor-views-list/import-view-dialog.component';
import { AutomateDesignDialogComponent } from '../automate-design-dialog/automate-design-dialog.component';
import { WindowRef } from '../../_helpers/windowref';
import { ResourcesService } from '../../_services/resources.service';

@Component({
  selector: 'app-view-list',
  templateUrl: './view-list.component.html',
  styleUrls: ['./view-list.component.css']
})
export class ViewListComponent implements OnInit, OnDestroy{

    moduleName: string;
    viewModuleType: ViewModuleType;
    errorMsg: String; 
    isLoading: boolean = false;
    viewList: View[] = [];
    hmi: Hmi = new Hmi();
    subscriptionLoad: Subscription;
    renderSvg: SafeHtml;
    currentView: View;
    standardDesigns: string[] = [];
    @ViewChild('viewFileImportInput', {static: false}) viewFileImportInput: any;
    @ViewChild('excelFileImportInput', {static: false}) excelFileImportInput: any;
    private destroy = new Subject<void>(); 

    constructor(
        private router: Router,
        private winRef: WindowRef,
        private route: ActivatedRoute,
        private sanitizer: DomSanitizer,
        private translateService: TranslateService,
        private changeDetector: ChangeDetectorRef,
        private projectService: ProjectService, 
        private hmiService: HmiService,
        private resourcesService: ResourcesService,
        private dialog: MatDialog,
    ){}

    ngOnInit(): void {
        this.resourcesService.getStandardDesigns().subscribe(designs => {
            this.standardDesigns = designs || [];
        });

        const dialogRef = this.dialog.open<ModuleComponent, ModuleComponentData, ModuleComponentResult>(ModuleComponent,{
            disableClose: true
        });

        dialogRef.afterClosed().pipe(takeUntil(this.destroy)).subscribe({
            next: (res)=>{
                if(!res){    
                    console.error("Error: res undefined");
                    return;
                }
                this.moduleName = ModuleType[res.module];
                if(this.moduleName === "design"){
                    this.moduleName = "design";
                    this.viewModuleType = ViewModuleType.design;
                    this.hmiService.onModuleSelection.next(this.viewModuleType);
                    localStorage.setItem('@xcada.webmodule.currentmodule', this.viewModuleType.toString());
                }
                else if(this.moduleName === "controls"){
                    this.moduleName = "controls";
                    this.viewModuleType = ViewModuleType.controls;
                    this.hmiService.onModuleSelection.next(this.viewModuleType);
                    localStorage.setItem('@xcada.webmodule.currentmodule', this.viewModuleType.toString());
                }

                this.onFiltersLoadViewList();
            },
            error: (err: any)=>{
                this.errorMsg = err;
                console.error(`Error: ${this.errorMsg}`);
            }
        })
    }

    ngAfterViewInit() {
        let hmi = this.projectService.getHmi()
        if(hmi){
            this.onLoadViews();
        }
        this.subscriptionLoad = this.projectService.onLoadHmi.pipe(takeUntil(this.destroy)).subscribe({
            next: (load)=>{
                this.onLoadViews(); 
            },
            error: ()=>{
                console.error('Error: loadViews');
            }
        })
        this.changeDetector.detectChanges();
    }

    ngOnDestroy(): void {
        this.destroy.next();
        this.destroy.complete();
    }

    async onNewView() {
        if (!await this.projectService.canCreatePlatformResource('views')) {
            return;
        }
        let dialogRef = this.dialog.open(ViewPropertyComponent, {
            position: { top: '30px' },
            data: <ViewPropertyType & { newView: boolean}> {
                name: '',
                profile: new DocProfile(),
                type: ViewType.svg,
                existingNames: this.hmi.views.map((v) => v.name),
                newView: true
            }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                let view = new View(Utils.getShortGUID('v_'), result.type, result.name);
                view.moduleType = ViewModuleType.design;
                if(this.viewModuleType){
                    view.moduleType = this.viewModuleType;
                }
                view.profile = result.profile;
                this.saveView(view);
            }
        });
    }

    onImportStandardDesign(templateName: string) {
        fetch(`/assets/templates/${templateName}.json`)
            .then(res => res.json())
            .then(viewData => {
                this.importBlueprint(viewData);
            })
            .catch(err => {
                console.error('Error importing standard design:', err);
                alert('Could not load standard design template.');
            });
    }
    
    onOpenView(view: View) {
        if(!view){
            console.log("Error: view not found");
            return;
        }
        let viewName: string = view.name;
        localStorage.setItem('@frango.webeditor.currentview', viewName);
        this.router.navigate(['/home'],{
            queryParams:{
                viewName: viewName
            }
        });
    }

    onLoadViews() {
        this.isLoading = true;
        let hmi = this.projectService.getHmi();
        if(hmi){
            this.hmi = hmi;
            this.onFiltersLoadViewList();
        }
        this.isLoading = false;
    }

    onFiltersLoadViewList() {
        this.isLoading = true;
        this.viewList = this.hmi.views.filter((item)=>{ 
            let itemModule = item.moduleType;
            if (itemModule === undefined || itemModule === null) {
                itemModule = ViewModuleType.design;
            }
            return itemModule === this.viewModuleType; 
        });
        this.isLoading = false;
    }

    onDeleteView(view: View) {
        let msg = '';
        this.translateService.get('msg.view-remove', { value: view.name }).subscribe((txt: string) => { msg = txt; });
        let dialogRef = this.dialog.open(ConfirmDialogComponent, {
            position: { top: '60px' },
            data: <ConfirmDialogData> { msg: this.translateService.instant('msg.view-remove', { value: view.name }) }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result && this.viewList) {
                this.projectService.removeView(view);
                this.hmi.views = this.hmi.views.filter((item)=>{ return item.id !== view.id});
                this.onFiltersLoadViewList();
            }
        });
    }

    onSelectModule() {
        const dialogRef = this.dialog.open<ModuleComponent, ModuleComponentData, ModuleComponentResult>(ModuleComponent,{
            disableClose: true
        });

        dialogRef.afterClosed().subscribe({
            next: (res)=>{
                if(!res){    
                    console.error("Error: res undefined");
                    return;
                }
                this.moduleName = ModuleType[res.module];
                if(this.moduleName === "design"){
                    this.moduleName = "design";
                    this.viewModuleType = ViewModuleType.design;
                    this.hmiService.onModuleSelection.next(this.viewModuleType);
                    localStorage.setItem('@xcada.webmodule.currentmodule', this.viewModuleType.toString());
                }
                else if(this.moduleName === "controls"){
                    this.moduleName = "controls";
                    this.viewModuleType = ViewModuleType.controls;
                    this.hmiService.onModuleSelection.next(this.viewModuleType);
                    localStorage.setItem('@xcada.webmodule.currentmodule', this.viewModuleType.toString());
                }

                /**
                 * Handle further module selection.
                 */
                this.onFiltersLoadViewList();
            },
            error: (err: any)=>{
                this.errorMsg = err;
                console.error(`Error: ${this.errorMsg}`);
            }
        })
    }

    onGetSvgContent(view: View): SafeHtml {
        const THUMB_HEIGHT = 150;
        let svgContent = view.svgcontent || '';

        // If it’s escaped like your example: \" and \n
        svgContent = svgContent
            .replace(/\\n/g, '\n')
            .replace(/\\"/g, '"');

        // Optional: tweak black background rects
        svgContent = svgContent.replace(
            /<rect[^>]*fill="#000000"[^>]*>/gi,
            tag => tag.replace(/fill="#000000"/gi, 'fill="#ffffff"')
        );

        svgContent = svgContent.replace(/<svg([^>]*?)>/i, (match, attrs) => {
            let newAttrs = attrs;

            const widthMatch = attrs.match(/width="([^"]+)"/i);
            const heightMatch = attrs.match(/height="([^"]+)"/i);

            if (widthMatch && heightMatch) {
            const origW = parseFloat(widthMatch[1]);
            const origH = parseFloat(heightMatch[1]);

                if (origW && origH) {
                    const newH = THUMB_HEIGHT;
                    const newW = (origW / origH) * newH; // keep aspect ratio

                    // overwrite width/height on the root <svg>
                    newAttrs = newAttrs.replace(/width="[^"]*"/i, `width="${newW}"`);
                    newAttrs = newAttrs.replace(/height="[^"]*"/i, `height="${newH}"`);

                    // optional but nice: add viewBox so it stays crisp/responsive
                    if (!/viewBox="/i.test(newAttrs)) {
                    newAttrs += ` viewBox="0 0 ${origW} ${origH}"`;
                    }

                    // optional background
                    if (!/style="/i.test(newAttrs)) {
                    newAttrs += ` style="background:white"`;
                    }
                }
            }

            return `<svg${newAttrs}>`;
        });

        return this.sanitizer.bypassSecurityTrustHtml(svgContent);
    }

    private getPlatformBaseUrl() {
        let hostname = window.location.hostname;
        hostname = hostname.replace(/^(p|project)-[a-zA-Z0-9_-]+\./i, '');
        let port = window.location.port ? ':' + window.location.port : '';
        return window.location.protocol + "//" + hostname + port;
    }

    onProjects(){
        if (window.opener) {
            window.opener.location.href = this.getPlatformBaseUrl() + "/platform/projects";
            window.close();
            window.location.href = this.getPlatformBaseUrl() + "/platform/projects";
        } else {
            window.location.href = this.getPlatformBaseUrl() + "/platform/projects";
        }
    }

    async onSelectCloneView(){
        if (!await this.projectService.canCreatePlatformResource('views')) {
            return;
        }
        let designViews: View[] = this.hmi.views.filter((v)=>{ 
            return v.moduleType === ViewModuleType.design || v.moduleType === undefined || v.moduleType === null; 
        });
        let controlViews: View[] = this.hmi.views.filter((v)=>{ return v.moduleType === ViewModuleType.controls });
        let dialogRef = this.dialog.open(CloneViewComponent, {
            position: { top: '30px' },
            data:<CloneViewDialogData> {
                design: {
                    views: designViews,
                    enabled: true,
                },
                controls:{
                    views: controlViews,
                    enabled: this.viewModuleType === ViewModuleType.controls ? true : false,
                },
            }
        })

        dialogRef.afterClosed().subscribe({
            next:(res)=>{
                if(res) { this.onCloneView(res); }
            },
            error:(err)=>{
                console.error(`err ${err}`);
            }
        })
    }

    /**
     * 
     * @param view 
     */
    async onCloneView(view: View){
        if (!await this.projectService.canCreatePlatformResource('views')) {
            return;
        }
        if (view) {
            let nn = 'View_';
            let idx = 1;
            for (idx = 1; idx < this.hmi.views.length + 2; idx++) {
                let found = false;
                for (var i = 0; i < this.hmi.views.length; i++) {
                    if (this.hmi.views[i].name === nn + idx) {
                        found = true;
                        break;
                    }
                }
                if (!found) {break;}
            }
            let contentStr = JSON.stringify(view);
            if (this.winRef.nativeWindow.svgEditor) {
                let torename = { content: contentStr, id: '' };
                let idrenamed = [];
                for (let key in view.items) {
                    torename.id = key;
                    let newid = this.winRef.nativeWindow.svgEditor.renameSvgExtensionId(torename);
                    idrenamed.push(newid);
                }
                contentStr = this.winRef.nativeWindow.svgEditor.renameAllSvgExtensionId(torename.content, idrenamed);
            } else {
                for (let key in view.items) {
                    let prefix = key.split('_')[0] || 'svg';
                    let newid = prefix + '_' + Utils.getShortGUID();
                    contentStr = contentStr.split(key).join(newid);
                }
            }
            let v: View = JSON.parse(contentStr);
            v.id = 'v_' + Utils.getShortGUID();
            v.name = nn + idx;
            v.moduleType = this.viewModuleType
            if(!v.moduleType){ v.moduleType = ViewModuleType.design }
            this.saveView(v);
        }
    }

    /**
     * 
     * @param view 
     */
    onRenameView(view: View){
        let existingName: String[] = this.hmi.views.filter((v) => v.id !== view.id).map((v) => v.name);
        let dialogRef = this.dialog.open(EditNameComponent, {
            disableClose: true,
            position: { top: '60px' },
            data: <EditNameData> {
                title: this.translateService.instant('dlg.docname-title'),
                name: view.name,
                exist: existingName
            }
        });
        dialogRef.afterClosed().subscribe(result => {
            if (result && result.name) {
                view.name = result.name;
                this.projectService.setView(view, false);
            }
        });
    }

    private saveView(view: View, notify = false) {
        this.projectService.setView(view, notify);
        this.onFiltersLoadViewList();
    }

    isDesignModule(): boolean {
        return this.viewModuleType === ViewModuleType.design || this.viewModuleType === undefined || this.viewModuleType === null;
    }

    onImportView() {
        let dialogRef = this.dialog.open(ImportViewDialogComponent, {
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                if (result.type === 'file') {
                    let ele = document.getElementById('viewFileUpload') as HTMLElement;
                    ele.click();
                } else if (result.type === 'blueprint' && result.blueprint) {
                    this.importBlueprint(result.blueprint);
                }
            }
        });
    }

    onAutomateDesign() {
        let dialogRef = this.dialog.open(AutomateDesignDialogComponent, {
            position: { top: '60px' },
            width: '90vw',
            maxWidth: '90vw',
            height: '90vh'
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result && result.view) {
                let view = result.view;
                let idx = 1;
                let startname = view.name;
                let existView = null;
                while (existView = this.hmi.views.find((v) => v.name === view.name)) {
                    view.name = startname + '_' + idx++;
                }
                view.id = 'v_' + Utils.getShortGUID();
                view.moduleType = this.viewModuleType;
                if(!view.moduleType){ view.moduleType = ViewModuleType.design }
                
                this.hmi.views.push(view);
                this.saveView(view);
            }
        });
    }

    importBlueprint(view: any) {
        if (this.projectService.verifyView(view)) {
            let idx = 1;
            let startname = view.name;
            let existView = null;
            while (existView = this.hmi.views.find((v) => v.name === view.name)) {
                view.name = startname + '_' + idx++;
            }
            view.id = 'v_' + Utils.getShortGUID();
            view.moduleType = this.viewModuleType;
            if(!view.moduleType){ view.moduleType = ViewModuleType.design }
            this.hmi.views.push(view);
            this.saveView(view);
        }
    }

    onViewFileChangeListener(event) {
        let text = [];
        let files = event.srcElement.files;
        let input = event.target;
        let reader = new FileReader();
        reader.onload = (data) => {
            let view = JSON.parse(reader.result.toString());
            if (this.projectService.verifyView(view)) {
                let idx = 1;
                let startname = view.name;
                let existView = null;
                while (existView = this.hmi.views.find((v) => v.name === view.name)) {
                    view.name = startname + '_' + idx++;
                }
                view.id = 'v_' + Utils.getShortGUID();
                view.moduleType = this.viewModuleType;
                if(!view.moduleType){ view.moduleType = ViewModuleType.design }
                this.hmi.views.push(view);
                this.saveView(view);
            }
        };

        reader.onerror = function() {
            let msg = 'Unable to read ' + input.files[0];
            alert(msg);
        };
        reader.readAsText(input.files[0]);
        this.viewFileImportInput.nativeElement.value = null;
    }

}

export interface CloneViewDialogData {
    design: {
        views: View[] ;
        enabled: boolean;
    },
    controls: {
        views: View[];
        enabled: boolean;
    }
}
