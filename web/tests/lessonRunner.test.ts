import { describe, expect, it } from 'vitest';
import { BUILTIN_LESSONS } from '../src/data/lessons';
import { LessonRunner } from '../src/engine/lessonRunner';

describe('LessonRunner', () => {
  it('walks through info steps and validates interactive key drills', () => {
    const runner = new LessonRunner();
    runner.load(BUILTIN_LESSONS[0]);

    expect(runner.getState().stepIndex).toBe(0);
    expect(runner.getState().currentStep.kind).toBe('info');

    runner.next();
    expect(runner.getState().stepIndex).toBe(1);
    expect(runner.getState().currentStep.kind).toBe('key-drill');

    // Wrong key rejected
    expect(runner.handleKeyPress(62).accepted).toBe(false);
    // Target C4 (60) x3 completes step
    expect(runner.handleKeyPress(60).completedStep).toBe(false);
    expect(runner.handleKeyPress(60).completedStep).toBe(false);
    const done = runner.handleKeyPress(60);
    expect(done.accepted).toBe(true);
    expect(done.completedStep).toBe(true);

    // Step 2: C4 D4 E4 F4 G4 sequence
    runner.next();
    for (const midi of [60, 62, 64, 65]) {
      expect(runner.handleKeyPress(midi).accepted).toBe(true);
    }
    const last = runner.handleKeyPress(67);
    expect(last.completedStep).toBe(true);
    expect(runner.getState().isLastStep).toBe(true);
  });
});
