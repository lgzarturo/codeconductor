import { lstat, readFile, readdir, unlink } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { getManagedFileStatus, readInstallationState } from '../install/installation-state';
import { resolveWithinRoot } from '../filesystem/path-containment';
import type { FileCopyResult } from './file-copier';

async function legacyFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) files.push(...await legacyFiles(path));
    else files.push(path);
  }
  return files.sort();
}

/** Legacy skill discovery must end only after ownership and bytes are verified. */
export async function inspectLegacyCodexSkills(baseDir: string): Promise<{
  readonly retired: string[];
  readonly conflicts: FileCopyResult[];
}> {
  const legacyDir = resolve(baseDir, '.codex/skills');
  let files: string[];
  try { files = await legacyFiles(legacyDir); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { retired: [], conflicts: [] };
    throw error;
  }
  const state = await readInstallationState(baseDir);
  const retired: string[] = [];
  const conflicts: FileCopyResult[] = [];
  for (const file of files) {
    const dest = file;
    const contained = await resolveWithinRoot(baseDir, relative(baseDir, dest));
    const unchanged = state?.targets.codex && contained === dest
      && !(await lstat(dest)).isSymbolicLink()
      && await getManagedFileStatus(baseDir, dest, state) === 'unchanged';
    if (unchanged) retired.push(dest);
    else conflicts.push({ src: dest, dest, action: 'error', error: 'Codex legacy migration conflict: ownership or installed hash could not be verified; preserve and reconcile this file before retrying.' });
  }
  return { retired, conflicts };
}

export async function retireLegacyCodexSkills(baseDir: string, paths: readonly string[]): Promise<void> {
  // Recheck immediately before removing each file, including containment.
  const current = await inspectLegacyCodexSkills(baseDir);
  for (const path of paths) {
    if (!current.retired.includes(path)) throw new Error(`Codex legacy file changed during migration: ${path}`);
    await unlink(path);
  }
}

/** Preserve customized Codex native roles, runner instructions and shared entrypoints. */
export async function codexDestinationConflict(baseDir: string, dest: string): Promise<string | undefined> {
  const rel = relative(baseDir, dest).replace(/\\/g, '/');
  if (!(rel.startsWith('.codex/agents/') || rel === '.codex/AGENTS.md'
    || rel.startsWith('.codex/workflows/') || /^\.agents\/skills\/cc-[^/]+\/SKILL\.md$/.test(rel))) return;
  try { await readFile(dest); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const state = await readInstallationState(baseDir);
  if (state && await getManagedFileStatus(baseDir, dest, state) === 'unchanged') return;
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
