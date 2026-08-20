import { Component, EventEmitter, Input, OnInit, OnChanges, Output } from '@angular/core';
import { View, FlowData, FlowDataBlock, FlowDataStep } from '../../_models/hmi';

@Component({
  selector: 'app-flow-definition',
  templateUrl: './flow-definition.component.html',
  styleUrls: ['./flow-definition.component.css']
})
export class FlowDefinitionComponent implements OnInit {

  @Input() view: View;
  @Output() save = new EventEmitter<FlowData>();

  steps: FlowDataStep[] = [];
  activeStepIndex: number = -1;

  constructor() { }

  ngOnInit(): void {
    this.loadExistingFlow();
  }

  ngOnChanges(): void {
    this.loadExistingFlow();
  }

  loadExistingFlow() {
    this.steps = [];
    this.activeStepIndex = -1;
    if (this.view && this.view.flowData && this.view.flowData.steps) {
      this.steps = JSON.parse(JSON.stringify(this.view.flowData.steps));
    }
  }

  addStep() {
    const nextNum = this.steps.length + 1;
    this.steps.push({
      stepId: 'step_' + nextNum,
      name: 'Step ' + nextNum,
      blocks: []
    });
    this.activeStepIndex = this.steps.length - 1;
  }

  removeStep(index: number) {
    this.steps.splice(index, 1);
    if (this.activeStepIndex >= this.steps.length) {
      this.activeStepIndex = this.steps.length - 1;
    }
  }

  setActiveStep(index: number) {
    this.activeStepIndex = index;
  }

  moveStepUp(index: number) {
    if (index > 0) {
      const temp = this.steps[index];
      this.steps[index] = this.steps[index - 1];
      this.steps[index - 1] = temp;
      if (this.activeStepIndex === index) {
        this.activeStepIndex = index - 1;
      } else if (this.activeStepIndex === index - 1) {
        this.activeStepIndex = index;
      }
    }
  }

  moveStepDown(index: number) {
    if (index < this.steps.length - 1) {
      const temp = this.steps[index];
      this.steps[index] = this.steps[index + 1];
      this.steps[index + 1] = temp;
      if (this.activeStepIndex === index) {
        this.activeStepIndex = index + 1;
      } else if (this.activeStepIndex === index + 1) {
        this.activeStepIndex = index;
      }
    }
  }

  addBlock(element: any) {
    if (!element || !element.id) return;
    if (this.activeStepIndex === -1) {
      // Create a step automatically if none exists
      this.addStep();
    }
    
    const activeStep = this.steps[this.activeStepIndex];
    
    // Check if already added to THIS step
    const exists = activeStep.blocks.find(b => b.id === element.id);
    if (exists) return;

    let name = element.getAttribute ? element.getAttribute('name') : element.name;
    const type = element.getAttribute ? element.getAttribute('type') : element.type;

    if (!name || name.trim() === '') {
       name = element.id; // Fallback
    }

    activeStep.blocks.push({
      id: element.id,
      name: `${name} (${element.id})`,
      type: type || 'unknown'
    });
  }

  removeBlock(stepIndex: number, blockIndex: number) {
    this.steps[stepIndex].blocks.splice(blockIndex, 1);
  }

  onSave() {
    const flowData: FlowData = {
      steps: this.steps
    };
    this.save.emit(flowData);
  }

  onClear() {
    this.steps = [];
    this.activeStepIndex = -1;
  }
}
