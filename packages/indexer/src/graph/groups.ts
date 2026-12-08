import {
  GROUPING_METHOD,
  LARGE_LEVEL_BLOCKS,
  REST_GROUP_KEY,
  createGroupId,
} from '@flowcode/types';
import type { GroupingMethod, LevelView } from '@flowcode/types';

import { splitName } from './query';

// ============================================================
//  Types
// ============================================================

/** One virtual group of a level: some of the container's direct children. */
export interface VirtualGroup {
  /** The container's ID, `#`, and `key`. */
  id: string;
  /** `prefix:<words>`, `calls:<block the group gathers round>` or `rest`. */
  key: string;
  label: string;
  /** IDs of the blocks in the group, in the order of the level. */
  memberIds: string[];
}

/** How evenly one method divides a level. */
export interface GroupingMeasure {
  /** Number of groups, the rest group included. */
  groups: number;
  /** Size of the largest group. */
  largest: number;
}

/** The virtual groups of one level and why this division was chosen. */
export interface VirtualGrouping {
  method: GroupingMethod;
  /** By the position of their first block; the rest group is last. */
  groups: VirtualGroup[];
  /** What each method gave, or null when it could not divide the level. */
  considered: Record<GroupingMethod, GroupingMeasure | null>;
}

export interface GroupingOptions {
  /** A level with this many blocks or fewer is not grouped. Defaults to `LARGE_LEVEL_BLOCKS`. */
  minBlocks?: number;
}

/** What grouping reads of a level. */
export type GroupableLevel = Pick<LevelView, 'container' | 'blocks' | 'edges'>;

interface Member {
  id: string;
  label: string;
  /** Lowercase words of the label. */
  words: string[];
}

/** Groups before they have IDs: a key, a label and the members' positions in the level. */
interface Draft {
  key: string;
  label: string;
  members: number[];
}

// ============================================================
//  Constants
// ============================================================

/** A group smaller than this says nothing: its blocks go to the rest group. */
const MIN_GROUP_SIZE = 3;

/** More groups than this are a wall of groups: the smallest ones go to the rest group. */
const MAX_GROUPS = 40;

/** A group larger than this is split further when its blocks allow it. */
const maxGroupSize = (blocks: number): number => Math.max(40, Math.ceil(blocks / 12));

/**
 * How much an edge matched by name only counts against an exact one when blocks are
 * clustered by calls. A guess may be wrong, so it pulls two blocks together only weakly.
 */
const GUESS_WEIGHT = 0.25;

const LOUVAIN_MAX_PASSES = 20;

// ============================================================
//  Grouping
// ============================================================

/**
 * Divides the blocks of a large level into virtual groups, so that a class with hundreds
 * of methods or a folder with hundreds of files can be read a part at a time.
 *
 * Two divisions are tried: by the first words of the blocks' names, and by which blocks
 * call each other. The one whose largest group is smaller is used, because the point is
 * that no group is itself a wall of blocks; when they tie, the one with more groups, then
 * the division by name.
 *
 * A group's ID is made of the container's ID and a key taken from the code (the shared
 * words, or the name of the block a call cluster gathers round), so it stays the same
 * while that part of the code does. Nothing here touches the graph or a node ID.
 *
 * @param level - The level: its container, blocks and lifted edges.
 * @param options - When a level counts as large.
 * @returns The groups, or null when the level is small or neither method divides it.
 */
export function groupLevel(
  level: GroupableLevel,
  options: GroupingOptions = {},
): VirtualGrouping | null {
  const minBlocks = options.minBlocks ?? LARGE_LEVEL_BLOCKS;
  if (level.blocks.length <= minBlocks) return null;

  const members: Member[] = level.blocks.map((block) => ({
    id: block.node.id,
    label: block.node.label,
    words: splitName(block.node.label),
  }));

  const candidates: Record<GroupingMethod, Draft[] | null> = {
    [GROUPING_METHOD.PREFIX]: finish(groupByPrefix(members), members.length),
    [GROUPING_METHOD.CALLS]: finish(groupByCalls(members, level.edges), members.length),
  };
  const considered: Record<GroupingMethod, GroupingMeasure | null> = {
    [GROUPING_METHOD.PREFIX]: measure(candidates.prefix),
    [GROUPING_METHOD.CALLS]: measure(candidates.calls),
  };

  const method = chooseMethod(considered);
  const drafts = method === null ? null : candidates[method];
  if (method === null || !drafts) return null;

  return {
    method,
    considered,
    groups: drafts.map((draft) => ({
      id: createGroupId(level.container.id, draft.key),
      key: draft.key,
      label: draft.label,
      memberIds: draft.members.map((position) => members[position]?.id ?? ''),
    })),
  };
}

/** The method whose largest group is smaller; a tie goes to more groups, then to the names. */
function chooseMethod(
  considered: Record<GroupingMethod, GroupingMeasure | null>,
): GroupingMethod | null {
  const { prefix, calls } = considered;
  if (!prefix) return calls ? GROUPING_METHOD.CALLS : null;
  if (!calls) return GROUPING_METHOD.PREFIX;
  if (calls.largest !== prefix.largest) {
    return calls.largest < prefix.largest ? GROUPING_METHOD.CALLS : GROUPING_METHOD.PREFIX;
  }
  return calls.groups > prefix.groups ? GROUPING_METHOD.CALLS : GROUPING_METHOD.PREFIX;
}

function measure(drafts: Draft[] | null): GroupingMeasure | null {
  if (!drafts) return null;
  return {
    groups: drafts.length,
    largest: Math.max(...drafts.map((draft) => draft.members.length)),
  };
}

/**
 * Turns the groups a method found into the final list: groups that are too small, and the
 * smallest ones beyond the most a level should show, are gathered in a rest group; the
 * groups are ordered by their first block.
 * @returns The groups, or null when fewer than two remain.
 */
function finish(found: Draft[], total: number): Draft[] | null {
  const bySize = [...found].sort(
    (a, b) => b.members.length - a.members.length || (a.members[0] ?? 0) - (b.members[0] ?? 0),
  );
  const kept: Draft[] = [];
  const taken = new Set<number>();
  for (const draft of bySize) {
    if (draft.members.length < MIN_GROUP_SIZE || kept.length >= MAX_GROUPS - 1) continue;
    kept.push(draft);
    for (const position of draft.members) taken.add(position);
  }
  kept.sort((a, b) => (a.members[0] ?? 0) - (b.members[0] ?? 0));

  const rest: number[] = [];
  for (let position = 0; position < total; position++) {
    if (!taken.has(position)) rest.push(position);
  }
  if (rest.length > 0) kept.push({ key: REST_GROUP_KEY, label: 'others', members: rest });
  return kept.length >= 2 ? kept : null;
}

// ============================================================
//  By the first words of the names
// ============================================================

/**
 * Groups blocks by the first word of their name, and splits a group that is still large
 * by the next word, and so on: `on_key_down` and `on_key_up` end up under `on_key_*`
 * when `on_*` alone would be too many. Blocks whose next word is shared with too few
 * others stay in the group of the shorter prefix.
 */
function groupByPrefix(members: readonly Member[]): Draft[] {
  const limit = maxGroupSize(members.length);

  const split = (positions: number[], depth: number): Draft[] => {
    const buckets = new Map<string, number[]>();
    for (const position of positions) {
      const word = members[position]?.words[depth] ?? '';
      const bucket = buckets.get(word);
      if (bucket) bucket.push(position);
      else buckets.set(word, [position]);
    }

    const drafts: Draft[] = [];
    for (const [word, bucket] of buckets) {
      // A name that ends here has no further word to share.
      if (word === '') continue;
      const draft = (): Draft => prefixDraft(members, bucket, depth + 1);
      if (bucket.length <= limit) {
        drafts.push(draft());
        continue;
      }
      const deeper = split(bucket, depth + 1).filter(
        (inner) => inner.members.length >= MIN_GROUP_SIZE,
      );
      if (deeper.length === 0) {
        drafts.push(draft());
        continue;
      }
      const inDeeper = new Set(deeper.flatMap((inner) => inner.members));
      const left = bucket.filter((position) => !inDeeper.has(position));
      drafts.push(...deeper);
      if (left.length > 0) {
        const remainder = prefixDraft(members, left, depth + 1);
        drafts.push({ ...remainder, label: `${remainder.label} (others)` });
      }
    }
    return drafts;
  };

  return split(
    members.map((_, position) => position),
    0,
  );
}

/** A group of blocks whose names share their first `wordCount` words. */
function prefixDraft(members: readonly Member[], positions: number[], wordCount: number): Draft {
  const first = members[positions[0] ?? 0];
  const words = first?.words.slice(0, wordCount) ?? [];

  // The label shows the prefix as the code writes it. Members may write it differently
  // (`_on_key`, `on_key`): the most common spelling is used, the first one on a tie.
  const spellings = new Map<string, number>();
  for (const position of positions) {
    const text = leadingText(members[position]?.label ?? '', wordCount);
    spellings.set(text, (spellings.get(text) ?? 0) + 1);
  }
  let spelling = '';
  let most = 0;
  for (const [text, count] of spellings) {
    if (count > most) {
      spelling = text;
      most = count;
    }
  }
  return { key: `prefix:${words.join('_')}`, label: `${spelling}*`, members: positions };
}

/**
 * The start of a name up to the end of its first `wordCount` words, with the separator
 * that follows them: `_on_key_` for (`_on_key_down`, 2), `handleKey` for (`handleKeyDown`, 2).
 */
export function leadingText(name: string, wordCount: number): string {
  let words = 0;
  let inWord = false;
  for (let i = 0; i < name.length; i++) {
    const char = name[i] ?? '';
    const alnum = /[A-Za-z0-9]/.test(char);
    const previous = name[i - 1] ?? '';
    const next = name[i + 1] ?? '';
    const startsWord =
      alnum &&
      (!inWord ||
        (/[A-Z]/.test(char) && /[a-z0-9]/.test(previous)) ||
        (/[A-Z]/.test(char) && /[A-Z]/.test(previous) && /[a-z]/.test(next)));
    if (startsWord) {
      if (words === wordCount) return name.slice(0, i);
      words += 1;
    }
    inWord = alnum;
  }
  return name;
}

// ============================================================
//  By which blocks call each other
// ============================================================

/**
 * Groups blocks that are tied together by the level's edges, by maximising modularity
 * (the Louvain method, visiting blocks in the order of the level so the same level always
 * gives the same groups). A group that is still large is divided once more on its own.
 * Each group is named after its best connected block: `around run_agent`.
 */
function groupByCalls(members: readonly Member[], edges: LevelView['edges']): Draft[] {
  const position = new Map(members.map((member, at) => [member.id, at]));
  const links: Link[] = [];
  for (const edge of edges) {
    const a = position.get(edge.source);
    const b = position.get(edge.target);
    const weight = edge.exact + edge.heuristic * GUESS_WEIGHT;
    if (a !== undefined && b !== undefined && a !== b && weight > 0) links.push({ a, b, weight });
  }

  const limit = maxGroupSize(members.length);
  const all = members.map((_, at) => at);
  const drafts: Draft[] = [];
  for (const community of louvain(all, links)) {
    const parts = community.length > limit ? louvain(community, links) : [community];
    for (const part of parts.length > 1 ? parts : [community]) {
      if (part.length < 2) continue;
      const anchor = bestConnected(part, links);
      const member = members[anchor];
      if (!member) continue;
      drafts.push({
        key: `calls:${idTail(member.id)}`,
        label: `around ${member.label}`,
        members: [...part].sort((x, y) => x - y),
      });
    }
  }
  return drafts;
}

interface Link {
  a: number;
  b: number;
  weight: number;
}

/**
 * Divides a set of blocks into communities by the Louvain method: every block starts
 * alone and moves to the neighbouring community that raises modularity most, until
 * nothing moves; then each community is treated as one block and the same is done again.
 * @param nodes - The blocks to divide, as positions in the level.
 * @param links - Weighted links; those with an end outside `nodes` are ignored.
 * @returns The communities, each a list of positions.
 */
export function louvain(nodes: readonly number[], links: readonly Link[]): number[][] {
  const local = new Map(nodes.map((node, at) => [node, at]));
  // Each entry of `groups` is one node of the current pass: the blocks merged into it.
  let groups: number[][] = nodes.map((node) => [node]);
  let adjacency: Map<number, number>[] = nodes.map(() => new Map<number, number>());
  let total = 0;
  for (const link of links) {
    const a = local.get(link.a);
    const b = local.get(link.b);
    if (a === undefined || b === undefined || a === b) continue;
    adjacency[a]?.set(b, (adjacency[a].get(b) ?? 0) + link.weight);
    adjacency[b]?.set(a, (adjacency[b].get(a) ?? 0) + link.weight);
    total += link.weight;
  }
  if (total === 0) return groups;
  let selfLoops: number[] = nodes.map(() => 0);

  for (let pass = 0; pass < LOUVAIN_MAX_PASSES; pass++) {
    const count = groups.length;
    const degree = adjacency.map((row, at) => sum(row.values()) + 2 * (selfLoops[at] ?? 0));
    const community = groups.map((_, at) => at);
    const communityDegree = [...degree];

    let movedInPass = false;
    for (let round = 0; round < LOUVAIN_MAX_PASSES; round++) {
      let moved = false;
      for (let node = 0; node < count; node++) {
        const own = community[node] ?? node;
        const nodeDegree = degree[node] ?? 0;
        const toCommunity = new Map<number, number>();
        for (const [other, weight] of adjacency[node] ?? []) {
          const target = community[other] ?? other;
          toCommunity.set(target, (toCommunity.get(target) ?? 0) + weight);
        }
        communityDegree[own] = (communityDegree[own] ?? 0) - nodeDegree;

        let best = own;
        let bestGain =
          (toCommunity.get(own) ?? 0) - ((communityDegree[own] ?? 0) * nodeDegree) / (2 * total);
        for (const [target, weight] of toCommunity) {
          const gain = weight - ((communityDegree[target] ?? 0) * nodeDegree) / (2 * total);
          if (gain > bestGain + 1e-12 || (Math.abs(gain - bestGain) <= 1e-12 && target < best)) {
            best = target;
            bestGain = gain;
          }
        }
        communityDegree[best] = (communityDegree[best] ?? 0) + nodeDegree;
        if (best !== own) {
          community[node] = best;
          moved = true;
        }
      }
      if (!moved) break;
      movedInPass = true;
    }
    if (!movedInPass) break;

    // Each community becomes one node of the next pass.
    const renumber = new Map<number, number>();
    for (const id of community) if (!renumber.has(id)) renumber.set(id, renumber.size);
    const nextGroups: number[][] = Array.from({ length: renumber.size }, () => []);
    const nextAdjacency = nextGroups.map(() => new Map<number, number>());
    const nextSelfLoops = nextGroups.map(() => 0);
    for (let node = 0; node < count; node++) {
      const target = renumber.get(community[node] ?? node) ?? 0;
      nextGroups[target]?.push(...(groups[node] ?? []));
      nextSelfLoops[target] = (nextSelfLoops[target] ?? 0) + (selfLoops[node] ?? 0);
      for (const [other, weight] of adjacency[node] ?? []) {
        const otherTarget = renumber.get(community[other] ?? other) ?? 0;
        if (otherTarget === target) {
          // Seen from both ends, so each inner link adds half its weight twice.
          nextSelfLoops[target] = (nextSelfLoops[target] ?? 0) + weight / 2;
        } else {
          const row = nextAdjacency[target];
          row?.set(otherTarget, (row.get(otherTarget) ?? 0) + weight);
        }
      }
    }
    groups = nextGroups;
    adjacency = nextAdjacency;
    selfLoops = nextSelfLoops;
  }
  return groups;
}

/** The block of a group with the most link weight to the others in it; the first on a tie. */
function bestConnected(part: readonly number[], links: readonly Link[]): number {
  const inside = new Set(part);
  const weight = new Map<number, number>();
  for (const link of links) {
    if (!inside.has(link.a) || !inside.has(link.b)) continue;
    weight.set(link.a, (weight.get(link.a) ?? 0) + link.weight);
    weight.set(link.b, (weight.get(link.b) ?? 0) + link.weight);
  }
  let best = Math.min(...part);
  let most = weight.get(best) ?? 0;
  for (const node of [...part].sort((a, b) => a - b)) {
    const value = weight.get(node) ?? 0;
    if (value > most) {
      best = node;
      most = value;
    }
  }
  return best;
}

/**
 * The last part of a node ID: the name after the final `.` or `::` for a definition, the
 * file or folder name otherwise. Two blocks of one level never share it.
 */
function idTail(id: string): string {
  const symbol = id.indexOf('::');
  if (symbol >= 0) {
    const name = id.slice(symbol + 2);
    return name.slice(name.lastIndexOf('.') + 1);
  }
  return id.slice(Math.max(id.lastIndexOf('/'), id.indexOf(':')) + 1);
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
