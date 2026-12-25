// Player settings. Whatever is in storage is treated as untrusted: only the
// known keys are read, and only when they are real booleans.
export interface Settings {
  music: boolean;
  sfx: boolean;
  voice: boolean;
}

export const SETTING_KEYS = ['music', 'sfx', 'voice'] as const satisfies readonly (keyof Settings)[];

export function parseSettings(raw: string | null): Settings {
  const out: Settings = { music: true, sfx: true, voice: true };
  if (!raw) return out;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return out;
    for (const key of SETTING_KEYS) {
      const value: unknown = Object.prototype.hasOwnProperty.call(v, key) ? (v as Record<string, unknown>)[key] : undefined;
      if (typeof value === 'boolean') out[key] = value;
    }
  } catch {
    // Not JSON: defaults.
  }
  return out;
}
