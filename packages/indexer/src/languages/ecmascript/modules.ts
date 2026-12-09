import type { EdgeConfidence } from '@flowcode/types';

import type { ResolvedModule } from '../../resolve/rules';
import { ProjectScopes } from '../../resolve/scopes';

import { normalize } from './config';
import type { EcmaProjectConfig, PackageManifest, TsConfigPaths } from './config';

/** Extensions tried for a specifier with none, in the order TypeScript tries them. */
const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'] as const;

/** `import './x.js'` in TypeScript names `x.ts`: the output extension stands for these. */
const SOURCE_OF_OUTPUT: Record<string, readonly string[]> = {
  '.js': ['.ts', '.tsx', '.js', '.jsx'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.mjs'],
  '.cjs': ['.cts', '.cjs'],
};

/** Folders a package builds into, mapped back to where its source lives. */
const BUILD_FOLDERS = ['dist', 'lib', 'build', 'out'] as const;
const SOURCE_FOLDER = 'src';

/**
 * Resolves JavaScript and TypeScript import specifiers to project files, from the file
 * layout, the workspace `package.json` files and `tsconfig` path aliases.
 *
 * - `./x`, `../x`: relative to the importing file, with the extension and `index` rules.
 * - an alias from the nearest `tsconfig.json` with `paths` (or a path under its `baseUrl`).
 * - the name of a package of the same repository, to that package's entry. A package's
 *   `main` usually points into a build folder that is not indexed; the entry is then
 *   looked for in `src` under the same name.
 *
 * Everything else (`react`, `node:fs`) leaves the project.
 *
 * When several packages of the project have the same name (copies of one repository side
 * by side), the name means the copy nearest to the importing file; when two are equally
 * near, the import is left unresolved.
 */
export class EcmaModuleIndex {
  private readonly files: ReadonlySet<string>;
  private readonly packages: ReadonlyMap<string, PackageManifest[]>;
  /** Deepest folder first, so the nearest config wins. */
  private readonly tsconfigs: readonly TsConfigPaths[];

  /**
   * @param paths - POSIX paths of every JavaScript and TypeScript file, relative to the project root.
   * @param config - Manifests and path aliases of the project.
   * @param scopes - The sub-projects of the project.
   */
  constructor(
    paths: readonly string[],
    config: EcmaProjectConfig,
    private readonly scopes: ProjectScopes = new ProjectScopes(),
  ) {
    this.files = new Set(paths);
    const packages = new Map<string, PackageManifest[]>();
    for (const manifest of config.packages) {
      const sameName = packages.get(manifest.name);
      if (sameName) sameName.push(manifest);
      else packages.set(manifest.name, [manifest]);
    }
    this.packages = packages;
    this.tsconfigs = [...config.tsconfigs].sort((a, b) => b.dir.length - a.dir.length);
  }

  /**
   * Resolves an import as written in a file.
   * @param fromPath - Path of the importing file.
   * @param specifier - The module specifier, e.g. `./cart`, `@scope/pkg/sub`.
   * @returns The file, or null when the specifier leaves the project.
   */
  resolve(fromPath: string, specifier: string): ResolvedModule | null {
    if (specifier === '') return null;
    if (specifier.startsWith('.')) {
      const base = normalize(`${dirname(fromPath)}/${specifier}`);
      return base === null ? null : this.found(this.locate(base), 'exact');
    }
    if (specifier.startsWith('/')) return null;
    return (
      this.found(this.resolveAlias(fromPath, specifier), 'exact') ??
      this.found(this.resolvePackage(fromPath, specifier), 'exact')
    );
  }

  private found(file: string | null, confidence: EdgeConfidence): ResolvedModule | null {
    return file === null ? null : { file, packageDir: null, confidence };
  }

  /** `paths` and `baseUrl` of the nearest tsconfig above the importing file. */
  private resolveAlias(fromPath: string, specifier: string): string | null {
    const config = this.tsconfigs.find(
      (candidate) => candidate.dir === '' || fromPath.startsWith(`${candidate.dir}/`),
    );
    if (!config || config.baseUrl === null) return null;

    for (const [pattern, targets] of Object.entries(config.paths)) {
      const star = pattern.indexOf('*');
      let captured: string | null = null;
      if (star === -1) {
        if (pattern === specifier) captured = '';
      } else {
        const prefix = pattern.slice(0, star);
        const suffix = pattern.slice(star + 1);
        if (
          specifier.length >= prefix.length + suffix.length &&
          specifier.startsWith(prefix) &&
          specifier.endsWith(suffix)
        ) {
          captured = specifier.slice(prefix.length, specifier.length - suffix.length);
        }
      }
      if (captured === null) continue;
      for (const target of targets) {
        const base = normalize(join(config.baseUrl, target.replace('*', captured)));
        const file = base === null ? null : this.locate(base);
        if (file !== null) return file;
      }
    }
    // A bare specifier can also be a path under `baseUrl`.
    const base = normalize(join(config.baseUrl, specifier));
    return base === null ? null : this.locate(base);
  }

  /** `@scope/pkg` or `@scope/pkg/sub`, for a package of this repository. */
  private resolvePackage(fromPath: string, specifier: string): string | null {
    const parts = specifier.split('/');
    const nameLength = specifier.startsWith('@') ? 2 : 1;
    const named = this.packages.get(parts.slice(0, nameLength).join('/')) ?? [];
    const nearest = this.scopes.nearest(fromPath, named, (candidate) => `${candidate.dir}/`);
    const [manifest] = nearest;
    // Two copies of the package equally near: nothing says which one is meant.
    if (!manifest || nearest.length > 1) return null;

    const subpath = parts.slice(nameLength).join('/');
    if (subpath === '') {
      for (const entry of manifest.entries) {
        const file = this.locateBuilt(manifest.dir, entry);
        if (file !== null) return file;
      }
      return this.locate(join(manifest.dir, SOURCE_FOLDER)) ?? this.locate(manifest.dir);
    }
    const exported = manifest.subpaths[`./${subpath}`];
    if (exported !== undefined) {
      const file = this.locateBuilt(manifest.dir, exported);
      if (file !== null) return file;
    }
    return (
      this.locateBuilt(manifest.dir, subpath) ??
      this.locate(join(manifest.dir, SOURCE_FOLDER, subpath))
    );
  }

  /**
   * Finds the source file behind a path written in a manifest. `./dist/index.js` is not
   * indexed (build output is ignored), so it is also looked for as `src/index`.
   */
  private locateBuilt(packageDir: string, target: string): string | null {
    const relative = normalize(target);
    if (relative === null) return null;
    const direct = this.locate(join(packageDir, relative));
    if (direct !== null) return direct;

    const [first, ...rest] = relative.split('/');
    if (first === undefined || !BUILD_FOLDERS.includes(first as (typeof BUILD_FOLDERS)[number])) {
      return null;
    }
    const inSource = join(packageDir, SOURCE_FOLDER, rest.join('/'));
    return this.locate(inSource.replace(/\.d\.(ts|mts|cts)$/, '.$1'));
  }

  /** Applies the extension and `index` rules to a path with no project-relative dots. */
  private locate(base: string): string | null {
    if (this.files.has(base)) return base;

    const dot = base.lastIndexOf('.');
    const extension = dot > base.lastIndexOf('/') ? base.slice(dot) : '';
    const sources = SOURCE_OF_OUTPUT[extension];
    if (sources) {
      const stem = base.slice(0, dot);
      for (const source of sources) {
        if (this.files.has(stem + source)) return stem + source;
      }
    }
    for (const candidate of EXTENSIONS) {
      if (this.files.has(base + candidate)) return base + candidate;
    }
    for (const candidate of EXTENSIONS) {
      const index = join(base, `index${candidate}`);
      if (this.files.has(index)) return index;
    }
    return null;
  }
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

function join(...parts: string[]): string {
  return parts.filter((part) => part !== '').join('/');
}
