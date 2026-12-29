import type { EngineSnapshot } from '../engine/practiceEngine';
import { computeMeasureAccidentals, resolvePitchDisplay } from '../theory/pitch';
import type { KeySignature, NoteEvent, Song } from '../types/music';
import { getLedgerLineSteps, noteYOffset, type StaffClef } from './sheetLayout';

export interface SheetRenderOptions {
  showSolfege: boolean;
  showFingers: boolean;
  showRainbowColors: boolean;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export class SheetRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private song: Song | null = null;
  private smoothBeat = 0;
  private shakeUntilMs = 0;
  private particles: SparkleParticle[] = [];
  private lastNotePositions = new Map<string, { x: number; y: number; color: string }>();
  private resizeObserver: ResizeObserver | null = null;

  mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
  }

  resize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
  }

  setSong(song: Song | null): void {
    this.song = song;
    this.smoothBeat = 0;
    this.particles = [];
    this.lastNotePositions.clear();
  }

  triggerHitSparkle(noteIds: string[]): void {
    for (const id of noteIds) {
      const pos = this.lastNotePositions.get(id);
      if (!pos) continue;
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
        const speed = 1.2 + Math.random() * 2.2;
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          life: 0,
          maxLife: 26 + Math.random() * 14,
          color: i % 2 === 0 ? '#FFD166' : pos.color,
          size: 3 + Math.random() * 3.5,
        });
      }
    }
  }

  triggerWrongShake(nowMs = performance.now()): void {
    this.shakeUntilMs = nowMs + 280;
  }

  render(snapshot: EngineSnapshot | null, options: SheetRenderOptions, nowMs = performance.now()): void {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Cream pastel staff background
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, width, height);

    const song = snapshot?.song ?? this.song;
    if (!song) {
      ctx.restore();
      return;
    }

    const targetBeat = snapshot ? snapshot.currentBeat : 0;
    this.smoothBeat += (targetBeat - this.smoothBeat) * 0.22;
    if (Math.abs(targetBeat - this.smoothBeat) < 0.005) {
      this.smoothBeat = targetBeat;
    }

    const isGrand = song.clefMode === 'grand';
    const lineSpacing = isGrand ? Math.max(8, Math.min(12, height / 20)) : Math.max(12, Math.min(17, height / 12));
    const trebleCenterY = isGrand ? height * 0.31 : height * 0.5;
    const bassCenterY = height * 0.72;
    const playheadX = Math.max(115, Math.min(185, width * 0.24));
    const pxPerBeat = Math.max(62, Math.min(92, width / 10.5));

    // Gentle horizontal shake on wrong press
    const shakeX =
      nowMs < this.shakeUntilMs
        ? Math.sin(((this.shakeUntilMs - nowMs) / 280) * Math.PI * 5) * 6
        : 0;

    // Draw staff lines
    this.drawStaffLines(ctx, width, trebleCenterY, lineSpacing);
    this.drawClef(ctx, 'treble', 28, trebleCenterY, lineSpacing);
    this.drawKeySignature(ctx, song.keySignature, 'treble', 64, trebleCenterY, lineSpacing);

    if (isGrand) {
      this.drawStaffLines(ctx, width, bassCenterY, lineSpacing);
      this.drawClef(ctx, 'bass', 28, bassCenterY, lineSpacing);
      this.drawKeySignature(ctx, song.keySignature, 'bass', 64, bassCenterY, lineSpacing);
      // Connecting brace line on left
      ctx.strokeStyle = '#9D8CA1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(16, trebleCenterY - 2 * lineSpacing);
      ctx.lineTo(16, bassCenterY + 2 * lineSpacing);
      ctx.stroke();
    }

    // Playhead soft highlight column
    const grad = ctx.createLinearGradient(playheadX - 24, 0, playheadX + 24, 0);
    grad.addColorStop(0, 'rgba(255, 122, 144, 0)');
    grad.addColorStop(0.5, 'rgba(255, 122, 144, 0.14)');
    grad.addColorStop(1, 'rgba(255, 122, 144, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(playheadX - 24, 8, 48, height - 16);

    ctx.strokeStyle = 'rgba(255, 122, 144, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(playheadX, 12);
    ctx.lineTo(playheadX, height - 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // Measure barlines
    const beatsPerMeasure = Number(song.timeSignature.split('/')[0]) || 4;
    const totalMeasures = Math.ceil((snapshot?.totalBeats ?? 16) / beatsPerMeasure) + 1;
    ctx.strokeStyle = '#D9CEE3';
    ctx.lineWidth = 1.5;
    for (let m = 1; m <= totalMeasures; m++) {
      const mx = playheadX + (m * beatsPerMeasure - this.smoothBeat) * pxPerBeat;
      if (mx < 88 || mx > width + 20) continue;
      ctx.beginPath();
      ctx.moveTo(mx, trebleCenterY - 2 * lineSpacing);
      ctx.lineTo(mx, isGrand ? bassCenterY + 2 * lineSpacing : trebleCenterY + 2 * lineSpacing);
      ctx.stroke();
    }

    // Accidental map
    const accMap = computeMeasureAccidentals(
      song.notes,
      song.keySignature,
      beatsPerMeasure,
      options.showSolfege
    );

    const targetIds = new Set((snapshot?.targetNotes ?? []).map((n) => n.id));
    const completedIds = snapshot?.completedNoteIds ?? new Set<string>();
    const pulse = 1 + Math.sin(nowMs / 170) * 0.08;

    this.lastNotePositions.clear();

    for (const note of song.notes) {
      const x = playheadX + (note.beat - this.smoothBeat) * pxPerBeat + (targetIds.has(note.id) ? shakeX : 0);
      if (x < 82 || x > width + 48) continue;

      const clef: StaffClef = isGrand && note.hand === 'L' ? 'bass' : 'treble';
      const staffY = clef === 'treble' ? trebleCenterY : bassCenterY;
      const pitch = resolvePitchDisplay(note.midi, song.keySignature, note.spelling);
      const y = staffY + noteYOffset(pitch.diatonicStep, clef, lineSpacing);
      const isTarget = targetIds.has(note.id);
      const isDone = completedIds.has(note.id);

      const handColor = note.hand === 'R' ? '#FF7A90' : '#56B4E9';
      const fillColor = isDone
        ? '#B7D7C2'
        : options.showRainbowColors
          ? pitch.colorHex
          : handColor;

      this.lastNotePositions.set(note.id, { x, y, color: fillColor });

      // Ledger lines
      const ledgers = getLedgerLineSteps(pitch.diatonicStep, clef);
      if (ledgers.length > 0) {
        ctx.strokeStyle = '#9D8CA1';
        ctx.lineWidth = 1.5;
        for (const step of ledgers) {
          const ly = staffY + noteYOffset(step, clef, lineSpacing);
          ctx.beginPath();
          ctx.moveTo(x - lineSpacing * 1.05, ly);
          ctx.lineTo(x + lineSpacing * 1.05, ly);
          ctx.stroke();
        }
      }

      // Target glow halo
      if (isTarget) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, lineSpacing * 1.15 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = note.hand === 'R' ? 'rgba(255, 122, 144, 0.28)' : 'rgba(86, 180, 233, 0.28)';
        ctx.fill();
        ctx.restore();
      }

      // Accidental symbol
      const acc = accMap.get(note.id);
      if (acc && acc.symbol) {
        ctx.save();
        ctx.font = `700 ${Math.round(lineSpacing * 1.25)}px "Gowun Dodum", sans-serif`;
        ctx.fillStyle = acc.isHelper ? 'rgba(92, 74, 96, 0.55)' : '#3A2E39';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const glyph = acc.symbol === '#' ? '♯' : acc.symbol === 'b' ? '♭' : '♮';
        ctx.fillText(glyph, x - lineSpacing * 0.72, y);
        ctx.restore();
      }

      // Draw notehead (whole / half hollow, quarter / eighth filled)
      this.drawNoteGlyph(ctx, x, y, note, lineSpacing, fillColor, isTarget ? pulse : 1);

      // Solfege label & finger badge
      if (options.showSolfege) {
        ctx.save();
        ctx.font = `700 ${Math.max(11, Math.round(lineSpacing * 0.85))}px "Gowun Dodum", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isDone ? '#8BA396' : '#3A2E39';
        const labelY = clef === 'treble' ? y + lineSpacing * 1.35 : y + lineSpacing * 1.35;
        ctx.fillText(pitch.koreanName, x, labelY);
        ctx.restore();
      }

      if (options.showFingers && note.finger) {
        ctx.save();
        const badgeY = y - lineSpacing * 1.3;
        ctx.beginPath();
        ctx.arc(x, badgeY, Math.max(7, lineSpacing * 0.52), 0, Math.PI * 2);
        ctx.fillStyle = isDone ? '#E2EFE7' : note.hand === 'R' ? '#FFE3E8' : '#E0F2FE';
        ctx.fill();
        ctx.font = `700 ${Math.max(10, Math.round(lineSpacing * 0.72))}px "Gowun Dodum", sans-serif`;
        ctx.fillStyle = isDone ? '#7D9B89' : note.hand === 'R' ? '#D94862' : '#2579B0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(note.finger), x, badgeY + 0.5);
        ctx.restore();
      }
    }

    // Count-in overlay in Rhythm Mode
    if (snapshot && snapshot.countInRemaining > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 253, 248, 0.75)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = '700 54px "Jua", sans-serif';
      ctx.fillStyle = '#FF7A90';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`준비! ${snapshot.countInRemaining}`, width / 2, height / 2);
      ctx.restore();
    }

    // Update & render star particles
    this.updateAndDrawParticles(ctx);

    ctx.restore();
  }

  private drawStaffLines(ctx: CanvasRenderingContext2D, width: number, centerY: number, spacing: number): void {
    ctx.strokeStyle = '#C9BED4';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      const y = centerY + i * spacing;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(width - 16, y);
      ctx.stroke();
    }
  }

  private drawClef(ctx: CanvasRenderingContext2D, clef: StaffClef, x: number, centerY: number, spacing: number): void {
    ctx.save();
    ctx.fillStyle = '#6E5A75';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (clef === 'treble') {
      ctx.font = `${Math.round(spacing * 4.5)}px serif`;
      ctx.fillText('𝄞', x, centerY + spacing * 0.25);
    } else {
      ctx.font = `${Math.round(spacing * 3.4)}px serif`;
      ctx.fillText('𝄢', x, centerY - spacing * 0.2);
    }
    ctx.restore();
  }

  private drawKeySignature(
    ctx: CanvasRenderingContext2D,
    keySig: KeySignature,
    clef: StaffClef,
    x: number,
    centerY: number,
    spacing: number
  ): void {
    if (keySig === 'C') return;
    ctx.save();
    ctx.fillStyle = '#6E5A75';
    ctx.font = `700 ${Math.round(spacing * 1.45)}px "Gowun Dodum", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (keySig === 'G') {
      // F#5 on treble (step 10), F#3 on bass (step -4)
      const step = clef === 'treble' ? 10 : -4;
      ctx.fillText('♯', x, centerY + noteYOffset(step, clef, spacing));
    } else if (keySig === 'F') {
      // Bb4 on treble (step 6), Bb2 on bass (step -8)
      const step = clef === 'treble' ? 6 : -8;
      ctx.fillText('♭', x, centerY + noteYOffset(step, clef, spacing));
    }
    ctx.restore();
  }

  private drawNoteGlyph(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    note: NoteEvent,
    spacing: number,
    color: string,
    scale: number
  ): void {
    const rx = spacing * 0.62 * scale;
    const ry = spacing * 0.46 * scale;
    const isWhole = note.duration >= 3.5;
    const isHalf = note.duration >= 1.75 && note.duration < 3.5;
    const isEighth = note.duration <= 0.6;
    const isDotted = Math.abs(note.duration - 1.5) < 0.05 || Math.abs(note.duration - 3) < 0.05;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.26);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (isWhole || isHalf) {
      ctx.fillStyle = '#FFFDF8';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();

    if (isDotted) {
      ctx.beginPath();
      ctx.arc(x + rx + 5, y - 1, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    // Stem (all except whole note)
    if (!isWhole) {
      const stemH = spacing * 2.5;
      const stemX = x + rx - 1.2;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(stemX, y);
      ctx.lineTo(stemX, y - stemH);
      ctx.stroke();

      if (isEighth) {
        ctx.beginPath();
        ctx.moveTo(stemX, y - stemH);
        ctx.quadraticCurveTo(stemX + spacing * 0.9, y - stemH + spacing * 0.6, stemX + spacing * 0.5, y - stemH + spacing * 1.45);
        ctx.stroke();
      }
    }
  }

  private updateAndDrawParticles(ctx: CanvasRenderingContext2D): void {
    const remaining: SparkleParticle[] = [];
    for (const p of this.particles) {
      p.life += 1;
      if (p.life >= p.maxLife) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      remaining.push(p);
    }
    this.particles = remaining;
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }
}
