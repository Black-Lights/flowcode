import { z } from 'zod';

import type { NodeCategory, Parameter, Port } from './graph';
import { ParameterSchema, PortSchema } from './graph';

// ============================================================
//  Module Definition
// ============================================================

/**
 * Metadata for a Python module/function that can be placed on the canvas.
 * Phase 0 ships hardcoded definitions for the top 50 data-science modules.
 * Phase 1B's AI will dynamically generate these from documentation.
 */
export interface ModuleDefinition {
  /** Stable identifier (kebab-case slug). */
  id: string;
  /** Fully-qualified Python name, e.g. `'pandas.read_csv'`. */
  name: string;
  /** Human-friendly label shown on the canvas, e.g. `'Read CSV'`. */
  displayName: string;
  /** pip package name, e.g. `'pandas'`. */
  packageName: string;
  /** Which sidebar category this module belongs to. */
  category: NodeCategory;
  /** One-sentence purpose description. */
  description: string;
  /** Hardcoded default ports matching the real Python signature. */
  defaultPorts: Port[];
  /** Default parameters for configuration (optional — many modules have none). */
  defaultParameters?: Parameter[];
  /** Free-form search tags. */
  tags: string[];
  /** Popularity ranking 1 (most popular) – 100. */
  popularity: number;
}

// ============================================================
//  Zod Schema
// ============================================================

export const ModuleDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.string(),
  packageName: z.string(),
  category: z.enum([
    'data-io',
    'data-transform',
    'data-clean',
    'ml-model',
    'ml-evaluate',
    'visualization',
    'utility',
    'custom',
  ]),
  description: z.string(),
  defaultPorts: z.array(PortSchema),
  defaultParameters: z.array(ParameterSchema).optional(),
  tags: z.array(z.string()),
  popularity: z.number().int().min(1).max(100),
});
