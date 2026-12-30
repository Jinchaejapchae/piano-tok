import type { AutoPressedNote, EngineSnapshot } from '../engine/practiceEngine';
import { computeKeyGeometryMap, type KeyGeometry } from '../input/keyboardLayout';
import { resolvePitchDisplay } from '../theory/pitch';
import type { KeyboardRange, Song } from '../types/music';

export interface WaterfallRenderOptions {
  showSolfege: boolean;
  showFingers: boolean;
  showRainbowColors: boolean;
  beatsVisible?: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export class WaterfallRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private song: Song | null = null;
  private keyGeo = new Map<number, KeyGeometry>();
  private smoothBeat = 0;
  private particles: BurstParticle[] = [];
  private activeUserMidis = new Set<number>();
  private lastAutoSet = new Set<string>();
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
    const h = Math.max(110, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
  }

  setSongAndRange(song: Song | null, range: KeyboardRange): void {
    this.song = song;
    this.keyGeo = computeKeyGeometryMap(range.startMidi, range.endMidi);
    this.smoothBeat = 0;
    this.particles = [];
    this.lastAutoSet.clear();
  }

  setUserPressed(midi: number, active: boolean): void {
    if (active) {
      this.activeUserMidis.add(midi);
    } else {
      this.activeUserMidis.delete(midi);
    }
  }

  spawnKeyBurst(midi: number, color = '#FFD166'): void {
    if (!this.canvas) return;
    const geo = this.keyGeo.get(midi);
    if (!geo) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    const cx = ((geo.leftPct + geo.widthPct / 2) / 100) * w;
    const cy = h - 6;

    for (let i = 0; i < 12; i++) {
      const angle = -Math.PI * (0.12 + Math.random() * 0.76);
      const speed = 1.6 + Math.random() * 3.4;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 10,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 24 + Math.random() * 18,
        color: i % 3 === 0 ? '#FFF4B8' : color,
        size: 3 + Math.random() * 4,
      });
    }
  }

  render(snapshot: EngineSnapshot | null, options: WaterfallRenderOptions, nowMs = performance.now()): void {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Rich starry pastel-night backdrop so glowing note bars pop vividly
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1F1830');
    bg.addColorStop(0.65, '#2C2142');
    bg.addColorStop(1, '#3A2A54');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle key lane guides aligned with keyboard
    for (const geo of this.keyGeo.values()) {
      const x = (geo.leftPct / 100) * width;
      const kw = (geo.widthPct / 100) * width;
      if (!geo.isBlack) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(12, 8, 22, 0.28)';
        ctx.fillRect(x, 0, kw, height);
      }
    }

    const song = snapshot?.song ?? this.song;
    if (!song) {
      ctx.restore();
      return;
    }

    const targetBeat = snapshot ? snapshot.currentBeat : 0;
    const smoothFactor = snapshot?.mode === 'listen' || snapshot?.mode === 'rhythm' ? 0.55 : 0.26;
    this.smoothBeat += (targetBeat - this.smoothBeat) * smoothFactor;
    if (Math.abs(targetBeat - this.smoothBeat) < 0.004) {
      this.smoothBeat = targetBeat;
    }

    const beatsVisible = options.beatsVisible ?? 5.5;
    const hitLineY = height - 8;
    const pxPerBeat = (hitLineY - 12) / beatsVisible;

    // Horizontal beat/measure grid lines
    const beatsPerMeasure = Number(song.timeSignature.split('/')[0]) || 4;
    const startBeat = Math.floor(this.smoothBeat);
    const endBeat = Math.ceil(this.smoothBeat + beatsVisible + 1);
    for (let b = startBeat; b <= endBeat; b++) {
      const y = hitLineY - (b - this.smoothBeat) * pxPerBeat;
      if (y < 0 || y > hitLineY) continue;
      const isMeasure = b % beatsPerMeasure === 0;
      ctx.strokeStyle = isMeasure ? 'rgba(255, 219, 153, 0.22)' : 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = isMeasure ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Spawn sparkles whenever a new auto-pressed note hits the bottom line
    const autoNotes: AutoPressedNote[] = snapshot?.activeAutoNotes ?? [];
    const currentAutoKeys = new Set<string>();
    for (const an of autoNotes) {
      currentAutoKeys.add(an.noteId);
      if (!this.lastAutoSet.has(an.noteId)) {
        this.spawnKeyBurst(an.midi, an.hand === 'R' ? '#FF7A90' : '#56B4E9');
      }
    }
    this.lastAutoSet = currentAutoKeys;

    // Draw glowing light beams rising from active (auto or user pressed) keys
    const beamMap = new Map<number, string>();
    for (const an of autoNotes) {
      beamMap.set(an.midi, an.hand === 'R' ? '#FF7A90' : '#56B4E9');
    }
    for (const midi of this.activeUserMidis) {
      const geo = this.keyGeo.get(midi);
      beamMap.set(midi, geo?.colorHex ?? '#FFD166');
    }
    for (const [midi, color] of beamMap) {
      const geo = this.keyGeo.get(midi);
      if (!geo) continue;
      const x = (geo.leftPct / 100) * width;
      const kw = (geo.widthPct / 100) * width;
      const beam = ctx.createLinearGradient(0, hitLineY, 0, Math.max(0, hitLineY - height * 0.72));
      beam.addColorStop(0, `${color}88`);
      beam.addColorStop(0.5, `${color}2A`);
      beam.addColorStop(1, `${color}00`);
      ctx.fillStyle = beam;
      ctx.fillRect(x, 0, kw, hitLineY);
    }

    // Draw falling note bars (white-key notes first, black-key notes on top)
    const targetIds = new Set((snapshot?.targetNotes ?? []).map((n) => n.id));
    const completedIds = snapshot?.completedNoteIds ?? new Set<string>();
    const pulse = 0.5 + 0.5 * Math.sin(nowMs / 140);

    const drawOrder = [...song.notes].sort((a, b) => {
      const ga = this.keyGeo.get(a.midi)?.isBlack ? 1 : 0;
      const gb = this.keyGeo.get(b.midi)?.isBlack ? 1 : 0;
      return ga - gb;
    });

    for (const note of drawOrder) {
      const geo = this.keyGeo.get(note.midi);
      if (!geo) continue;

      const noteEnd = note.beat + note.duration;
      if (noteEnd < this.smoothBeat - 0.15 || note.beat > this.smoothBeat + beatsVisible + 0.5) {
        continue;
      }

      const bottomY = hitLineY - (note.beat - this.smoothBeat) * pxPerBeat;
      const rawHeight = Math.max(18, note.duration * pxPerBeat - 4);
      const topY = bottomY - rawHeight;
      const clampedBottom = Math.min(hitLineY, bottomY);
      const clampedTop = Math.max(-20, topY);
      const barH = Math.max(12, clampedBottom - clampedTop);

      const pad = geo.isBlack ? 1.5 : 2.5;
      const x = (geo.leftPct / 100) * width + pad;
      const w = Math.max(10, (geo.widthPct / 100) * width - pad * 2);

      const pitch = resolvePitchDisplay(note.midi, song.keySignature, note.spelling);
      const isTarget = targetIds.has(note.id);
      const isAutoActive = currentAutoKeys.has(note.id);
      const isDone = completedIds.has(note.id) && !isAutoActive;

      const baseColor =
        note.hand === 'L'
          ? '#56B4E9'
          : options.showRainbowColors
            ? pitch.colorHex
            : '#FF7A90';

      ctx.save();
      if (isDone) {
        ctx.globalAlpha = 0.42;
      }
      if (isTarget || isAutoActive) {
        ctx.shadowColor = baseColor;
        ctx.shadowBlur = isAutoActive ? 22 : 12 + pulse * 10;
      }

      this.roundRect(ctx, x, clampedTop, w, barH, Math.min(9, w / 2.2));
      const barGrad = ctx.createLinearGradient(x, clampedTop, x + w, clampedBottom);
      barGrad.addColorStop(0, baseColor);
      barGrad.addColorStop(1, geo.isBlack ? this.darken(baseColor) : baseColor);
      ctx.fillStyle = barGrad;
      ctx.fill();

      // Glossy top edge highlight
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isTarget || isAutoActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = isTarget || isAutoActive ? 2.2 : 1;
      ctx.stroke();

      // Solfege / finger inside bar
      if (barH >= 20 && w >= 18 && (options.showSolfege || options.showFingers)) {
        const label = options.showSolfege
          ? options.showFingers && note.finger && w >= 30
            ? `${pitch.koreanName}${note.finger}`
            : pitch.koreanName
          : note.finger
            ? String(note.finger)
            : '';
        if (label) {
          ctx.font = `700 ${Math.min(13, Math.max(9, Math.floor(w * 0.42)))}px "Gowun Dodum", sans-serif`;
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(label, x + w / 2, clampedBottom - 4);
        }
      }
      ctx.restore();
    }

    // Glowing hit line right above keyboard
    const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
    lineGrad.addColorStop(0, '#56B4E9');
    lineGrad.addColorStop(0.5, '#FFD166');
    lineGrad.addColorStop(1, '#FF7A90');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, hitLineY);
    ctx.lineTo(width, hitLineY);
    ctx.stroke();

    // Update & render sparkle particles
    this.updateParticles(ctx);

    // Combo & Rating floating badge (top-right)
    if (snapshot && (snapshot.combo >= 2 || snapshot.lastRating)) {
      ctx.save();
      const bx = width - 16;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      if (snapshot.combo >= 2) {
        ctx.font = '700 24px "Jua", sans-serif';
        ctx.fillStyle = '#FFD166';
        ctx.shadowColor = 'rgba(255, 209, 102, 0.7)';
        ctx.shadowBlur = 10;
        ctx.fillText(`🔥 ${snapshot.combo} COMBO!`, bx, 12);
      }
      if (snapshot.lastRating) {
        ctx.shadowBlur = 0;
        ctx.font = '700 15px "Jua", sans-serif';
        ctx.fillStyle = '#FFE4EE';
        ctx.fillText(snapshot.lastRating, bx, snapshot.combo >= 2 ? 42 : 14);
      }
      ctx.restore();
    }

    // Count-in overlay
    if (snapshot && snapshot.countInRemaining > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(31, 24, 48, 0.65)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = '700 54px "Jua", sans-serif';
      ctx.fillStyle = '#FFD166';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`준비! ${snapshot.countInRemaining}`, width / 2, height / 2);
      ctx.restore();
    }

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  private darken(hex: string): string {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const r = Math.max(0, Math.floor(((n >> 16) & 255) * 0.78));
    const g = Math.max(0, Math.floor(((n >> 8) & 255) * 0.78));
    const b = Math.max(0, Math.floor((n & 255) * 0.78));
    return `rgb(${r}, ${g}, ${b})`;
  }

  private updateParticles(ctx: CanvasRenderingContext2D): void {
    const next: BurstParticle[] = [];
    for (const p of this.particles) {
      p.life += 1;
      if (p.life >= p.maxLife) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.11;
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      next.push(p);
    }
    this.particles = next;
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }
}
