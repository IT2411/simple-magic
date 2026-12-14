import type { OrderedSpellEntry, SpellArchetype, VitalityMode } from '../../core/types';

type MatrixTuple = readonly [
  id: string,
  primary: string,
  secondary: string,
  displayName: string,
  archetype: SpellArchetype,
  vitalityMode: VitalityMode,
  bonusTags: readonly string[],
  primaryColor: string,
  secondaryColor: string,
  description: string,
];

const RAW_64_MATRIX: readonly MatrixTuple[] = [
  // Row 1 — Primary FIRE
  ['INFERNO_NOVA', 'FIRE', 'FIRE', 'Inferno Nova', 'NOVA', 'DAMAGE', ['INFERNO', 'SCORCH'], '#FF3D00', '#FFAB00', 'Massive expanding ring of roaring flames and scorched craters.'],
  ['SCALDING_GEYSER', 'FIRE', 'WATER', 'Scalding Geyser', 'RING_AOE', 'DAMAGE', ['STEAM', 'LAUNCH_UP'], '#FF7043', '#B0BEC5', 'Pressurized boiling steam ring erupting violently upward from the ground.'],
  ['FIRESTORM_CYCLONE', 'FIRE', 'WIND', 'Firestorm Cyclone', 'TWISTER', 'DAMAGE', ['CYCLONIC', 'BURNING'], '#FF5722', '#FFD54F', 'Towering spinning tornado of flames sucking embers and timber skyward.'],
  ['MAGMA_FISSURE', 'FIRE', 'EARTH', 'Magma Fissure', 'WAVE', 'DAMAGE', ['MOLTEN', 'HEAVE'], '#E64A19', '#6D4C41', 'Cracking volcanic lava trench racing across the ground heaving molten rock.'],
  ['SOLAR_LANCE', 'FIRE', 'LIGHT', 'Solar Lance', 'BEAM', 'DAMAGE', ['PLASMA', 'PIERCING'], '#FF9100', '#FFFDE7', 'Blinding white-gold superheated plasma beam slicing straight through towers.'],
  ['HELLFIRE_RING', 'FIRE', 'DARK', 'Hellfire Ring', 'RING_AOE', 'DRAIN', ['CURSED_FLAME', 'BURN_DOT'], '#D500F9', '#FF3D00', 'Cursed black-purple flame circle burning relentlessly and sapping energy.'],
  ['EMBER_TIME_BOMB', 'FIRE', 'TIME', 'Ember Time-Bomb', 'DOME', 'DAMAGE', ['DELAYED_BLAST', 'THERMAL_COMPRESS'], '#FF6D00', '#FFCA28', 'Compressing thermal dome ticking slower as heat builds before detonating huge.'],
  ['METEOR_RIFT', 'FIRE', 'SPACE', 'Meteor Rift', 'RAIN', 'DAMAGE', ['METEOR', 'SKY_RIFT'], '#FF3D00', '#7C4DFF', 'Tears open a fiery rift in the sky above target raining burning meteors.'],

  // Row 2 — Primary WATER
  ['BOILING_SURGE', 'WATER', 'FIRE', 'Boiling Surge', 'WAVE', 'DAMAGE', ['SCALDING', 'STEAM_WAVE'], '#29B6F6', '#FF7043', 'Rolling scalding wave sweeping across the meadow knocking walls flat.'],
  ['TIDAL_DELUGE', 'WATER', 'WATER', 'Tidal Deluge', 'WAVE', 'DAMAGE', ['TIDAL', 'SWEEP'], '#0288D1', '#81D4FA', 'Towering cresting ocean wave smashing structures and washing rubble away.'],
  ['GLACIER_SPIRES', 'WATER', 'WIND', 'Glacier Spires', 'RING_AOE', 'DAMAGE', ['FROZEN', 'SHARP'], '#4FC3F7', '#E1F5FE', 'Freezing ground ring erupting jagged crystalline ice spikes upward.'],
  ['MIRE_QUICKSAND', 'WATER', 'EARTH', 'Mire Quicksand', 'RING_AOE', 'DAMAGE', ['SNARE', 'HEAVY'], '#5D4037', '#26A69A', 'Churning mud-and-water swamp ring dragging targets and debris downward.'],
  ['SPRING_OF_LIFE', 'WATER', 'LIGHT', 'Spring of Life', 'RING_AOE', 'HEAL', ['CLEANSE', 'SANCTUARY'], '#26C6DA', '#FFF59D', 'Serene luminous aqua-gold healing ring restoring health and purifying ground.'],
  ['ABYSSAL_MAELSTROM', 'WATER', 'DARK', 'Abyssal Maelstrom', 'SINGULARITY', 'DRAIN', ['WHIRLPOOL', 'PULL'], '#1A237E', '#00BCD4', 'Dark whirlpool vortex spinning across the meadow pulling everything inward.'],
  ['CRYO_STASIS_DOME', 'WATER', 'TIME', 'Cryo Stasis Dome', 'DOME', 'BUFF', ['FROZEN', 'STASIS'], '#00E5FF', '#FFF8E1', 'Flash-freezing crystalline dome locking targets and projectiles in stasis.'],
  ['TORRENTIAL_RIFT', 'WATER', 'SPACE', 'Torrential Rift', 'RAIN', 'DAMAGE', ['HAIL', 'DELUGE'], '#039BE5', '#651FFF', 'Overhead spatial cloud-rift pouring heavy pressurized rain and hail spears.'],

  // Row 3 — Primary WIND
  ['BLAZING_GALE_SLASH', 'WIND', 'FIRE', 'Blazing Gale Slash', 'SLASH', 'DAMAGE', ['CLEAVE', 'BURNING'], '#FF7043', '#B2EBF2', 'Sweeping crescent blade of roaring fire-wind cleaving cleanly through walls.'],
  ['WATERSPOUT_TEMPEST', 'WIND', 'WATER', 'Waterspout Tempest', 'TWISTER', 'DAMAGE', ['CYCLONIC', 'WET'], '#4DD0E1', '#0288D1', 'Towering mist-and-rain cyclone tossing rubble and drenching the valley.'],
  ['SKY_TWISTER', 'WIND', 'WIND', 'Sky Twister', 'TWISTER', 'DAMAGE', ['TORNADO', 'LAUNCH_UP'], '#80DEEA', '#FFFFFF', 'Colossal full-height tornado ripping roofs, beams, and trees skyward.'],
  ['SANDSTORM_WALL', 'WIND', 'EARTH', 'Sandstorm Wall', 'WALL', 'BUFF', ['ABRASIVE', 'SHIELD'], '#D7CCC8', '#80DEEA', 'Swirling abrasive dust-and-gravel curtain blocking and shredding spells.'],
  ['TEMPEST_CHAIN', 'WIND', 'LIGHT', 'Tempest Chain', 'RAIN', 'DAMAGE', ['ELECTRIC', 'CHAIN_ARC'], '#40C4FF', '#FFF59D', 'Electrified storm front calling down crackling chain-lightning bolts.'],
  ['VACUUM_CRUSH', 'WIND', 'DARK', 'Vacuum Crush', 'DOME', 'DAMAGE', ['IMPLODING', 'SILENCE'], '#4A148C', '#80DEEA', 'Airless low-pressure dome imploding inward and crushing structures inside.'],
  ['TAILWIND_RING', 'WIND', 'TIME', 'Tailwind Ring', 'RING_AOE', 'BUFF', ['HASTE', 'SWIFT'], '#64FFDA', '#FFCA28', 'Glowing emerald-cyan wind circle accelerating movement and cast speed.'],
  ['ZEPHYR_BLINK', 'WIND', 'SPACE', 'Zephyr Blink', 'BLINK', 'BUFF', ['DASH_SLASH', 'TELEPORT'], '#80DEEA', '#651FFF', 'Instant flash-dash teleport forward leaving a slicing vacuum trail.'],

  // Row 4 — Primary EARTH
  ['VOLCANIC_PILLAR', 'EARTH', 'FIRE', 'Volcanic Pillar', 'WALL', 'DAMAGE', ['MOLTEN', 'ERUPT'], '#BF360C', '#5D4037', 'Glowing cracked obsidian-and-magma spire erupting straight from the meadow.'],
  ['GEYSER_RIDGE', 'EARTH', 'WATER', 'Geyser Ridge', 'WALL', 'DAMAGE', ['STONE_JET', 'PUSH'], '#795548', '#29B6F6', 'Raised stone ridge splitting open with pressurized water jets.'],
  ['SHATTER_QUAKE', 'EARTH', 'WIND', 'Shatter Quake', 'NOVA', 'DAMAGE', ['SHRAPNEL', 'SEISMIC'], '#A1887F', '#B2EBF2', 'Seismic ground ring exploding outward into flying razor stone shards.'],
  ['BASTION_WALL', 'EARTH', 'EARTH', 'Bastion Wall', 'WALL', 'BUFF', ['FORTIFIED', 'HEAVE'], '#8D6E63', '#D7CCC8', 'Massive fortified stone rampart rising straight up out of the earth.'],
  ['OVERGROWTH_RING', 'EARTH', 'LIGHT', 'Overgrowth Ring', 'RING_AOE', 'HEAL', ['VINES', 'ORGANIC', 'SNARE'], '#43A047', '#AED581', 'Glowing emerald ring causing huge 3D twisting vines and roots to erupt upward!'],
  ['BRAMBLE_TOMB', 'EARTH', 'DARK', 'Bramble Tomb', 'RING_AOE', 'DRAIN', ['THORNS', 'SNARE'], '#4A148C', '#4E342E', 'Jagged black obsidian thorns and dead roots snapping upward like a cage.'],
  ['FOSSIL_MONOLITH', 'EARTH', 'TIME', 'Fossil Monolith', 'WALL', 'BUFF', ['PETRIFY', 'STASIS'], '#BCAAA4', '#FFCA28', 'Ancient runic stone obelisk freezing nearby flying rubble solid in mid-air.'],
  ['SKYFALL_SLAB', 'EARTH', 'SPACE', 'Skyfall Slab', 'RAIN', 'DAMAGE', ['METEOR', 'HEAVY'], '#6D4C41', '#7C4DFF', 'Drops a giant slab of meadow terrain straight through a sky-rift onto target.'],

  // Row 5 — Primary LIGHT
  ['RADIANT_SMITE', 'LIGHT', 'FIRE', 'Radiant Smite', 'RAIN', 'DAMAGE', ['SOLAR_PILLAR', 'BURNING'], '#FFD54F', '#FF6D00', 'Blinding vertical pillar of solar fire slamming down from the heavens.'],
  ['SANCTUARY_DOME', 'LIGHT', 'WATER', 'Sanctuary Dome', 'DOME', 'HEAL', ['HEALING_AURA', 'SHIELD'], '#FFF176', '#4FC3F7', 'Warm golden-aqua healing dome continuously restoring health and deflecting dark.'],
  ['ARC_LIGHTNING_LANCE', 'LIGHT', 'WIND', 'Arc Lightning Lance', 'BEAM', 'DAMAGE', ['ELECTRIC', 'CHAIN_ARC'], '#FFF59D', '#40C4FF', 'Instantaneous jagged high-voltage lightning beam arcing between targets.'],
  ['PRISM_BARRIER', 'LIGHT', 'EARTH', 'Prism Barrier', 'WALL', 'BUFF', ['REFLECT', 'CRYSTAL'], '#FFE082', '#CFD8DC', 'Refractive crystal-light shield reflecting incoming spells back at senders.'],
  ['HYPERION_BEAM', 'LIGHT', 'LIGHT', 'Hyperion Beam', 'BEAM', 'DAMAGE', ['SOLAR_CANNON', 'BLINDING'], '#FFD54F', '#FFFFFF', 'Massive continuous dazzling solar cannon scorching a glowing trail across the valley.'],
  ['ECLIPSE_RAY', 'LIGHT', 'DARK', 'Eclipse Ray', 'BEAM', 'DAMAGE', ['PIERCING', 'ECLIPSE'], '#FFAB00', '#1A0033', 'Pitch-black core beam ringed by burning gold piercing straight through walls.'],
  ['DAWN_RESTORATION', 'LIGHT', 'TIME', 'Dawn Restoration', 'RING_AOE', 'RESTORE', ['REWIND_BUILD', 'HEAL'], '#FFE082', '#26C6DA', 'Golden runic ring that heals caster and restores shattered structures inside.'],
  ['STARFALL_GRID', 'LIGHT', 'SPACE', 'Starfall Grid', 'RAIN', 'DAMAGE', ['CONSTELLATION', 'PIERCING'], '#FFF59D', '#7C4DFF', 'Draws a glowing constellation overhead raining piercing starlight beams.'],

  // Row 6 — Primary DARK
  ['CINDER_ABYSS', 'DARK', 'FIRE', 'Cinder Abyss', 'WAVE', 'DAMAGE', ['DELAYED_BLAST', 'CURSED_FLAME'], '#311B92', '#FF3D00', 'Creeping wave of black smoldering ash erupting in chained dark blasts.'],
  ['VENOM_POOL', 'DARK', 'WATER', 'Venom Pool', 'RING_AOE', 'DRAIN', ['CORROSIVE', 'MELT_WELDS'], '#6A1B9A', '#00E676', 'Bubbling dark-violet corrosive pool melting stone welds and dealing DoT.'],
  ['PHANTOM_REAP', 'DARK', 'WIND', 'Phantom Reap', 'SLASH', 'DAMAGE', ['PHASING', 'CLEAVE'], '#7B1FA2', '#B2EBF2', 'Wide ghostly violet scythe crescent passing straight through obstacles.'],
  ['OBSIDIAN_SPIKES', 'DARK', 'EARTH', 'Obsidian Spikes', 'WAVE', 'DAMAGE', ['SHARP', 'IMPALE'], '#212121', '#7B1FA2', 'Jagged line of razor-black crystal spikes erupting sequentially along ground.'],
  ['SOUL_DRAIN_RING', 'DARK', 'LIGHT', 'Soul Drain Ring', 'RING_AOE', 'DRAIN', ['LIFESTEAL', 'SIPHON'], '#AB47BC', '#FF5252', 'Pulsing crimson-violet AoE ring draining vitality from enemies back to caster!'],
  ['ABYSSAL_HOLE', 'DARK', 'DARK', 'Abyssal Hole', 'SINGULARITY', 'DRAIN', ['BLACK_HOLE', 'ORBIT_PULL'], '#4A148C', '#000000', 'Pure gravitational black hole ripping bricks, trees, and spells into violent orbit.'],
  ['WITHER_FIELD', 'DARK', 'TIME', 'Wither Field', 'DOME', 'DRAIN', ['EROSION', 'WEAKEN'], '#4A148C', '#FFCA28', 'Decaying grey-violet dome rapidly aging and crumbling stone walls to dust.'],
  ['VOID_RIFT_SLASH', 'DARK', 'SPACE', 'Void Rift Slash', 'SLASH', 'DAMAGE', ['RIFT_CLEAVE', 'ABSORB'], '#311B92', '#00E5FF', 'Tears a jagged glowing spatial rift in mid-air swallowing spells and slicing stone.'],

  // Row 7 — Primary TIME
  ['SUPERNOVA_ECHO', 'TIME', 'FIRE', 'Supernova Echo', 'DOME', 'DAMAGE', ['ECHO_3X', 'BURNING'], '#FFCA28', '#FF5722', 'Detonates a fiery shockwave that replays 3 times in rapid echo pulses.'],
  ['FROZEN_MOMENT', 'TIME', 'WATER', 'Frozen Moment', 'DOME', 'BUFF', ['TIME_FREEZE', 'STASIS'], '#26C6DA', '#FFF8E1', 'Glass-clear temporal dome halting falling rubble and projectiles mid-air.'],
  ['CHRONO_VORTEX', 'TIME', 'WIND', 'Chrono Vortex', 'TWISTER', 'DAMAGE', ['HASTE', 'CYCLONIC'], '#FFD54F', '#80DEEA', 'Shimmering golden clockwork cyclone super-accelerating everything inside.'],
  ['EROSION_RING', 'TIME', 'EARTH', 'Erosion Ring', 'RING_AOE', 'DAMAGE', ['CRUMBLE', 'AGING'], '#FFB300', '#8D6E63', 'Golden sand-clock ring crumbling intact stone towers straight into rubble.'],
  ['CHRONO_MEND', 'TIME', 'LIGHT', 'Chrono Mend', 'RING_AOE', 'RESTORE', ['HEAL', 'REWIND_BUILD'], '#FFF176', '#26C6DA', 'Luminous clockwork ring restoring health and snapping shattered rubble back.'],
  ['ENTROPY_RAY', 'TIME', 'DARK', 'Entropy Ray', 'BEAM', 'DRAIN', ['SLOW_FIELD', 'WITHER'], '#FFCA28', '#7B1FA2', 'Violet-gold distortion ray slowing targets to a crawl while sapping vitality.'],
  ['TIME_STOP', 'TIME', 'TIME', 'Time Stop', 'DOME', 'BUFF', ['WORLD_STOP', 'STASIS'], '#FFD54F', '#00E5FF', 'Massive runic Time-Stop Dome freezing physics and releasing momentum all at once!'],
  ['REWIND_ANCHOR', 'TIME', 'SPACE', 'Rewind Anchor', 'BLINK', 'RESTORE', ['TELEPORT', 'ANCHOR'], '#FFCA28', '#651FFF', 'Drops a glowing hourglass anchor; recasting snaps position and health back.'],

  // Row 8 — Primary SPACE
  ['PLASMA_PORTAL', 'SPACE', 'FIRE', 'Plasma Portal', 'BEAM', 'DAMAGE', ['PORTAL_JET', 'BURNING'], '#651FFF', '#FF5722', 'Opens a glowing spatial gate firing concentrated plasma jets from another realm.'],
  ['ZERO_G_TIDE', 'SPACE', 'WATER', 'Zero-G Tide', 'DOME', 'BUFF', ['LEVITATE', 'ZERO_G'], '#00E5FF', '#29B6F6', 'Anti-gravity bubble lifting water, rocks, and enemies weightlessly into the air.'],
  ['VACUUM_CRUNCH', 'SPACE', 'WIND', 'Vacuum Crunch', 'NOVA', 'DAMAGE', ['SONIC_IMPLODE', 'FOLD_SPACE'], '#7C4DFF', '#B2EBF2', 'Folds air space at target point triggering a violent implosive sonic crunch.'],
  ['TECTONIC_LIFT', 'SPACE', 'EARTH', 'Tectonic Lift', 'RING_AOE', 'DAMAGE', ['LEVITATE', 'HEAVE'], '#651FFF', '#8D6E63', 'Rips a massive chunk of terrain and bricks upward into floating levitation.'],
  ['PRISM_BLINK', 'SPACE', 'LIGHT', 'Prism Blink', 'BLINK', 'BUFF', ['TELEPORT', 'FLASH_NOVA'], '#00E5FF', '#FFF59D', 'Flashes into pure light and teleports to aimed spot with a blinding nova.'],
  ['EVENT_HORIZON', 'SPACE', 'DARK', 'Event Horizon', 'SINGULARITY', 'DAMAGE', ['BLACK_HOLE', 'WARP'], '#311B92', '#00E5FF', 'Space-warping black hole distorting the air and violently flinging debris.'],
  ['DIMENSION_CAGE', 'SPACE', 'TIME', 'Dimension Cage', 'DOME', 'BUFF', ['RICOCHET_BOX', 'LOCK'], '#651FFF', '#FFCA28', 'Folded-space prism cage bouncing all spells trapped inside back and forth.'],
  ['DIMENSION_CLEAVE', 'SPACE', 'SPACE', 'Dimension Cleave', 'SLASH', 'DAMAGE', ['REALITY_CUT', 'CLEAVE'], '#00E5FF', '#651FFF', 'Colossal glowing Reality Slash literally cutting buildings cleanly in half!'],
];

export const CORE_SPELL_MATRIX: readonly OrderedSpellEntry[] = RAW_64_MATRIX.map(
  ([
    id,
    primary,
    secondary,
    displayName,
    archetype,
    vitalityMode,
    bonusTags,
    primaryColor,
    secondaryColor,
    description,
  ]) => ({
    id,
    primary,
    secondary,
    displayName,
    archetype,
    vitalityMode,
    bonusTags,
    vfxOverride: { primaryColor, secondaryColor },
    description,
  })
);
