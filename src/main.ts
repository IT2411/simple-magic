import { SemanticParser } from './core/semantic/semantic-parser';
import { createCoreSpellEngine } from './core/spell-engine/create-engine';
import { SandboxHud } from './ui/sandbox-hud';
import { MeadowHost } from './world/meadow-host';

export const ENGINE_VERSION = '0.2.0';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;

  root.innerHTML = '';
  root.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#0e1018;';

  const engine = createCoreSpellEngine();
  const parser = new SemanticParser();

  let hud: SandboxHud | null = null;

  const host = new MeadowHost(root, engine, {
    onStatus: (msg) => hud?.setStatus(msg),
    onFpsUpdate: (fps, activeSpells) => hud?.setFps(fps, activeSpells),
    onReaction: (name) => hud?.showToast(`Elemental Reaction: ${name}!`),
  });

  hud = new SandboxHud(root, engine, parser, {
    onCastBlueprint: (bp) => host.castSpell(bp),
    onPreviewColorChange: (hex) => host.setPreviewColor(hex),
    onSealChime: (idx) => host.audioEngine.playSealChime(idx),
    onResetMeadow: () => host.resetMeadow(),
    onQualityChange: (preset) => host.setQualityPreset(preset),
    onToggleMute: () => {
      const next = !host.audioEngine.isMuted;
      host.audioEngine.setMuted(next);
      return next;
    },
    onTextInputFocusChange: (focused) => host.setInputBlocked(focused),
    onRequestPointerLock: () => host.requestPointerLock(),
  });

  await host.init();
}

if (typeof document !== 'undefined') {
  void bootstrap();
}
