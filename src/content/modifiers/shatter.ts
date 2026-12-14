import type { ModifierDefinition } from '../../core/types';
import { vec3Clone, vec3Length, vec3RotateY, vec3Scale } from '../../core/math/vec3';

function spawnShatterFragments(
  entity: Parameters<NonNullable<ModifierDefinition['onExpire']>>[0],
  world: Parameters<NonNullable<ModifierDefinition['onExpire']>>[1]
): void {
  if (entity.customState['isFragment'] === true) return;
  if (entity.customState['hasShattered'] === true) return;

  entity.customState['hasShattered'] = true;
  const count = Math.max(3, entity.blueprint.stats.shatterCount);
  const speed = Math.max(8, vec3Length(entity.velocity) * 0.75);

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const baseDir = { x: 1, y: 0.25, z: 0 };
    const fragmentVelocity = vec3Scale(vec3RotateY(baseDir, angle), speed);
    world.spawnChildSpell(entity, {
      position: vec3Clone(entity.position),
      velocity: fragmentVelocity,
      radius: Math.max(0.2, entity.radius * 0.45),
      maxLifetime: Math.max(0.6, entity.maxLifetime * 0.35),
      customState: { isChild: true, isFragment: true },
    });
  }
}

export const SHATTER_MODIFIER: ModifierDefinition = {
  id: 'SHATTER',
  displayName: 'Shatter',
  category: 'COLLISION',
  defaultKey: 'L',
  executionPriority: 60,
  unlockStage: 'CONJURER',
  description: 'Fractures the spell into explosive radial shards on impact or expiry.',
  onCompile(stats, tags, intensity) {
    stats.shatterCount += Math.max(3, Math.round(4 * intensity));
    tags.add('SHATTERING');
  },
  onCollide(entity, _hit, world) {
    if (entity.remainingPierces > 0) return;
    spawnShatterFragments(entity, world);
  },
  onExpire(entity, world) {
    spawnShatterFragments(entity, world);
  },
};
