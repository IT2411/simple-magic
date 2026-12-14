import type { SemanticParser } from '../core/semantic/semantic-parser';
import type { SpellEngine } from '../core/spell-engine/spell-engine';
import type {
  CanonicalModifierInstance,
  ElementId,
  ModifierId,
  QualityPreset,
  SpellBlueprint,
} from '../core/types';

export interface SandboxHudCallbacks {
  onCastBlueprint: (blueprint: SpellBlueprint) => void;
  onPreviewColorChange: (hexColor: string) => void;
  onSealChime: (chainLength: number) => void;
  onResetMeadow: () => void;
  onQualityChange: (preset: QualityPreset) => void;
  onToggleMute: () => boolean;
  onTextInputFocusChange: (focused: boolean) => void;
  onRequestPointerLock: () => void;
}

const ELEMENT_HOTKEYS: readonly ElementId[] = [
  'FIRE',
  'WATER',
  'WIND',
  'EARTH',
  'LIGHT',
  'DARK',
  'TIME',
  'SPACE',
];

const QUALITY_CYCLE: readonly QualityPreset[] = ['LOW', 'MEDIUM', 'HIGH'];

export class SandboxHud {
  private readonly engine: SpellEngine;
  private readonly parser: SemanticParser;
  private readonly callbacks: SandboxHudCallbacks;
  private readonly root: HTMLDivElement;

  private selectedElements: ElementId[] = ['FIRE'];
  private selectedModifiers: ModifierId[] = [];
  private quality: QualityPreset = 'MEDIUM';

  private statusEl!: HTMLDivElement;
  private hpFillEl!: HTMLDivElement;
  private hpLabelEl!: HTMLSpanElement;
  private fpsEl!: HTMLDivElement;
  private spellNameEl!: HTMLDivElement;
  private runeStripEl!: HTMLDivElement;
  private toastEl!: HTMLDivElement;
  private inputEl!: HTMLInputElement;
  private elementBtns = new Map<ElementId, HTMLButtonElement>();
  private modifierBtns = new Map<ModifierId, HTMLButtonElement>();

  public constructor(
    mount: HTMLElement,
    engine: SpellEngine,
    parser: SemanticParser,
    callbacks: SandboxHudCallbacks
  ) {
    this.engine = engine;
    this.parser = parser;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.style.cssText =
      'position:fixed;inset:0;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;color:#f4f7ff;user-select:none;z-index:10;';
    mount.appendChild(this.root);

    this.buildDom();
    this.bindHotkeys();
    this.refreshPreview();
  }

  public setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  public setVitality(hp: number, maxHp: number): void {
    const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
    this.hpFillEl.style.width = pct + "%";
    this.hpLabelEl.textContent = "HP " + Math.round(hp) + "/" + maxHp;
  }

  public setFps(fps: number, activeSpells: number): void {
    this.fpsEl.textContent = `${fps} FPS · ${activeSpells} active · ${this.quality}`;
  }

  public showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.style.opacity = '1';
    window.setTimeout(() => {
      this.toastEl.style.opacity = '0';
    }, 1800);
  }

  public castCurrentSelection(): void {
    if (this.selectedElements.length === 0) return;
    const modifiers: CanonicalModifierInstance[] = this.selectedModifiers.map((id) => ({
      id,
      intensity: 1.0,
    }));
    const blueprint = this.engine.compile({
      elements: this.selectedElements,
      modifiers,
      sourceMode: 'INCANTATION',
    });
    this.callbacks.onCastBlueprint(blueprint);
    this.showToast(`Cast: ${blueprint.displayName}`);
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div style="position:absolute;top:50%;left:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border:2px solid rgba(255,255,255,0.75);border-radius:50%;box-shadow:0 0 8px rgba(0,0,0,0.6);"></div>

      <div style="position:absolute;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div style="background:rgba(12,16,26,0.72);backdrop-filter:blur(8px);padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);pointer-events:auto;">
          <div style="font-weight:700;letter-spacing:0.08em;font-size:13px;color:#ffd54f;">SIMPLE MAGIC · SANDBOX</div>
          <div id="sm-status" style="font-size:12px;opacity:0.85;margin-top:2px;">Booting 3D meadow...</div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
            <div style="width:130px;height:8px;background:rgba(255,255,255,0.16);border-radius:999px;overflow:hidden;">
              <div id="sm-hp-fill" style="width:80%;height:100%;background:linear-gradient(90deg,#ef5350,#66bb6a);transition:width 0.15s ease;"></div>
            </div>
            <span id="sm-hp-label" style="font-size:11px;font-weight:600;opacity:0.9;">HP 80/100</span>
          </div>
          <div style="font-size:11px;opacity:0.65;margin-top:4px;">Click meadow to look · WASD move · 1–8 Elements (2 fuse!) · LMB Cast · Enter incantation · R reset</div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;pointer-events:auto;">
          <div id="sm-fps" style="background:rgba(12,16,26,0.72);padding:8px 12px;border-radius:10px;font-size:12px;border:1px solid rgba(255,255,255,0.14);">-- FPS</div>
          <button id="sm-quality" style="cursor:pointer;background:rgba(12,16,26,0.78);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:8px 10px;font-size:12px;">Quality: MED</button>
          <button id="sm-reset" style="cursor:pointer;background:rgba(12,16,26,0.78);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:8px 10px;font-size:12px;">Reset (R)</button>
          <button id="sm-mute" style="cursor:pointer;background:rgba(12,16,26,0.78);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:8px 10px;font-size:12px;">Audio: ON</button>
        </div>
      </div>

      <div id="sm-toast" style="position:absolute;top:92px;left:50%;transform:translateX(-50%);background:rgba(14,18,30,0.86);padding:8px 16px;border-radius:999px;font-size:13px;font-weight:600;border:1px solid rgba(255,213,79,0.4);opacity:0;transition:opacity 0.25s ease;"></div>

      <div style="position:absolute;bottom:16px;left:50%;transform:translateX(-50%);width:min(820px,94vw);display:flex;flex-direction:column;gap:8px;pointer-events:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(12,16,26,0.78);backdrop-filter:blur(8px);padding:8px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.15);">
          <div id="sm-spell-name" style="font-weight:700;font-size:15px;">Fire Orb</div>
          <div id="sm-runes" style="display:flex;gap:6px;flex-wrap:wrap;font-size:11px;"></div>
        </div>

        <form id="sm-form" style="display:flex;gap:8px;">
          <input id="sm-input" type="text" placeholder='Incantation: e.g. "giant spinning flaming ice that chases enemies" (Enter to cast)'
            style="flex:1;padding:10px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(10,13,22,0.85);color:#fff;font-size:13px;outline:none;" />
          <button type="submit" style="cursor:pointer;padding:10px 16px;border-radius:10px;border:none;background:#ff7043;color:#fff;font-weight:700;font-size:13px;">Cast</button>
          <button id="sm-clear" type="button" style="cursor:pointer;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(12,16,26,0.85);color:#fff;font-size:12px;">Clear</button>
        </form>

        <div id="sm-elements" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;"></div>
        <div id="sm-modifiers" style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;"></div>
      </div>
    `;

    this.statusEl = this.root.querySelector('#sm-status') as HTMLDivElement;
    this.hpFillEl = this.root.querySelector('#sm-hp-fill') as HTMLDivElement;
    this.hpLabelEl = this.root.querySelector('#sm-hp-label') as HTMLSpanElement;
    this.fpsEl = this.root.querySelector('#sm-fps') as HTMLDivElement;
    this.spellNameEl = this.root.querySelector('#sm-spell-name') as HTMLDivElement;
    this.runeStripEl = this.root.querySelector('#sm-runes') as HTMLDivElement;
    this.toastEl = this.root.querySelector('#sm-toast') as HTMLDivElement;
    this.inputEl = this.root.querySelector('#sm-input') as HTMLInputElement;

    const elementsBox = this.root.querySelector('#sm-elements') as HTMLDivElement;
    ELEMENT_HOTKEYS.forEach((id, idx) => {
      const def = this.engine.registries.elements.getOrThrow(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${idx + 1} ${def.displayName}`;
      btn.style.cssText = `cursor:pointer;padding:5px 10px;border-radius:8px;border:1px solid ${def.vfx.primaryColor};background:rgba(14,18,30,0.82);color:#fff;font-size:12px;font-weight:600;`;
      btn.addEventListener('click', () => this.toggleElement(id));
      elementsBox.appendChild(btn);
      this.elementBtns.set(id, btn);
    });

    const modsBox = this.root.querySelector('#sm-modifiers') as HTMLDivElement;
    for (const def of this.engine.registries.modifiers.list()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = def.displayName;
      btn.style.cssText =
        'cursor:pointer;padding:4px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.2);background:rgba(14,18,30,0.75);color:#dfe6ff;font-size:11px;';
      btn.addEventListener('click', () => this.toggleModifier(def.id));
      modsBox.appendChild(btn);
      this.modifierBtns.set(def.id, btn);
    }

    const form = this.root.querySelector('#sm-form') as HTMLFormElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.castFromTextInput();
    });

    this.inputEl.addEventListener('focus', () => this.callbacks.onTextInputFocusChange(true));
    this.inputEl.addEventListener('blur', () => this.callbacks.onTextInputFocusChange(false));

    const clearBtn = this.root.querySelector('#sm-clear') as HTMLButtonElement;
    clearBtn.addEventListener('click', () => {
      this.selectedModifiers = [];
      this.selectedElements = ['FIRE'];
      this.inputEl.value = '';
      this.refreshPreview();
    });

    const resetBtn = this.root.querySelector('#sm-reset') as HTMLButtonElement;
    resetBtn.addEventListener('click', () => this.callbacks.onResetMeadow());

    const qualityBtn = this.root.querySelector('#sm-quality') as HTMLButtonElement;
    qualityBtn.addEventListener('click', () => {
      const nextIdx = (QUALITY_CYCLE.indexOf(this.quality) + 1) % QUALITY_CYCLE.length;
      this.quality = QUALITY_CYCLE[nextIdx] ?? 'MEDIUM';
      qualityBtn.textContent = `Quality: ${this.quality}`;
      this.callbacks.onQualityChange(this.quality);
    });

    const muteBtn = this.root.querySelector('#sm-mute') as HTMLButtonElement;
    muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      muteBtn.textContent = muted ? 'Audio: OFF' : 'Audio: ON';
    });
  }

  private bindHotkeys(): void {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement === this.inputEl) {
        if (e.key === 'Escape') {
          this.inputEl.blur();
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        document.exitPointerLock?.();
        this.inputEl.focus();
        return;
      }

      if (e.code === 'KeyR') {
        this.callbacks.onResetMeadow();
        return;
      }

      if (e.code === 'Backspace') {
        this.selectedModifiers = [];
        this.refreshPreview();
        return;
      }

      const digitMatch = /^Digit([1-8])$/.exec(e.code);
      if (digitMatch?.[1]) {
        const idx = Number.parseInt(digitMatch[1], 10) - 1;
        const el = ELEMENT_HOTKEYS[idx];
        if (el) this.toggleElement(el);
      }
    });

    window.addEventListener('mousedown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && this.root.contains(target)) return;
      if (e.button === 0) {
        if (document.pointerLockElement === null) {
          this.callbacks.onRequestPointerLock();
        }
        this.castCurrentSelection();
      }
    });
  }

  private toggleElement(id: ElementId): void {
    if (this.selectedElements.includes(id)) {
      if (this.selectedElements.length > 1) {
        this.selectedElements = this.selectedElements.filter((e) => e !== id);
      }
    } else if (this.selectedElements.length < 2) {
      this.selectedElements = [...this.selectedElements, id];
    } else {
      this.selectedElements = [this.selectedElements[1] ?? id, id];
    }
    this.callbacks.onSealChime(this.selectedElements.length + this.selectedModifiers.length - 1);
    this.refreshPreview();
  }

  private toggleModifier(id: ModifierId): void {
    if (this.selectedModifiers.includes(id)) {
      this.selectedModifiers = this.selectedModifiers.filter((m) => m !== id);
    } else {
      this.selectedModifiers = [...this.selectedModifiers, id];
      this.callbacks.onSealChime(this.selectedElements.length + this.selectedModifiers.length - 1);
    }
    this.refreshPreview();
  }

  private castFromTextInput(): void {
    const raw = this.inputEl.value.trim();
    if (!raw) {
      this.castCurrentSelection();
      this.inputEl.blur();
      return;
    }

    const parsed = this.parser.parse(raw);
    const intent = parsed.toSpellIntent({ fallbackElements: this.selectedElements });
    try {
      const blueprint = this.engine.compile(intent);
      this.selectedElements = [...blueprint.originalElements];
      this.selectedModifiers = blueprint.modifiers.map((m) => m.id);
      this.refreshPreview();
      this.callbacks.onCastBlueprint(blueprint);
      this.showToast(`Cast: ${blueprint.displayName}`);
      this.inputEl.value = '';
      this.inputEl.blur();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Could not interpret spell');
    }
  }

  private refreshPreview(): void {
    const blueprint = this.engine.compile({
      elements: this.selectedElements,
      modifiers: this.selectedModifiers.map((id) => ({ id, intensity: 1.0 })),
      sourceMode: 'INCANTATION',
    });

    this.spellNameEl.textContent = blueprint.displayName;
    this.spellNameEl.style.color = blueprint.vfx.primaryColor;
    this.callbacks.onPreviewColorChange(blueprint.vfx.primaryColor);

    this.runeStripEl.innerHTML = '';
    const badges: string[] = [`${blueprint.archetype}`, `${blueprint.vitalityMode}`,
      ...blueprint.elements,
      ...(blueprint.fusionId ? [`FUSION:${blueprint.fusionId}`] : []),
      ...blueprint.modifiers.map((m) => m.id),
      ...blueprint.hybrids.map((h) => `HYBRID:${h}`),
    ];

    for (const badge of badges) {
      const span = document.createElement('span');
      span.textContent = badge;
      span.style.cssText =
        'padding:2px 7px;border-radius:999px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.2);';
      this.runeStripEl.appendChild(span);
    }

    for (const [id, btn] of this.elementBtns.entries()) {
      const active = this.selectedElements.includes(id);
      btn.style.boxShadow = active ? '0 0 12px rgba(255,255,255,0.55)' : 'none';
      btn.style.opacity = active ? '1' : '0.62';
    }

    for (const [id, btn] of this.modifierBtns.entries()) {
      const active = this.selectedModifiers.includes(id);
      btn.style.background = active ? 'rgba(255,171,0,0.35)' : 'rgba(14,18,30,0.75)';
      btn.style.borderColor = active ? '#ffd54f' : 'rgba(255,255,255,0.2)';
    }
  }
}
