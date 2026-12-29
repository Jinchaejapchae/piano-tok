import type { InteractiveLesson, LessonStep } from '../types/music';

export interface LessonState {
  lesson: InteractiveLesson;
  stepIndex: number;
  totalSteps: number;
  currentStep: LessonStep;
  drillProgress: number;
  drillTotal: number;
  stepCompleted: boolean;
  isLastStep: boolean;
  nextExpectedMidi: number | null;
}

export class LessonRunner {
  private lesson: InteractiveLesson | null = null;
  private stepIndex = 0;
  private drillProgress = 0;

  load(lesson: InteractiveLesson): void {
    this.lesson = lesson;
    this.stepIndex = 0;
    this.drillProgress = 0;
  }

  private currentStep(): LessonStep {
    if (!this.lesson) throw new Error('Lesson not loaded');
    return this.lesson.steps[this.stepIndex];
  }

  private getExpectedMidi(step: LessonStep): number | null {
    if (step.kind !== 'key-drill' || !step.targetMidis || step.targetMidis.length === 0) {
      return null;
    }
    const total = step.requiredHits ?? step.targetMidis.length;
    if (this.drillProgress >= total) return null;
    if (step.targetMidis.length === 1) return step.targetMidis[0];
    return step.targetMidis[this.drillProgress % step.targetMidis.length];
  }

  handleKeyPress(midi: number): {
    accepted: boolean;
    completedStep: boolean;
    progress: number;
    total: number;
  } {
    const step = this.currentStep();
    if (step.kind !== 'key-drill') {
      return { accepted: false, completedStep: true, progress: 0, total: 0 };
    }
    const total = step.requiredHits ?? step.targetMidis?.length ?? 1;
    const expected = this.getExpectedMidi(step);
    if (expected === null) {
      return { accepted: false, completedStep: true, progress: this.drillProgress, total };
    }
    if (midi !== expected) {
      return { accepted: false, completedStep: false, progress: this.drillProgress, total };
    }

    this.drillProgress += 1;
    const completedStep = this.drillProgress >= total;
    return { accepted: true, completedStep, progress: this.drillProgress, total };
  }

  next(): boolean {
    if (!this.lesson) return false;
    if (this.stepIndex < this.lesson.steps.length - 1) {
      this.stepIndex += 1;
      this.drillProgress = 0;
      return true;
    }
    return false;
  }

  prev(): boolean {
    if (!this.lesson) return false;
    if (this.stepIndex > 0) {
      this.stepIndex -= 1;
      this.drillProgress = 0;
      return true;
    }
    return false;
  }

  getState(): LessonState {
    if (!this.lesson) throw new Error('Lesson not loaded');
    const step = this.currentStep();
    const drillTotal = step.kind === 'key-drill' ? (step.requiredHits ?? step.targetMidis?.length ?? 1) : 0;
    const stepCompleted = step.kind === 'info' || this.drillProgress >= drillTotal;
    return {
      lesson: this.lesson,
      stepIndex: this.stepIndex,
      totalSteps: this.lesson.steps.length,
      currentStep: step,
      drillProgress: this.drillProgress,
      drillTotal,
      stepCompleted,
      isLastStep: this.stepIndex === this.lesson.steps.length - 1,
      nextExpectedMidi: this.getExpectedMidi(step),
    };
  }
}
