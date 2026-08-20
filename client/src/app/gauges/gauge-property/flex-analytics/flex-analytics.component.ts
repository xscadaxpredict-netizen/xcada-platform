import { Component, Input, OnInit, ViewEncapsulation } from '@angular/core';
import { GaugeProperty, WidgetProperty } from '../../../_models/hmi';
import { GaugePropertyData } from '../gauge-property.component';

@Component({
    selector: 'flex-analytics',
    templateUrl: './flex-analytics.component.html',
    styleUrls: ['./flex-analytics.component.scss'],
    encapsulation: ViewEncapsulation.None,
})
export class FlexAnalyticsComponent implements OnInit {

    @Input() data: GaugePropertyData;
    @Input() property: GaugeProperty | WidgetProperty;

    constructor() { }

    ngOnInit() {
        if (!this.property) {
            this.property = new GaugeProperty();
        }
        
        if (!this.property.analytics) {
            this.property.analytics = {
                enabled: false,
                assetId: '',
                assetType: 'centrifugal_pump',
                specs: {
                    ratedPower_kW: 0,
                    ratedFlow_m3h: 0,
                    ratedHead_m: 0,
                    ratedEfficiency: 0,
                    curve: []
                },
                tagMap: {},
                outputs: []
            };
        }
        if (!this.property.analytics.specs.curve) {
            this.property.analytics.specs.curve = [];
        }
    }

    addCurvePoint() {
        this.property.analytics.specs.curve.push({ flow: 0, head: 0 });
    }

    removeCurvePoint(index: number) {
        this.property.analytics.specs.curve.splice(index, 1);
    }

    onTagChanged(mappingKey: string, event: any) {
        if (event && event.variableId) {
            this.property.analytics.tagMap[mappingKey] = event.variableId;
        } else {
            delete this.property.analytics.tagMap[mappingKey];
        }
    }
}
