import { lstat, readFile, readdir, unlink } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import type { InstallStrategy } from '../../validation/schemas';
import { MANAGED_BEGIN_MARKER, MANAGED_END_MARKER } from '../filesystem/safe-merger';
import { getManagedFileStatus, readInstallationState } from '../install/installation-state';
import { resolveWithinRoot } from '../filesystem/path-containment';
import type { FileCopyResult } from './file-copier';
import { ROOT_PRESETS_DIR } from './package-paths';

async function legacyFiles(dir: string, skipSystem = false): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (skipSystem && entry.isDirectory() && entry.name === '.system') continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) files.push(...await legacyFiles(path));
    else files.push(path);
  }
  return files.sort();
}

async function loadBundledCodexSkillNames(presetsDir: string): Promise<Set<string>> {
  const names = new Set<string>();
  try {
    for (const entry of await readdir(resolve(presetsDir, 'codex', 'skills'), { withFileTypes: true })) {
      if (entry.isDirectory()) names.add(entry.name);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return names;
}

function hasValidManagedMarkers(content: string): boolean {
  const beginCount = content.split(MANAGED_BEGIN_MARKER).length - 1;
  const endCount = content.split(MANAGED_END_MARKER).length - 1;
  return beginCount === 1
    && endCount === 1
    && content.indexOf(MANAGED_BEGIN_MARKER) < content.indexOf(MANAGED_END_MARKER);
}

/** Legacy skill discovery must end only after ownership and bytes are verified. */
export async function inspectLegacyCodexSkills(
  baseDir: string,
  options?: { readonly force?: boolean; readonly presetsDir?: string },
): Promise<{
  readonly retired: string[];
  readonly conflicts: FileCopyResult[];
  readonly warnings: string[];
}> {
  const legacyDir = resolve(baseDir, '.codex/skills');
  let files: string[];
  try { files = await legacyFiles(legacyDir, true); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { retired: [], conflicts: [], warnings: [] };
    throw error;
  }
  const force = options?.force === true;
  const bundledSkills = await loadBundledCodexSkillNames(options?.presetsDir ?? ROOT_PRESETS_DIR);
  const state = await readInstallationState(baseDir);
  const retired: string[] = [];
  const conflicts: FileCopyResult[] = [];
  const warnings: string[] = [];
  for (const file of files) {
    const dest = file;
    const status = state ? await getManagedFileStatus(baseDir, dest, state) : 'unknown';
    let contained: string | undefined;
    try {
      contained = await resolveWithinRoot(baseDir, relative(baseDir, dest));
    } catch {
      contained = undefined;
    }
    const isSymlink = (await lstat(dest)).isSymbolicLink();
    if (state?.targets.codex && contained !== undefined && !isSymlink && status === 'unchanged') {
      retired.push(dest);
      continue;
    }
    if (status === 'modified' || status === 'unchanged') {
      const message = `Codex legacy migration conflict (${dest}): ownership or installed hash could not be verified; preserve and reconcile this file before retrying.`;
      if (force) warnings.push(`Preserved customized legacy Codex skill: ${dest}`);
      else conflicts.push({ src: dest, dest, action: 'error', error: message });
      continue;
    }
    const relFromLegacy = relative(legacyDir, dest).replace(/\\/g, '/');
    const topLevelSkill = relFromLegacy.split('/')[0];
    if (!bundledSkills.has(topLevelSkill)) {
      // Ignore third-party and user-owned skills outside CodeConductor's preset catalog.
      continue;
    }
    const message = `Codex legacy migration conflict (${dest}): ownership or installed hash could not be verified; preserve and reconcile this file before retrying.`;
    if (force) warnings.push(`Preserved unowned legacy Codex skill: ${dest}`);
    else conflicts.push({ src: dest, dest, action: 'error', error: message });
  }
  return { retired, conflicts, warnings };
}

export async function retireLegacyCodexSkills(baseDir: string, paths: readonly string[]): Promise<void> {
  // Recheck immediately before removing each file, including containment.
  const current = await inspectLegacyCodexSkills(baseDir);
  for (const path of paths) {
    if (!current.retired.includes(path)) throw new Error(`Codex legacy file changed during migration: ${path}`);
    await unlink(path);
  }
}

export function isSharedCodexSkill(relativePath: string): boolean {
  return /^\.agents\/skills\/cc-[^/]+\/SKILL\.md$/.test(relativePath.replace(/\\/g, '/'));
}

/** Preserve customized Codex native roles, runner instructions and shared entrypoints. */
export async function codexDestinationConflict(
  baseDir: string,
  dest: string,
  options?: { readonly strategy?: InstallStrategy; readonly force?: boolean },
): Promise<string | undefined> {
  const rel = relative(baseDir, dest).replace(/\\/g, '/');
  if (!(rel.startsWith('.codex/agents/') || rel === '.codex/AGENTS.md'
    || rel.startsWith('.codex/workflows/') || isSharedCodexSkill(rel))) return;
  let existing: string;
  try { existing = await readFile(dest, 'utf8'); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  if (options?.strategy === 'merge-managed' && hasValidManagedMarkers(existing)) return;
  const state = await readInstallationState(baseDir);
  const status = state ? await getManagedFileStatus(baseDir, dest, state) : 'unknown';
  if (status === 'unchanged') return;
  if (status === 'unknown' && options?.force === true) return;
  return 'Codex migration conflict: existing file is customized or has no verified ownership; preserved even under --force.';
}

/** The old Pi/Muse root blocks must not be replaced without a baseline. */
export async function legacyRootConflict(baseDir: string): Promise<FileCopyResult | undefined> {
  const dest = resolve(baseDir, 'AGENTS.md');
  let content: string;
  try { content = await readFile(dest, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const legacy = content.match(/# CodeConductor — (Pi|Muse|Codex) Preset/);
  if (!legacy) return;
  const state = await readInstallationState(baseDir);
  if (state?.targets[legacy[1].toLowerCase()] && await getManagedFileStatus(baseDir, dest, state) === 'unchanged') return;
  return { src: dest, dest, action: 'error', error: 'Root legacy migration conflict: runner ownership and installed hash must match before replacing this managed block.' };
}
