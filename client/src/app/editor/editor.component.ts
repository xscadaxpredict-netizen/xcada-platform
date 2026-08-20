/* eslint-disable @angular-eslint/component-class-suffix */
import { Component, Inject, OnInit, OnDestroy, AfterViewInit, ViewChild, ViewContainerRef, ComponentFactoryResolver, ElementRef } from '@angular/core';
import { ChangeDetectorRef } from '@angular/core';
import { MatLegacyDialog as MatDialog, MatLegacyDialogRef as MatDialogRef, MAT_LEGACY_DIALOG_DATA as MAT_DIALOG_DATA} from '@angular/material/legacy-dialog';
import { MatDrawer } from '@angular/material/sidenav';
import { DomSanitizer } from '@angular/platform-browser';
import { MatIconRegistry } from '@angular/material/icon';
import { MatLegacyMenuTrigger as MatMenuTrigger } from '@angular/material/legacy-menu';
import { Subject, Subscription, switchMap, takeUntil } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';

//custom attributes 
import { AddCustomAttrDialogComponent } from './add-custom-attr-dialog/add-custom-attr-dialog.component';


import { ProjectService, SaveMode } from '../_services/project.service';
import { Hmi, View, GaugeSettings, SelElement, LayoutSettings, ViewType, ISvgElement, GaugeProperty, DocProfile, ViewModuleType } from '../_models/hmi';
import { WindowRef } from '../_helpers/windowref';
import { GaugePropertyComponent, GaugeDialogType, GaugePropertyData } from '../gauges/gauge-property/gauge-property.component';

import { GaugesManager } from '../gauges/gauges.component';
import { GaugeBaseComponent } from '../gauges/gauge-base/gauge-base.component';
import { Utils } from '../_helpers/utils';
import { Define } from '../_helpers/define';
import { LibImagesComponent } from '../resources/lib-images/lib-images.component';

import { BagPropertyComponent } from '../gauges/controls/html-bag/bag-property/bag-property.component';
import { SliderPropertyComponent } from '../gauges/controls/slider/slider-property/slider-property.component';
import { HtmlInputComponent } from '../gauges/controls/html-input/html-input.component';
import { HtmlButtonComponent } from '../gauges/controls/html-button/html-button.component';
import { HtmlSelectComponent } from '../gauges/controls/html-select/html-select.component';
import { ValueComponent } from '../gauges/controls/value/value.component';
import { GaugeProgressComponent } from '../gauges/controls/gauge-progress/gauge-progress.component';
import { GaugeSemaphoreComponent } from '../gauges/controls/gauge-semaphore/gauge-semaphore.component';
import { HtmlSwitchPropertyComponent } from '../gauges/controls/html-switch/html-switch-property/html-switch-property.component';

import { GridsterItem } from 'angular-gridster2';
import { CardConfigComponent, CardConfigType } from './card-config/card-config.component';
import { FlowDefinitionComponent } from './flow-definition/flow-definition.component';
import { CardsViewComponent } from '../cards-view/cards-view.component';
import { IElementPreview } from './svg-selector/svg-selector.component';
import { TagIdRef, TagsIdsConfigComponent, TagsIdsData } from './tags-ids-config/tags-ids-config.component';
import { UploadFile } from '../_models/project';
import { ViewPropertyComponent, ViewPropertyType } from './view-property/view-property.component';
import { HtmlImageComponent } from '../gauges/controls/html-image/html-image.component';
import { ImportViewDialogComponent } from './editor-views-list/import-view-dialog.component';
import { LibWidgetsService } from '../resources/lib-widgets/lib-widgets.service';
import { PipePropertyData } from '../gauges/controls/pipe/pipe-property/pipe-property.component';
import { MapsViewComponent } from '../maps/maps-view/maps-view.component';
import { KioskWidgetsComponent } from '../resources/kiosk-widgets/kiosk-widgets.component';
import { ResourcesService } from '../_services/resources.service';


import { BomModalComponent } from './bom/bom-selector.component';
import { GaugesUtils } from '../gauges/gauges-utils';
import { Router } from '@angular/router';


declare var Gauge: any;

declare var $: any;
declare var mypathseg: any;         ///< svg-editor component
declare var mybrowser: any;
declare var mysvgutils: any;
declare var myselect: any;
declare var mydraw: any;
declare var initContextmenu: any;
declare var mysvgcanvas: any;
declare var mysvgeditor: any;


@Component({
    templateUrl: 'editor.component.html',
    styleUrls: ['editor.component.css']
})

export class EditorComponent implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild('gaugepanel', {static: false}) gaugePanelComponent: GaugeBaseComponent;
    @ViewChild('viewFileImportInput', {static: false}) viewFileImportInput: any;
    @ViewChild('cardsview', {static: false}) cardsview: CardsViewComponent;
    @ViewChild('sidePanel', {static: false}) sidePanel: MatDrawer;
    @ViewChild('svgSelectorPanel', {static: false}) svgSelectorPanel: MatDrawer;
    @ViewChild('referencePanel') referencePanel: MatDrawer;
    @ViewChild('flowDefinitionPanel') flowDefinitionPanel: MatDrawer;
    @ViewChild(FlowDefinitionComponent) flowDefinitionComponent: FlowDefinitionComponent;
    @ViewChild('svgpreview', {static: false}) svgPreview: ElementRef;
    @ViewChild('mapsView', {static: false}) mapsView: MapsViewComponent;
    @ViewChild('paletteMenuTrigger', {static: false}) paletteMenuTrigger: MatMenuTrigger;



// custom attributes section
    customAttrsPanelOpen = false;

    // Helper to get the selected GaugeSettings instance safely
    get selectedWidget(): GaugeSettings | null {
    return this.selectedElement ? this.getGaugeSettings(this.selectedElement) : null;
    }

    // Add this helper method here
    objectKeys(obj: any): string[] {
        return obj ? Object.keys(obj) : [];
    }

    // Get customAttributes dictionary for selected widget or empty object
    get customAttributes(): { [key: string]: any } {
        const widget = this.selectedWidget;
        if (!widget) {return {};}
        if (!widget.customAttributes) {
            widget.customAttributes = {};
        }
        return widget.customAttributes;
    }



    






    // Returns keys of customAttributes dictionary
    customAttributesKeys(): string[] {
    return Object.keys(this.customAttributes);
    }

    openAddAttrModal() {
        console.log('hi hello',this.selectedWidget?.id);

        if (!this.selectedWidget) {return;}

        // Open Angular Material Dialog
        const dialogRef = this.dialog.open(AddCustomAttrDialogComponent, {
            width: '1000px',
            data: { 
                widget: this.selectedWidget,
                svgElements: this.svgElements  // ✅ pass your main svgElements list
            }
        });

        dialogRef.afterClosed().subscribe(result => {
            console.log('Dialog Result:', result);

            // If no attributes were added or dialog was cancelled
            if (!result || result.length === 0) {return;}

            // Ensure we have a selected widget
            if (!this.selectedWidget) {
                console.error('No selected widget found.');
                return;
            }

            // Ensure customAttributes exists
            if (!this.selectedWidget.customAttributes) {
                this.selectedWidget.customAttributes = {};
            }

            // Add each attribute safely
            result.forEach(attr => {
                if (!attr.name) {
                    console.error("Attribute name missing for:", attr);
                    return;
                }

                // ✅ Store both UNIT(type) and VALUE
                this.selectedWidget.customAttributes[attr.name] = {
                    type: attr.type ?? "",
                    value: attr.value ?? ""
                };
            });

            console.log('Updated Widget Custom Attributes:', this.selectedWidget.customAttributes);

            
            });
            
    }
// custom attributes section

    svgElementSelected: ISvgElement = null;
    svgElements: ISvgElement[] = [];
    gaugeDialogType = GaugeDialogType;
    gaugeDialog = { type: null, data: null };
    reloadGaugeDialog: boolean;
    // custom filtering 


    
    readonly colorDefault = { fill: '#FFFFFF', stroke: '#000000' };
    fonts = Define.fonts;
    isLoading = true;
    editorModeType = EditorModeType;
    editorMode: EditorModeType = EditorModeType.SVG;
    defaultColor = Utils.defaultColor;
    colorFill = this.colorDefault.fill;
    colorStroke = this.colorDefault.stroke;
    currentView: View = null;
    currentModuleType: ViewModuleType;
    hmi: Hmi = new Hmi();// = {_id: '', name: '', networktype: '', ipaddress: '', maskaddress: '' };
    currentMode = '';
    isFlowDefinitionActive = false;
    setModeParam: string | any;
    imagefile: string;
    ctrlInitParams: any;
    gridOn = false;
    isAnySelected = false;
    selectedElement: SelElement = new SelElement();
    panelsState: PanelsStateType = {
        enabled: false,
        panelView: true,
        panelViewHeight: 200,
        panelGeneral: true,
        panelElectricalToolKit: false,
        panelElectricalBasic: false,
        panelElectricalControls: false,
        panelswitchingcontrol:false,
        panelGeneralToolkit:false,
        panelHidrecToolKit: false,
        panelHidrecGeneral: false,
        panelHidrecControls: false,
        panelHidrecWidgets: false,
        panelHidrecComponents: false,
        panelC: true,
        panelD: true,
        panelS: true,
        panelWidgets: true,
    };
    panelPropertyIdOpenState: boolean;
    panelPropertyTransformOpenState: boolean;
    panelAlignOpenState: boolean;
    panelFillOpenState: boolean;
    panelEventOpenState: boolean;
    panelMarkerOpenState: boolean;
    panelHyperlinkOpenState: boolean;

    private isSavingViewContent = false;
    gaugeSettingsHide: boolean = false;
    gaugeSettingsLock: boolean = false;

    dashboard: Array<GridsterItem>;
    cardViewType = ViewType.cards;
    svgViewType = ViewType.svg;
    mapsViewType = ViewType.maps;
    standardDesigns: string[] = [];
    // custom
    shapesGrps = [];
    normalShapeGroups = [];
    electricalShapeGroups = [];
    hidrecShapeGroups = [];
    private gaugesRef = {};

    private subscriptionSave: Subscription;
    private subscriptionLoad: Subscription;
    private destroy$ = new Subject<void>();

    constructor(private projectService: ProjectService,
        private winRef: WindowRef,
        public dialog: MatDialog,
        private router: Router,
        private changeDetector: ChangeDetectorRef,
        private translateService: TranslateService,
        public gaugesManager: GaugesManager,
        private viewContainerRef: ViewContainerRef,
        private resolver: ComponentFactoryResolver,
        private resourcesService: ResourcesService,
        private libWidgetsService: LibWidgetsService,
        private mdIconRegistry: MatIconRegistry,
        private sanitizer: DomSanitizer) {
        mdIconRegistry.addSvgIcon('group', sanitizer.bypassSecurityTrustResourceUrl('/assets/images/group.svg'));
        mdIconRegistry.addSvgIcon('to_bottom', sanitizer.bypassSecurityTrustResourceUrl('/assets/images/to-bottom.svg'));
        mdIconRegistry.addSvgIcon('to_top', sanitizer.bypassSecurityTrustResourceUrl('/assets/images/to-top.svg'));
    }

    // custom added 
    onSectionSelect(section: string): void {
        if (section === 'controls') {
            this.router.navigate(['/controls']);
        }
    }


    openBOMModal() {
        console.log("🧾 [BOM] SVG Elements and Custom Attributes:");
        
        // Refresh SVG elements explicitly for the active view
        this.checkSvgElementsMap(true);

        if (!this.svgElements || this.svgElements.length === 0) {
            console.warn("⚠️ No SVG elements found.");
            return;
        }

        const svgRoot = document.querySelector('svg');
        let textElementIds: string[] = [];

        if (svgRoot) {
            const textElements = svgRoot.querySelectorAll('text');
            textElements.forEach((el: any) => {
                const id = el.id || '';
                const text = el.textContent?.trim() || '';
                if (id && text.length > 0) textElementIds.push(id);
            });
        }

        const filteredElements = this.svgElements.filter((el: any) => {
            const tag = (el.tagName || el.type || '').toLowerCase();
            const isTextElement = tag === 'text' || textElementIds.includes(el.id);
            return !isTextElement;
        });

        const currentView = this.getView(this.currentView?.name || '');
        const items = currentView?.items || {};
        const savedBom = currentView?.bom || []; // ← GET SAVED BOM HERE

        // convert saved BOM list into map for quick lookup
        const savedMap = new Map(savedBom.map((b: any) => [b.id, b]));

        // merge svgElements with savedBOM
        const enrichedElements = filteredElements.map((el: any, i) => {
            let matchedItem = Object.values(items).find((item: any) => item.id === el.id);
            const saved = savedMap.get(el.id);    // ← CHECK IF SAVED BOM EXISTS
            return {
                id: el.id,
                name: el.name || '',
                customAttributes: matchedItem?.customAttributes || {},
                slno: saved?.slno || i + 1,
                quantity: saved?.quantity ?? 1,
                remarks: saved?.remarks ?? ''
            };
        });

        const dialogRef = this.dialog.open(BomModalComponent, {
            width: '1000px',
            panelClass: 'custom-bom-modal',
            data: {
                svgElements: enrichedElements,
                viewName: this.currentView?.name,
            }
        });

        dialogRef.afterClosed().subscribe((savedBOM) => {
            if (savedBOM) {
                console.log('✅ BOM saved from modal:', savedBOM);
                this.currentView.bom = savedBOM; // store BOM in view (runtime)
            }
        });
    }
    

    //#region Implemented onInit / onAfterInit event
    /**
     * Init Save Project event and clear gauge memory (to manage event signal/gauge)
     */
    ngOnInit() {

        this.resourcesService.getStandardDesigns().subscribe(designs => {
            this.standardDesigns = designs || [];
        });

        let cModule = localStorage.getItem('@xcada.webmodule.currentmodule');
        this.currentModuleType = cModule ? parseInt(cModule, 10) : ViewModuleType.design;

        try {
            this.subscriptionSave = this.projectService.onSaveCurrent.subscribe((mode: SaveMode) => {
                if (mode === SaveMode.Current) {
                    this.onSaveProject();
                } else if (mode === SaveMode.SaveAs) {
                    // this.projectService.saveAs();
                    this.projectService.saveAsToDB();
                } else if (mode === SaveMode.Save) {
                    this.onSaveProject(true);
                }
            });
            this.gaugesManager.clearMemory();
        } catch (err) {
            console.error(err);
        }

        this.libWidgetsService.svgWidgetSelected$.pipe(
            switchMap(widgetPath =>
                fetch(widgetPath).then(response =>
                    response.text().then(content => ({ content, widgetPath }))
                )
            ),
            takeUntil(this.destroy$)
        ).subscribe(({ content, widgetPath }) => {
            localStorage.setItem(widgetPath, content);
            this.ctrlInitParams = widgetPath;
            this.setMode('own_ctrl-image');
        });
    }

    /**
     * after init event
     */
    ngAfterViewInit() {
        this.myInit();
        this.setMode('select');
        let hmi = this.projectService.getHmi();
        if (hmi) {
            this.loadHmi();
        }
        this.subscriptionLoad = this.projectService.onLoadHmi.subscribe(load => {
            this.loadHmi();
        }, error => {
            console.error('Error loadHMI');
        });
        this.changeDetector.detectChanges();
    }

    ngOnDestroy() {
        try {
            if (this.subscriptionSave) {
                this.subscriptionSave.unsubscribe();
            }
            if (this.subscriptionLoad) {
                this.subscriptionLoad.unsubscribe();
            }
        } catch (e) {
            console.error(e);
        }
        this.onSaveProject();
        this.destroy$.next(null);
        this.destroy$.complete();
    }
    //#endregion

    //#region General private function
    /**
     * Init, first init the svg-editor component
     */
    private myInit() {
        try {
            // first init svg-editor component
            mypathseg.initPathSeg();
            mybrowser.initBrowser();
            mysvgutils.initSvgutils();
            myselect.initSelect();
            mydraw.initDraw();
            mysvgcanvas.initSvgCanvas();
            // init svg-editor
            let toinit = mysvgeditor.initSvgEditor($,
                (selected) => {
                    this.isAnySelected = (selected);
                    this.onSelectedElement(selected);
                    this.getGaugeSettings(selected);
                    this.checkSelectedGaugeSettings();
                },
                (type, args) => {
                    this.onExtensionLoaded(args);
                    this.clearSelection();
                    if (type === 'shapes') {
                        this.setShapes();
                    }
                },
                (type, color) => {
                    if (type === 'fill') {
                        this.colorFill = color;
                        this.setFillColor(this.colorFill);
                        this.checkMySelectedToSetColor(this.colorFill, null, this.winRef.nativeWindow.svgEditor.getSelectedElements());
                    } else if (type === 'stroke') {
                        this.colorStroke = color;
                        this.checkMySelectedToSetColor(null, this.colorStroke, this.winRef.nativeWindow.svgEditor.getSelectedElements());
                    }
                },
                (eleadded) => {
                    let ga: GaugeSettings = this.getGaugeSettings(eleadded, this.ctrlInitParams);
                    this.checkGaugeAdded(ga);
                    setTimeout(() => {
                        this.setMode('select', false);
                    }, 700);
                    this.checkSvgElementsMap(true);
                    // 🔹 Custom handling for your sbr-block
                    if (eleadded && eleadded.getAttribute && eleadded.getAttribute('type') === 'sbr-block') {
                        setTimeout(() => {
                            const editor = this.winRef.nativeWindow.svgEditor;
                            if (editor.gaugesManager && typeof editor.gaugesManager.instantiateGaugeComponent === 'function') {
                                editor.gaugesManager.instantiateGaugeComponent(eleadded, (window as any).SbrBlockComponentRef);
                            }
                        }, 50);
                    }
                    if (eleadded && eleadded.getAttribute && eleadded.getAttribute('type') === 'hidrec-block') {
                        setTimeout(() => {
                            const editor = this.winRef.nativeWindow.svgEditor;
                            if (editor.gaugesManager && typeof editor.gaugesManager.instantiateGaugeComponent === 'function') {
                                editor.gaugesManager.instantiateGaugeComponent(eleadded, (window as any).HidrecComponentRef);
                            }
                        }, 50);
                    }


                },
                (eleremoved) => {
                    this.onRemoveElement(eleremoved);
                    this.checkSvgElementsMap(true);
                },
                (eleresized) => {
                    if (eleresized && eleresized.id) {
                        let ga: GaugeSettings = this.getGaugeSettings(eleresized);
                        this.gaugesManager.checkElementToResize(ga, this.resolver, this.viewContainerRef, eleresized.size);
                    }
                },
                (copiedPasted) => {
                    this.onCopyAndPaste(copiedPasted);
                },
                () => { // onGroupChanged
                    this.checkSvgElementsMap(true);
                }
            );

            this.winRef.nativeWindow.svgEditor.init();

            $(initContextmenu);

        } catch (err) {
            console.error(err);
        }
        this.setFillColor(this.colorFill);
        this.setFillColor(this.colorStroke);
    }

    /**
     * Search SVG elements in View, fill into select box and select the current svg element selected
     * @param loadSvgElement
     */
    checkSvgElementsMap(loadSvgElement = false) {
        if (loadSvgElement) {
            this.svgElements = Array.from(document.querySelectorAll('g, text, line, rect, image, path, circle, ellipse'))
                                    .filter((svg: any) => svg.attributes?.type?.value?.startsWith('svg-ext') ||
                                                          (svg.id?.startsWith('svg_') && !svg.parentNode?.attributes?.type?.value?.startsWith('svg-ext')))
                                    .map((ele: any) => <ISvgElement>{
                                        id: ele.id, 
                                        name: this.currentView?.items[ele.id]?.name,
                                        tagName: ele.tagName,
                                        type: ele.attributes?.type?.value
                                    });
        }
        this.svgElementSelected = this.svgElements.find(se => se.id === this.selectedElement?.id);
    }

    /**
     * Selected in select box will be selected in editor
     */
    onSvgElementSelected(value: ISvgElement) {
        this.clearSelection();
        this.winRef.nativeWindow.svgEditor.selectOnly([document.getElementById(value.id)], true);
    }

    onSvgElementPreview(value: IElementPreview) {//value: ISvgElement, preview: boolean) {
        let elem = document.getElementById(value.element?.id);
        let rect: DOMRect = elem?.getBoundingClientRect();
        if (elem && rect) {
            this.svgPreview.nativeElement.style.width = `${rect.width}px`;
            this.svgPreview.nativeElement.style.height = `${rect.height}px`;
            this.svgPreview.nativeElement.style.top = `${rect.top}px`;
            this.svgPreview.nativeElement.style.left = `${rect.left}px`;
        }
        this.svgPreview.nativeElement.style.display = (value.preview) ? 'flex' : 'none';
    }

        /**
         * Load the hmi resource and bind it
         */
        private loadHmi() {
            this.gaugesManager.initGaugesMap();
            this.currentView = null;
            this.hmi = this.projectService.getHmi();
            // check new hmi
            if (!this.hmi.views || this.hmi.views.length <= 0) {
                this.hmi.views = [];
                this.addView();
                // this.selectView(this.hmi.views[0].name);
            } else {
                let oldsel = localStorage.getItem('@frango.webeditor.currentview');
                if (!oldsel && this.hmi.views.length) {
                    oldsel = this.hmi.views[0].name;
                }
                for (let i = 0; i < this.hmi.views.length; i++) {
                    if (this.hmi.views[i].name === oldsel && this.hmi.views[i].type !== ViewType.maps) {
                        this.onSelectView(this.hmi.views[i]);
                        break;
                    }
                }
                if (!this.currentView) {
                    this.onSelectView(this.hmi.views[0]);
                }
            }
            this.hmi.layout = <LayoutSettings>Utils.mergeDeep(new LayoutSettings(), this.hmi.layout);

            // check and set start page
            if (!this.hmi.layout.start) {
                this.hmi.layout.start = this.hmi.views[0].id;
            }
            this.loadPanelState();
            this.isLoading = false;
        }

    /**
     * Set or Add the View to Project
     * Save the View to Server
     */
    private saveView(view: View, notify = false) {
        if (view && this.currentView && view.id === this.currentView.id) {
            view.svgcontent = this.getContent();
        }
        this.projectService.setView(view, notify);
    }

    /**
     * Remove the View from Project
     * Remove the View from Server
     * @param view
     */
    private removeView(view: View) {
        this.projectService.removeView(view);
    }

    private getContent() {
        if (this.currentView.type === ViewType.cards) {
            this.currentView.svgcontent = this.cardsview.getContent();
            return this.currentView.svgcontent;
            // let temp = JSON.parse(JSON.stringify(this.dashboard));
            // for (let i = 0; i < temp.length; i++) {
            //     delete temp[i]['content'];
            //     delete temp[i]['background'];
            // }
            // return JSON.stringify(temp);
        } else if (this.currentView.type === ViewType.maps) {
            return this.currentView.svgcontent;
        }
        return this.winRef.nativeWindow.svgEditor.getSvgString();
    }

    /**
     * Take shapes from svg-editor to show in panel
     */
    private setShapes() {
        const temp = this.winRef.nativeWindow.svgEditor.getShapes();
        const allGroups = [];

        Object.keys(temp).forEach(grpk => {
            allGroups.push({ name: grpk, shapes: temp[grpk] });
        });

        // ✅ HIDREC SHAPES
        this.hidrecShapeGroups =
            allGroups.filter(g => g.name === 'Hidrec Components');

        // ✅ NORMAL SHAPES
        this.normalShapeGroups =
            allGroups.filter(g => !g.name.startsWith('editor.electrical') && g.name !== 'Hidrec Components');

        // ✅ ELECTRICAL SHAPES
        this.electricalShapeGroups =
            allGroups.filter(g => g.name.startsWith('editor.electrical'));

        // ✅ DEBUG OUTPUT (THIS IS THE KEY)
        // console.log('ELECTRICAL SHAPE GROUPS:', this.electricalShapeGroups);
        // console.log(
        //     'ELECTRICAL GROUP NAMES:',
        //     this.electricalShapeGroups.map(g => g.name)
        // );

        // ✅ Optional
        this.shapesGrps = allGroups;
    }

    /**
     * Returns a human-friendly label for a shape
     */
    getShapeLabel(shapeName: string): string {
        if (!shapeName) {
            return '';
        }

        // remove internal prefix if present
        const cleanName = shapeName
            .replace('shapes-', '')
            .replace(/_/g, ' ')
            .trim();

        // Capitalize
        return cleanName
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
    }

    /**
     * get gauge settings from current view items, if not exist create void settings from GaugesManager
     * @param ele gauge id
     */
    getGaugeSettings(ele, initParams: any = null): GaugeSettings {
        if (ele && this.currentView) {
            if (this.currentView.items[ele.id]) {
                return this.currentView.items[ele.id];
            }
            let gs = this.gaugesManager.createSettings(ele.id, ele.type);
            if (initParams) {
                gs.property = new GaugeProperty();
                gs.property.address = initParams;
            }
            return gs;
        }
        return null;
    }

    /**
     * search gauge settings on all views items, if not exist create void settings from GaugesManager
     * @param ele gauge element
     */
    private searchGaugeSettings(ele): GaugeSettings {
        if (ele) {
            if (this.currentView) {
                if (this.currentView.items[ele.id]) {
                    return this.currentView.items[ele.id];
                }
            }
            for (var i = 0; i < this.hmi.views.length; i++) {
                if (this.hmi.views[i].items[ele.id]) {
                    return this.hmi.views[i].items[ele.id];
                }
            }
            return this.gaugesManager.createSettings(ele.id, ele.type);
        }
        return null;
    }

    /**
     * add the gauge settings to the current view items list
     * @param ga GaugeSettings
     */
    private setGaugeSettings(ga) {
        if (ga.id) {
            this.currentView.items[ga.id] = ga;
        } else {
            console.error('!TOFIX', ga);
        }
    }

    /**
     * check the gauge in current view of element
     * @param ele element to check
     */
    private checkGaugeInView(ele) {
        let g = this.getGaugeSettings(ele);
        if (!g) {

        }
    }

    /**
     * check and set the color panel with selected element
     * @param ele selected element
     */
    private checkColors(ele) {
        let eles = this.winRef.nativeWindow.svgEditor.getSelectedElements();
        let clrfill = null;
        let clrstroke = null;
        if (eles && (eles.length <= 1 || !eles[1]) && eles[0]) {
            // check for gauge fill and stroke color
            let colors = { fill: clrfill, stroke: clrstroke };
            if (GaugesManager.checkGaugeColor(ele, eles, colors)) {
                if (colors.fill) {
                    this.colorFill = colors.fill;
                }
                if (colors.stroke) {
                    this.colorStroke = colors.stroke;
                }
            } else {
                if (eles[0].attributes['fill']) {
                    clrfill = eles[0].attributes['fill'].value;
                    this.colorFill = clrfill;
                }
                if (eles[0].attributes['stroke']) {
                    clrstroke = eles[0].attributes['stroke'].value;
                    this.colorStroke = clrstroke;
                }
                // this.setFillColor(this.colorFill);
            }
        }
    }

    /**
     * return the fill color of svg element 'g'
     * @param eleId
     */
    private getFillColor(eleId) {
        if (eleId) {
            let ele = document.getElementById(eleId);
            if (ele) {
                return ele.getAttribute('fill');
            }
        }
    }

    /**
     * load the view to svg-editor and canvas
     * @param view view to load
     */
    private loadView(view: View) {
        if (view) {
            this.clearEditor();

            if (this.isSvgEditMode(this.editorMode)) {
                let svgcontent = '';
                let v = this.getView(view.name);

                if (v) {
                    svgcontent = v.svgcontent;
                }

                if (svgcontent.length <= 0) {
                    svgcontent =
                        '<svg id="' + view.name + '" width="' + view.profile.width + '" height="' + view.profile.height +
                        '" xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg">' +
                        '<filter id="blur-filter" x="-3" y="-3" width="200" height="200">' +
                        '<feGaussianBlur in="SourceGraphic" stdDeviation="3" /></filter>' +
                        '<g><title>Layer 1</title></g></svg>';
                }

                if (this.winRef.nativeWindow.svgEditor) {
                    this.winRef.nativeWindow.svgEditor.setDocProperty(view.name, view.profile.width, view.profile.height, view.profile.bkcolor);
                    this.winRef.nativeWindow.svgEditor.setSvgString(svgcontent);
                }

                // check gauge to init
                this.gaugesRef = {};

                setTimeout(() => {
                    for (let key in v.items) {
                        let item = v.items[key];
                        let ga: GaugeSettings = this.getGaugeSettings(item);
                        this.checkGaugeAdded(ga);

                        if (item && item.id) {
                            if (typeof item.customAttributes === 'string') {
                                try {
                                    item.customAttributes = JSON.parse(item.customAttributes);
                                } catch (e) {
                                    // console.warn(`⚠️ Could not parse customAttributes for ${item.id}:`, e);
                                }
                            }

                            if (item.customAttributes && Object.keys(item.customAttributes).length > 0) {
                                // console.log(`🧩 SVG Element ID: ${item.id}`);
                                // console.log('Custom Attributes:', item.customAttributes);
                            } else {
                                // console.log(`⚠️ No customAttributes found for ${item.id}`);
                            }
                        }
                    }

                    this.winRef.nativeWindow.svgEditor.refreshCanvas();
                    this.checkSvgElementsMap(true);
                    // console.log("🧾 SVG Elements Map (after load):", this.svgElements);

                    // ✅ NEW: Log all <svg> child elements from the DOM
                    const svgRoot = document.querySelector('svg');
                    if (svgRoot) {
                        const allElements = svgRoot.querySelectorAll('*'); // gets all tags inside SVG
                        // console.log(`🎨 Total SVG elements found: ${allElements.length}`);
                        allElements.forEach((el: any, i: number) => {
                            // console.log(`\n#${i + 1} — <${el.tagName}>`);
                            // console.log("ID:", el.id || '(no id)');
                            // console.log("Type:", el.getAttribute('type') || '(no type)');
                            // console.log("Text content:", el.textContent?.trim() || '(no text)');
                        });
                    } else {
                        console.warn("⚠️ No <svg> root found in DOM.");
                    }

                    this.winRef.nativeWindow.svgEditor.resetUndoStack();
                }, 500);
            }

            else if (this.isCardsEditMode(this.editorMode) && this.cardsview) {
                this.cardsview.view = view;
                this.cardsview.reload();
            }

            else if (this.isMapsEditMode(this.editorMode) && this.mapsView) {
                this.mapsView.view = view;
                this.mapsView.reload();
            }
        }
    }

    private isSvgEditMode(editMode: EditorModeType) {
        return editMode !== EditorModeType.CARDS && editMode !== EditorModeType.MAPS;
    }

    private isCardsEditMode(editMode: EditorModeType) {
        return editMode === EditorModeType.CARDS;
    }

    private isMapsEditMode(editMode: EditorModeType) {
        return editMode === EditorModeType.MAPS;
    }

    /**
     * get view from hmi views list
     * @param name view name
     */
    private getView(name) {
        for (var i = 0; i < this.hmi.views.length; i++) {
            if (this.hmi.views[i].name === name) {
                return this.hmi.views[i];
            }
        }
        return null;
    }

    getViewsSorted() {
        return this.hmi.views.sort((a, b) => {
            if (a.name > b.name) { return 1; }
            return -1;
        });
    }
    //#endregion

    //#region Cards Widget
    editCardsWidget(item: any) {
        let exist: string[] = this.cardsview.getWindgetViewName();
        if (item.card.data && exist.indexOf(item.card.data) >= 0) {
            exist = exist.filter((n) => n !== item.card.data);
        }
        let cardType = ViewType.cards;
        let views = this.hmi.views.filter((v) => v.type !== cardType && exist.indexOf(v.name) < 0).map((v) => v.name);
        let dialogRef = this.dialog.open(CardConfigComponent, {
            position: { top: '60px' },
            data: <CardConfigType> {
                item: JSON.parse(JSON.stringify(item)),
                views: views
            }
        });
        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                item.card = result.card;
                this.onSaveProject();
                this.cardsview.render();
            }
        });
    }

    addCard() {
        this.cardsview.addCardsWidget();
    }

    saveCards(dashboard) {
    }
    // #region

    //#region Svg-editor event and function interface
    /**
     * set the mode to svg-editor (line,text,...)
     * @param mode mode to set
     */
    setMode(mode: string, clearSelection: boolean = true) {
        this.currentMode = mode;
        if (clearSelection) {
            this.clearSelection();
            this.checkFillAndStrokeColor();
        }
        this.winRef.nativeWindow.svgEditor.clickToSetMode(mode);
    }

    /**
     * check with the current mode
     * @param mode mode to check
     */
    isModeActive(mode) {
        return (this.currentMode === mode);
    }

    /**
     * clear svg-editor and the canvas
     */
    private clearEditor() {
        if (this.winRef.nativeWindow.svgEditor) {
            this.winRef.nativeWindow.svgEditor.clickClearAll();
        }
    }

    /**
     * check if fill and stroke not the same color is, text and label set all to black
     */
    private checkFillAndStrokeColor() {
        if (this.colorFill && this.colorStroke && this.colorFill === this.colorStroke) {
            this.setFillColor(this.colorDefault.fill);
            this.setStrokeColor(this.colorDefault.stroke);
        }
    }

    /**
     * event from svg-editor by new selection svg element
     * @param event svg element
     */
    private onSelectedElement(elems) {
        if (this.isSavingViewContent) return;
        this.selectedElement = null;
        try {
            // to remove some strange effects
            if (document.activeElement !== document.body) {(document.activeElement as HTMLElement).blur();}
        } catch (e) { }
        if (elems) {
            if (elems.length <= 1) {
                this.selectedElement = elems[0];
                let type = elems[0].type || (typeof elems[0].getAttribute === 'function' ? elems[0].getAttribute('type') : null);
                if (!type) {
                    if (this.currentMode === 'pipe') {
                        type = 'svg-ext-pipe';
                    } else {
                        type = 'svg-ext-shapes-' + (this.currentMode || 'default');
                    }
                }
                this.selectedElement.type = type;
                this.checkColors(this.selectedElement);
                this.checkGaugeInView(this.selectedElement);
            }
        }
        this.checkSvgElementsMap(false);
        if (this.isFlowDefinitionActive) {
            if (this.selectedElement) {
                this.flowDefinitionComponent.addBlock(this.selectedElement);
            }
        } else {
            if (this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
        }
    }

    /**
     * event from svg-editor: for every loaded extension
     * @param args
     */
    private onExtensionLoaded(args) {
    }

    /**
     * event from svg-editor: change fill color
     * @param event color code
     */
    onChangeFillColor(event) {
        this.setFillColor(event);
        this.checkMySelectedToSetColor(this.colorFill, null, this.winRef.nativeWindow.svgEditor.getSelectedElements());
    }

    onPaletteColorSelected(color: string, event: MouseEvent) {
        event.preventDefault();
        if (event.shiftKey) {
            this.colorStroke = color;
            this.setStrokeColor(this.colorStroke);
            this.checkMySelectedToSetColor(null, this.colorStroke, this.winRef.nativeWindow.svgEditor.getSelectedElements());
        } else {
            this.colorFill = color;
            this.setFillColor(this.colorFill);
            this.checkMySelectedToSetColor(this.colorFill, null, this.winRef.nativeWindow.svgEditor.getSelectedElements());
        }
        this.closePaletteMenu();
    }

    private closePaletteMenu() {
        this.paletteMenuTrigger?.closeMenu();
    }

    /**
     * event change stroke color (from bottom color panel)
     * @param event color code
     */
    onChangeStrokeColor(event) {
        this.setStrokeColor(event);
        this.checkMySelectedToSetColor(null, this.colorStroke, this.winRef.nativeWindow.svgEditor.getSelectedElements());
    }

    private onCopyAndPaste(copiedPasted: CopiedAndPasted) {
        if (copiedPasted?.copy?.length && copiedPasted?.past?.length) {
            const copied = copiedPasted.copy.filter(element => element !== null && !element?.symbols);
            const pasted = copiedPasted.past.filter(element => element !== null);
            if (copied.length == copiedPasted.past.length) {
                let names = Object.values(this.currentView.items).map(gs => gs.name);
                for (let i = 0; i < copied.length; i++) {
                    const copiedIdsAndTypes = Utils.getInTreeIdAndType(copied[i]);
                    const pastedIdsAndTypes = Utils.getInTreeIdAndType(pasted[i]);
                    if (copiedIdsAndTypes.length === pastedIdsAndTypes.length) {
                        for (let j = 0; j < copiedIdsAndTypes.length; j++) {
                            if (copiedIdsAndTypes[j].id && pastedIdsAndTypes[j].id && copiedIdsAndTypes[j].type === pastedIdsAndTypes[j].type) {
                                let gaSrc: GaugeSettings = this.searchGaugeSettings(copiedIdsAndTypes[j]);
                                if (gaSrc) {
                                    let gaDest: GaugeSettings = this.gaugesManager.createSettings(pastedIdsAndTypes[j].id, pastedIdsAndTypes[j].type);
                                    gaDest.name = Utils.getNextName(GaugesManager.getPrefixGaugeName(pastedIdsAndTypes[j].type), names);
                                    gaDest.property = JSON.parse(JSON.stringify(gaSrc.property));
                                    gaDest.hide = gaSrc.hide;
                                    this.setGaugeSettings(gaDest);
                                    this.checkGaugeAdded(gaDest);
                                }
                            } else {
                                console.error(`Inconsistent elements!`, `${copiedIdsAndTypes[j]}`, `${pastedIdsAndTypes[j]}`);
                            }
                        }
                    } else {
                        let copyGaugeSettings = this.searchGaugeSettings(copiedIdsAndTypes[i]);
                        if (copyGaugeSettings.property?.type === HtmlImageComponent.propertyWidgetType) {
                            let gaugeSettingsDest: GaugeSettings = this.gaugesManager.createSettings(pastedIdsAndTypes[i].id, pastedIdsAndTypes[i].type);
                            gaugeSettingsDest.name = Utils.getNextName(GaugesManager.getPrefixGaugeName(pastedIdsAndTypes[i].type), names);
                            const svgGuid = Utils.getShortGUID('', '_');
                            gaugeSettingsDest.property = Utils.replaceStringInObject(copyGaugeSettings.property,
                                                                                     copyGaugeSettings.property.svgGuid,
                                                                                     svgGuid);
                            this.setGaugeSettings(gaugeSettingsDest);
                            this.checkGaugeAdded(gaugeSettingsDest);
                        } else {
                            console.error('Between copied and pasted there are inconsistent elements!');
                        }
                    }
                }
                this.checkSvgElementsMap(true);
            }
        }
    }

    /**
     * event from svg-editor: svg element removed
     * @param ele svg element
     */
    private onRemoveElement(ele: any) {
        if (this.currentView && this.currentView.items && ele) {
            for (let i = 0; i < ele.length; i++) {
                if (this.currentView.items[ele[i].id]) {
                    delete this.currentView.items[ele[i].id];
                    if (this.gaugesRef.hasOwnProperty(ele[i].id)) {
                        if (this.gaugesRef[ele[i].id].ref && this.gaugesRef[ele[i].id].ref['ngOnDestroy']) {
                            try {
                                this.gaugesRef[ele[i].id].ref['ngOnDestroy']();
                            } catch (e) {
                                console.error(e);
                            }
                        }
                    }
                }
            }
        }
    }

    /**
     * set the fill color (to svg-editor)
     * @param event color code
     */
    private setFillColor(event) {
        let color = event;
        if (color.charAt(0) === '#')
            {color = color.slice(1);}
        let alfa = 100;
        if (this.winRef.nativeWindow.svgEditor) {
            this.winRef.nativeWindow.svgEditor.setColor(color, alfa, 'fill');
        }
        // this.fillcolor;
    }

    /**
     * set stroke color (to svg-editor)
     * @param event color code
     */
    setStrokeColor(event) {
        let color = event;
        if (color.charAt(0) === '#')
            {color = color.slice(1);}
        let alfa = 100;
        this.winRef.nativeWindow.svgEditor.setColor(color, alfa, 'stroke');
        // this.fillcolor;
    }

    /**
     * set the marker to selected element (->, <->, <-)
     * @param id marker id (start,mid,end)
     * @param marker marker type
     */
    onSetMarker(id, marker) {
        if (marker >= 0) {
            this.winRef.nativeWindow.svgEditor.setMarker(id, marker);
        }
    }

    /**
     * align the selected element
     * @param letter align type (left,center,right,top,middle,bottom)
     */
    onOpenFlowDefinition() {
        if (!this.currentView) return;
        this.isFlowDefinitionActive = true;
        this.setMode('select');
        this.flowDefinitionPanel.open();
    }

    onCloseFlowDefinition() {
        this.isFlowDefinitionActive = false;
        this.flowDefinitionPanel.close();
    }

    onSaveFlowDefinition(flowData: any) {
        if (this.currentView) {
            this.currentView.flowData = flowData;
            this.onViewPropertyChanged(this.currentView);
        }
        this.onCloseFlowDefinition();
    }

    onAlignSelected(align: string) {
        this.winRef.nativeWindow.svgEditor.alignSelectedElements(align.charAt(0));
    }

    /**
     * select the zoom area function
     */
    onZoomSelect() {
        this.winRef.nativeWindow.svgEditor.clickZoom();
    }

    /**
     * show grid in canvas
     */
    onShowGrid() {
        this.gridOn = this.gridOn = !this.gridOn;
        this.winRef.nativeWindow.svgEditor.clickExtension('view_grid');
        this.winRef.nativeWindow.svgEditor.enableGridSnapping(this.gridOn);
    }

    /**
     * add image to view
     * @param event selected file
     */
    onSetImage(event) {
        if (event.target.files) {
            let filename = event.target.files[0].name;
            this.imagefile = 'assets/images/' + event.target.files[0].name;
            let fileToUpload = { type: filename.split('.').pop().toLowerCase(), name: filename.split('/').pop(), data: null };
            let self = this;
            if (fileToUpload.type === 'svg') {
                let reader = new FileReader();
                reader.onloadend = function(e: any) {
                    localStorage.setItem(fileToUpload.name, reader.result.toString());
                    self.ctrlInitParams = fileToUpload.name;
                    self.setMode('own_ctrl-image');
                };
                reader.readAsText(event.target.files[0]);
            } else {
                this.getBase64Image(event.target.files[0], function(imgdata) {
                    if (self.winRef.nativeWindow.svgEditor.setUrlImageToAdd) {
                        self.winRef.nativeWindow.svgEditor.setUrlImageToAdd(imgdata);
                    }
                    self.setMode('image');
                });
            }
        }
    }

    /**
     * add image to view
     * the image will be upload into server/_appdata/_upload_files
     * @param event selected file
     */
    onSetImageAsLink(event) {
        if (event.target.files) {
            let filename = event.target.files[0].name;
            let fileToUpload = { type: filename.split('.').pop().toLowerCase(), name: filename.split('/').pop(), data: null };
            let reader = new FileReader();
            this.ctrlInitParams = null;
            reader.onload = () => {
                try {
                    fileToUpload.data = reader.result;
                    this.projectService.uploadFile(fileToUpload).subscribe((result: UploadFile) => {
                        this.ctrlInitParams = result.location;
                        this.setMode('own_ctrl-image');
                    });
                } catch (err) {
                    console.error(err);
                }
            };
            if (fileToUpload.type === 'svg') {
                reader.readAsText(event.target.files[0]);
            } else {
                reader.readAsDataURL(event.target.files[0]);
            }
        }
    }

    /**
     * convert image file to code to attach in svg
     * @param file image file
     * @param callback event for end load image
     */
    private getBase64Image(file, callback) {
        var fr = new FileReader();
        fr.onload = function() {
            callback(fr.result);
        };
        fr.readAsDataURL(file);
    }

    /**
     * set stroke to svg selected (joinmieter, joinround, joinbevel, capbutt, capsquare, capround)
     * @param option stroke type
     */
    onSetStrokeOption(option) {
        this.winRef.nativeWindow.svgEditor.setStrokeOption(option);
    }

    /**
     * set shadow to svg selected
     * @param event shadow
     */
    onSetShadowOption(event) {
        this.winRef.nativeWindow.svgEditor.onSetShadowOption(event);
    }

    /**
     * set font to svg selected
     * @param font font family
     */
    onFontFamilyChange(font) {
        this.winRef.nativeWindow.svgEditor.setFontFamily(font);
    }

    /**
     * align the svg text (left,middle,right)
     * @param align type
     */
    onTextAlignChange(align) {
        this.winRef.nativeWindow.svgEditor.setTextAlign(align);
    }

    checkMySelectedToSetColor(bkcolor, color, elems) {
        GaugesManager.initElementColor(bkcolor, color, elems);
    }

    /**
     * check and set the special gauge like ngx-uplot, ngx-gauge, ... if added
     * if return true then the GaugeSettings is changed have to set again
     * @param ga
     */
    checkGaugeAdded(ga: GaugeSettings) {
        this.gaugesManager.chackSetModeParamToAddedGauge(ga, this.setModeParam);
        let gauge = this.gaugesManager.initElementAdded(ga, this.resolver, this.viewContainerRef, false);
        if (gauge) {
            if (gauge !== true) {
                if (!this.gaugesRef.hasOwnProperty(ga.id)) {
                    this.gaugesRef[ga.id] = { type: ga.type, ref: gauge };
                }
            }
            this.setGaugeSettings(ga);
        }
        this.setModeParam = null; // reset the mode param to null, because the gauge is added and not a new one;
    }

    /**
     * dialog to define hyperlink
     */
    onMakeHyperlink() {
        let dialogRef = this.dialog.open(DialogLinkProperty, {
            data: { url: 'https://' },
            position: { top: '60px' }
        });

        dialogRef.afterClosed().subscribe(result => {
            if (result && result.url) {
                this.winRef.nativeWindow.svgEditor.makeHyperlink(result.url);
            }
        });
    }
    //#endregion

    //#region Toolbar Top Events
    /**
     * save current project and launch the Test in new Windows 'lab'
     */
    onStartCurrent() {
        this.onSaveProject();
        this.winRef.nativeWindow.open('lab', 'MyTest', 'width=800,height=640,menubar=0');
    }
    //#endregion

    //#region Project Events
    /**
     * Save Project
     * Save the current View
     */
    onSaveProject(notify = false) {
        if (this.currentView) {
            this.currentView.svgcontent = this.getContent();
            this.saveView(this.currentView, notify);
        }
    }

    //#endregion

    //#region View Events (Add/Rename/Delete/...)
    onAddDoc() {
        let dialogRef = this.dialog.open(ViewPropertyComponent, {
            position: { top: '60px' },
            data: <ViewPropertyType & { newView: boolean}> {
                name: '',
                profile: new DocProfile(),
                type: ViewType.svg,
                existingNames: this.hmi.views.map((v) => v.name),
                newView: true
            }
        });


        dialogRef.afterClosed().subscribe(async result => {

            if (!result) {
                return;
            }

            const canCreate =
                await this.projectService.canCreatePlatformResource('views');

            if (!canCreate) {
                return;
            }

            let view = new View(
                Utils.getShortGUID('v_'),
                result.type,
                result.name
            );

            view.profile = result.profile;
            
            const activeModule = localStorage.getItem('@xcada.webmodule.currentmodule');
            if (activeModule) {
                view.moduleType = activeModule as any;
            }

            this.hmi.views.push(view);

            this.onSelectView(view);
            this.saveView(this.currentView);
        });

        // dialogRef.afterClosed().subscribe(result => {
        //     if (result) {
        //         let view = new View(Utils.getShortGUID('v_'), result.type, result.name);
        //         view.profile = result.profile;
        //         this.hmi.views.push(view);
        //         this.onSelectView(view);
        //         this.saveView(this.currentView);
        //     }
        // });
    }

    /**
     * Add View to Project with a default name View_[x]
     */
    addView(name?: string, type?: ViewType): string {
        if (this.hmi.views) {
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
                if (!found)
                    {break;}
            }
            let v = new View(Utils.getShortGUID('v_'), type);
            if (name) {
                v.name = name;
            } else if (this.hmi.views.length <= 0) {
                v.name = 'MainView';
            } else {
                v.name = nn + idx;
                v.profile.bkcolor = '#ffffffff';
            }
            if (type === ViewType.cards) {
                v.profile.bkcolor = 'rgba(67, 67, 67, 1)';
            }
            const activeModule = localStorage.getItem('@xcada.webmodule.currentmodule');
            if (activeModule) {
                v.moduleType = activeModule as any;
            }
            this.hmi.views.push(v);
            this.onSelectView(v);
            this.saveView(this.currentView);
            return v.id;
        }
        return null;
    }

    /**
     * Clone the View, copy and change all ids
     * @param view
     */
    onCloneView(view: View) {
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
                if (!found)
                    {break;}
            }
            let torename = { content: JSON.stringify(view), id: '' };
            // change all gauge ids
            let idrenamed = [];
            for (let key in view.items) {
                torename.id = key;
                let newid = this.winRef.nativeWindow.svgEditor.renameSvgExtensionId(torename);
                idrenamed.push(newid);
            }
            let strv = this.winRef.nativeWindow.svgEditor.renameAllSvgExtensionId(torename.content, idrenamed);
            let v: View = JSON.parse(strv);
            v.id = 'v_' + Utils.getShortGUID();
            v.name = nn + idx;
            this.hmi.views.push(v);
            this.onSelectView(v);
            this.saveView(this.currentView);
        }
    }

    onViewPropertyChanged(view: View) {
        this.winRef.nativeWindow.svgEditor.setDocProperty(view.name, view.profile.width, view.profile.height, view.profile.bkcolor);
        this.onSelectView(view);
    }

    /**
     * select the view, save current vieww before
     * @param view selected view to load resource
     */
    onSelectView(view: View, force = true) {
        if (!force && this.currentView?.id === view?.id) {
            return;
        }
        if (this.currentView) {
            this.currentView.svgcontent = this.getContent();
            // this.hmi.views[this.currentView].svgcontent = this.winRef.nativeWindow.svgEditor.getSvgString();
        } else {
            this.setFillColor(this.colorFill);
        }
        if (this.currentView) {
            this.saveView(this.currentView);
        }
        this.currentView = view;
        if (this.currentView.type === ViewType.cards) {
            this.editorMode = EditorModeType.CARDS;
        } else if (this.currentView.type === ViewType.maps) {
            this.editorMode = EditorModeType.MAPS;
        } else {
            this.editorMode = EditorModeType.SVG;
        }
        localStorage.setItem('@frango.webeditor.currentview', this.currentView.name);
        this.loadView(this.currentView);
    }

    /**
     * check with the current view
     * @param view view to check
     */
    isViewActive(view) {
        return (this.currentView && this.currentView.name === view.name);
    }

    /**
     * Import view from file (exported in json format [View name].json)
     */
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

    /**
     * Import view from blueprint
     */
    importBlueprint(view: any) {
        if (this.projectService.verifyView(view)) {
            let idx = 1;
            let startname = view.name;
            let existView = null;
            while (existView = this.hmi.views.find((v) => v.name === view.name)) {
                view.name = startname + '_' + idx++;
            }
            view.id = 'v_' + Utils.getShortGUID();
            view.moduleType = this.currentModuleType;
            this.hmi.views.push(view);
            this.onSelectView(view);
            this.saveView(this.currentView);
        }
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

    /**
     * open Project event file loaded
     * @param event file resource
     */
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
                view.moduleType = this.currentModuleType;
                this.hmi.views.push(view);
                this.onSelectView(view);
                this.saveView(this.currentView);
            }
            // this.projectService.setProject(prj, true);
        };

        reader.onerror = function() {
            let msg = 'Unable to read ' + input.files[0];
            // this.translateService.get('msg.project-load-error', {value: input.files[0]}).subscribe((txt: string) => { msg = txt });
            alert(msg);
        };
        reader.readAsText(input.files[0]);
        this.viewFileImportInput.nativeElement.value = null;
    }
    //#endregion

    //#region Panels State
    /**
     * Load the left panels state copied in localstorage
     */
    private loadPanelState() {
        let ps = localStorage.getItem('@frango.webeditor.panelsState');
        this.panelsState.enabled = true;
        if (ps) {
            this.panelsState = Utils.mergeDeep(this.panelsState, JSON.parse(ps));
        }
    }

    /**
     * Save the panels state in localstorage (after every toggled)
     */
    savePanelState() {
        if (this.panelsState.enabled) {
            if (this.panelsState.panelViewHeight < 100) {
                this.panelsState.panelViewHeight = 100;
            }
            localStorage.setItem('@frango.webeditor.panelsState', JSON.stringify(this.panelsState));
        }
    }
    //#endregion

    //#region Interactivity
    /**
     * to check from DOM and to control open close interaction panel
     * @param ele selected gauge element
     */
    onInteractivityClick(ele) {
        if (ele?.type && GaugesManager.isGauge(ele.type)) {
            this.onGaugeEditEx();
        }
    }

    /**
     * callback to open edit gauge property form (from GaugeBase)
     * @param event
     */
    onGaugeEdit(event) {
        this.openEditGauge(this.gaugePanelComponent?.settings, data => {
            this.setGaugeSettings(data);
        });
    }

    /**
     * callback to open edit gauge property form (from selected element context menu)
     */
    onGaugeEditEx() {
        setTimeout(() => {
            this.gaugePanelComponent.onEdit();
        }, 500);
    }

    isWithEvents(type) {
        return this.gaugesManager.isWithEvents(type);
    }

    isWithActions(type) {
        return this.gaugesManager.isWithActions(type);
    }

    /**
     * edit the gauges/chart settings property, the settings are composed from gauge id... and property
     * in property will be the result values saved
     *
     * @param settings
     * @param callback
     */
    openEditGauge(settings, callback) {
        if (!settings) {
            return;
        }
        let tempsettings = JSON.parse(JSON.stringify(settings));
        let hmi = this.projectService.getHmi();
        let dlgType = GaugesManager.getEditDialogTypeToUse(settings.type);
        let bitmaskSupported = GaugesManager.isBitmaskSupported(settings.type);
        let eventsSupported = this.isWithEvents(settings.type);
        let actionsSupported = this.isWithActions(settings.type);
        let defaultValue = GaugesManager.getDefaultValue(settings.type);
        let names = Object.values(this.currentView.items).map(gs => gs.name);
        // set default name
        if (!tempsettings.name) {
            tempsettings.name = Utils.getNextName(GaugesManager.getPrefixGaugeName(settings.type), names);
        }
        let dialogRef: any;
        let elementWithLanguageText;
        if (dlgType === GaugeDialogType.Chart) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = {
                settings: tempsettings, devices: Object.values(this.projectService.getDevices()),
                views: hmi.views, dlgType: dlgType, charts: this.projectService.getCharts(),
                names: names
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else if (dlgType === GaugeDialogType.Graph) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = {
                settings: tempsettings, devices: Object.values(this.projectService.getDevices()),
                views: hmi.views, dlgType: dlgType, graphs: this.projectService.getGraphs(),
                names: names
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else if (dlgType === GaugeDialogType.Iframe) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = {
                settings: tempsettings, dlgType: dlgType, names: names
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else if (dlgType === GaugeDialogType.Gauge) {
            dialogRef = this.dialog.open(BagPropertyComponent, {
                position: { top: '30px' },
                data: {
                    settings: tempsettings, devices: Object.values(this.projectService.getDevices()), dlgType: dlgType,
                    names: names
                }
            });
        } else if (dlgType === GaugeDialogType.Pipe) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = <PipePropertyData>{
                settings: tempsettings,
                dlgType: dlgType,
                names: names,
                withEvents: eventsSupported,
                withActions: actionsSupported,
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else if (dlgType === GaugeDialogType.Slider) {
            dialogRef = this.dialog.open(SliderPropertyComponent, {
                position: { top: '60px' },
                data: {
                    settings: tempsettings, devices: Object.values(this.projectService.getDevices()),
                    withEvents: eventsSupported, withActions: actionsSupported,
                    names: names
                }
            });
        } else if (dlgType === GaugeDialogType.Switch) {
            dialogRef = this.dialog.open(HtmlSwitchPropertyComponent, {
                position: { top: '60px' },
                data: {
                    settings: tempsettings, devices: Object.values(this.projectService.getDevices()),
                    withEvents: eventsSupported, withActions: actionsSupported, withBitmask: bitmaskSupported,
                    views: hmi.views,
                    view: this.currentView,
                    scripts: this.projectService.getScripts(),
                    inputs: Object.values(this.currentView.items).filter(gs => gs.name && (gs.id.startsWith('HXS_') || gs.id.startsWith('HXI_'))),
                    names: names
                }
            });
        } else if (dlgType === GaugeDialogType.Table || dlgType === GaugeDialogType.Panel) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = {
                settings: tempsettings, dlgType: dlgType, names: names
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else if (dlgType === GaugeDialogType.Video) {
            this.gaugeDialog.type = dlgType;
            this.gaugeDialog.data = {
                settings: tempsettings,
                dlgType: dlgType,
                names: names,
                withActions: actionsSupported
            };
            if (!this.sidePanel.opened) {
                this.sidePanel.toggle();
            }
            this.reloadGaugeDialog = !this.reloadGaugeDialog;
            return;
        } else {
            //!TODO to be refactored (GaugePropertyComponent)
            elementWithLanguageText = this.isSelectedElementToEnableLanguageTextSettings();
            let title = this.getGaugeTitle(settings.type);
            dialogRef = this.dialog.open(GaugePropertyComponent, {
                position: { top: '60px' },
                disableClose: true,
                data: <GaugePropertyData> {
                    settings: tempsettings,
                    devices: Object.values(this.projectService.getDevices()),
                    title: title,
                    views: hmi.views,
                    view: this.currentView,
                    dlgType: dlgType,
                    withEvents: eventsSupported,
                    withActions: actionsSupported,
                    default: defaultValue,
                    inputs: Object.values(this.currentView.items).filter(gs => gs.name && (gs.id.startsWith('HXS_') || gs.id.startsWith('HXI_'))),
                    names: names,
                    scripts: this.projectService.getScripts(),
                    withBitmask: bitmaskSupported,
                    languageTextEnabled: !!elementWithLanguageText
                }
            });
        }
        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                callback(result.settings);
                this.isSavingViewContent = true;
                if (this.currentView) {
                    this.currentView.svgcontent = this.getContent();
                }
                this.saveView(this.currentView);
                this.gaugesManager.initInEditor(result.settings, this.resolver, this.viewContainerRef, elementWithLanguageText);
                this.checkSvgElementsMap(true);
                setTimeout(() => { this.isSavingViewContent = false; }, 500);
            }
        });
    }

    isSelectedElementToEnableLanguageTextSettings(): any {
        const elementsSelected = this.winRef.nativeWindow.svgEditor.getSelectedElements();
        return elementsSelected[0]?.tagName?.toLowerCase() === 'text' ? elementsSelected[0] : null;
    }

    editBindOfTags(selected: any) {
        if (!selected) {
            return;
        }
        const gaugesSettings: GaugeSettings[] = [];
        const elesSelected = this.winRef.nativeWindow.svgEditor.getSelectedElements();
        const tagsIds = new Set();
        if (elesSelected?.length) {
            const eleIdsAndTypes = Utils.getInTreeIdAndType(elesSelected[0]);
            if (eleIdsAndTypes?.length) {
                for (let i = 0; i < eleIdsAndTypes.length; i++) {
                    let gaSrc: GaugeSettings = this.searchGaugeSettings(eleIdsAndTypes[i]);
                    const variablesIds = Utils.searchValuesByAttribute(gaSrc, 'variableId');
                    if (variablesIds?.length) {
                        gaugesSettings.push(gaSrc);
                        variablesIds.forEach(id => {
                            tagsIds.add(id);
                        });
                    }
                }
            }
        }
        const dialogRef = this.dialog.open(TagsIdsConfigComponent, {
            position: { top: '60px' },
            data: <TagsIdsData>{
                devices: Object.values(this.projectService.getDevices()),
                tagsIds: Array.from(tagsIds).map(id => <TagIdRef>{ srcId: id, destId: id })
            }
        });
        dialogRef.afterClosed().subscribe((result: TagIdRef[]) => {
            if (result?.length) {
                gaugesSettings.forEach(gaSettings => {
                    result.forEach((tagIdRef: TagIdRef) => {
                        Utils.changeAttributeValue(gaSettings, 'variableId', tagIdRef.srcId, tagIdRef.destId);
                    });
                });
                this.isSavingViewContent = true;
                if (this.currentView) {
                    this.currentView.svgcontent = this.getContent();
                }
                this.saveView(this.currentView);
                setTimeout(() => { this.isSavingViewContent = false; }, 500);
            }
        });
    }

    onGaugeDialogChanged(settings: any) {
        if (settings) {
            this.setGaugeSettings(settings);
            this.isSavingViewContent = true;
            let result_gauge = this.gaugesManager.initInEditor(settings, this.resolver, this.viewContainerRef);
            if (result_gauge?.element && result_gauge.element.id !== settings.id) {
                // by init a path we need to change the id
                delete this.currentView.items[settings.id];
                settings.id = result_gauge.element.id;
                this.currentView.items[settings.id] = settings;
                
                // Reselect the new element so the property panel stays open
                if (this.winRef.nativeWindow.svgEditor) {
                    this.winRef.nativeWindow.svgEditor.selectOnly([result_gauge.element], true);
                }
            }
            if (this.currentView) {
                this.currentView.svgcontent = this.getContent();
            }
            this.saveView(this.currentView);
            setTimeout(() => { this.isSavingViewContent = false; }, 500);
        }
    }

    private getGaugeTitle(type): string {
        if (type.startsWith(HtmlInputComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-input-settings');
        } else if (type.startsWith(ValueComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-output-settings');
        } else if (type.startsWith(HtmlButtonComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-button-settings');
        } else if (type.startsWith(HtmlSelectComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-select-settings');
        } else if (type.startsWith(GaugeProgressComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-progress-settings');
        } else if (type.startsWith(GaugeSemaphoreComponent.TypeTag)) {
            return this.translateService.instant('editor.controls-semaphore-settings');
        } else {
            return this.translateService.instant('editor.controls-shape-settings');
        }
    }

    //#endregion

    onAddResource() {
        let dialogRef = this.dialog.open(LibImagesComponent, {
            disableClose: true,
            position: { top: '60px' }
        });
        dialogRef.afterClosed().subscribe(result => {
            if (result) {
                if (result) {
                    this.imagefile = result;
                    let self = this;
                    if (this.imagefile.split('.').pop().toLowerCase() === 'svg') {
                        fetch(this.imagefile).then(r => r.text()).then(text => {
                            if (self.winRef.nativeWindow.svgEditor.setSvgImageToAdd) {
                                self.winRef.nativeWindow.svgEditor.setSvgImageToAdd(text);
                            }
                            self.setMode('svg-image');
                        });
                    } else if (this.resourcesService.isVideo(this.imagefile)) {
                        this.setModeParam = this.imagefile;
                        self.setMode('own_ctrl-video');
                    }
                    // } else {
                    //     this.getBase64Image(result, function (imgdata) {
                    //         if (self.winRef.nativeWindow.svgEditor.setUrlImageToAdd) {
                    //             self.winRef.nativeWindow.svgEditor.setUrlImageToAdd(imgdata);
                    //         }
                    //         self.setMode('image');
                    //     });
                    // }
                }
            }
        });
    }

    onWidgetKiosk() {
        let dialogRef = this.dialog.open(KioskWidgetsComponent, {
            disableClose: true,
            position: { top: '60px' },
            width: '1020px',
        });
        dialogRef.afterClosed().subscribe((result) => {
            if (result) {
                this.libWidgetsService.refreshResources();
            }
        });
    }

    isWithShadow() {
        if (this.selectedElement) {

        }
        return false;
    }

    private fileNew() {
    }

    private checkValid(hmi) {
        if (!hmi.views) {
            hmi.views = [];
            return false;
        }
        return true;
    }

    private clearSelection() {
        this.winRef.nativeWindow.svgEditor.clearSelection();
    }

    cloneElement() {
        this.winRef.nativeWindow.svgEditor.clickExtension('view_grid');
    }

    onHideSelectionToggle(checked: boolean) {
        let gaugeSettings = this.getGaugeSettings(this.selectedElement);
        if (gaugeSettings) {
            gaugeSettings.hide = checked;
            this.setGaugeSettings(gaugeSettings);
        }
    }

    onLockSelectionToggle(checked: boolean) {
        let gaugeSettings = this.getGaugeSettings(this.selectedElement);
        if (gaugeSettings) {
            gaugeSettings.lock = checked;
            this.setGaugeSettings(gaugeSettings);
            this.winRef.nativeWindow.svgEditor.lockSelection(gaugeSettings.lock);
        }
    }

    checkSelectedGaugeSettings() {
        let gaugeSettings = this.getGaugeSettings(this.selectedElement);
        this.gaugeSettingsHide = gaugeSettings?.hide ?? false;
        this.gaugeSettingsLock = gaugeSettings?.lock ?? false;
        this.winRef.nativeWindow.svgEditor.lockSelection(gaugeSettings?.lock);
    }

    flipSelected(fliptype: string) {
    }
}

interface CopiedAndPasted {
    copy: any[];
    past: HTMLElement[];
}

@Component({
    selector: 'dialog-link-property',
    templateUrl: 'linkproperty.dialog.html',
})
export class DialogLinkProperty {
    constructor(
        public dialogRef: MatDialogRef<DialogLinkProperty>,
        @Inject(MAT_DIALOG_DATA) public data: any) { }

    onNoClick(): void {
        this.dialogRef.close();
    }
}

export enum EditorModeType {
    SVG,
    CARDS,
    MAPS
}

interface PanelsStateType {
    enabled?: boolean;
    panelView?: boolean;
    panelViewHeight?: number;
    panelGeneral?: boolean;
    panelC?: boolean;
    panelD?: boolean;
    panelS?: boolean;
    panelWidgets?: boolean;
    panelElectricalToolKit?: boolean;
    panelElectricalBasic?: boolean;
    panelGeneralToolkit?: boolean;
    panelElectricalControls?:boolean;
    panelswitchingcontrol?:boolean;
    panelHidrecToolKit?: boolean;
    panelHidrecGeneral?: boolean;
    panelHidrecControls?: boolean;
    panelHidrecWidgets?: boolean;
    panelHidrecComponents?: boolean;
}


