#!/usr/bin/env bun
/**
 * Copy each canonical shared skill out to every target listed for it.
 * Source of truth: skills/<name>/ (body and auxiliary resources)
 * Manifest: src/presets/shared-skills.yml
 *
 * These are skills whose SKILL.md was verified byte-identical across every
 * target it appears in (see docs/harness-spec.md and CHANGELOG.md
 * [Unreleased]) — hand-editing a presets/<target>/skills/<name>/SKILL.md
 * copy directly would silently drift from the other targets again. Edit the
 * canonical file under skills/ and re-run this script instead.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';

const ROOT = join(import.meta.dir, '..');

interface SharedSkillEntry {
  readonly name: string;
  readonly targets: readonly string[];
}

export function loadSharedSkills(root = ROOT): readonly SharedSkillEntry[] {
  const raw = readFileSync(join(root, 'src/presets/shared-skills.yml'), 'utf-8');
  const data = parse(raw) as { skills: SharedSkillEntry[] };
  return data.skills;
}

/** Only canonical files are owned: never enumerate or remove custom target files. */
export function sharedSkillFiles(name: string, root = ROOT): readonly string[] {
  const directory = join(root, 'skills', name);
  if (!existsSync(join(directory, 'SKILL.md'))) return [];
  function walk(relative: string): string[] {
    return readdirSync(join(directory, relative), { withFileTypes: true }).flatMap((entry) => {
      const path = join(relative, entry.name);
      if (entry.isDirectory()) return walk(path);
      return entry.isFile() ? [path] : [];
    });
  }
  return walk('').sort();
}

export function sharedSkillPaths(root = ROOT): readonly string[] {
  return loadSharedSkills(root).flatMap((entry) =>
    entry.targets.flatMap((target) =>
      sharedSkillFiles(entry.name, root).map((file) => join('presets', target, 'skills', entry.name, file))
    )
  );
}

export function syncAll(root = ROOT): number {
  let written = 0;
  for (const entry of loadSharedSkills(root)) {
    const canonicalPath = join(root, 'skills', entry.name, 'SKILL.md');
    if (!existsSync(canonicalPath)) {
      console.warn('skip missing canonical skill', canonicalPath);
      continue;
    }
    for (const target of entry.targets) {
      for (const file of sharedSkillFiles(entry.name, root)) {
        const dest = join(root, 'presets', target, 'skills', entry.name, file);
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(join(root, 'skills', entry.name, file), dest);
        written++;
      }
    }
  }
  return written;
}

if (import.meta.main) {
  const written = syncAll();
  console.log(`Synced ${written} preset files from ${loadSharedSkills().length} canonical shared skill(s)`);
}
