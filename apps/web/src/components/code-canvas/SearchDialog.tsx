import { useCallback, useEffect, useId, useRef, useState } from 'react';

import type { SearchHit, SearchResult } from '@flowcode/types';

import { NODE_KIND_WORD, formatCount, formatLocation } from '../../lib/code-node-style';
import { dispatchCanvas, getCodeApi } from '../../stores/code-canvas-runtime';

/** How long typing must pause before the project is searched. */
const SEARCH_DELAY_MS = 90;
const SEARCH_LIMIT = 40;

interface SearchDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * Opens the level that draws a found node and selects the node there. The project node is
 * drawn nowhere, so its own level opens.
 */
export function openHit(hit: Pick<SearchHit, 'id' | 'parentId'>): void {
  dispatchCanvas({
    type: 'open-level',
    nodeId: hit.parentId ?? hit.id,
    ...(hit.parentId === null ? {} : { select: hit.id }),
  });
}

/**
 * Quick search over the whole project, opened with Ctrl+K. Typing searches names and
 * paths; the arrow keys move through the results and Enter opens the level that holds
 * the chosen block, with the block selected.
 *
 * It is a dialog because it is used for a few seconds from anywhere and then gone, the
 * way a quick-open box works in an editor.
 */
export const SearchDialog = ({ open, onClose }: SearchDialogProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [text, setText] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    else if (!open && element.open) element.close();
  }, [open]);

  // Search after a short pause in typing. An answer to an older text is dropped.
  useEffect(() => {
    if (!open) return;
    const query = text.trim();
    if (query === '') {
      setResult(null);
      setFailure(null);
      return;
    }
    let stale = false;
    const timer = window.setTimeout(() => {
      getCodeApi()
        .search(query, SEARCH_LIMIT)
        .then((found) => {
          if (stale) return;
          setResult(found);
          setFailure(null);
          setActive(0);
        })
        .catch((error: unknown) => {
          if (stale) return;
          setFailure(error instanceof Error ? error.message : String(error));
        });
    }, SEARCH_DELAY_MS);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [text, open]);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const items = result?.items ?? [];
  const choose = useCallback(
    (hit: SearchHit | undefined) => {
      if (!hit) return;
      openHit(hit);
      onClose();
    },
    [onClose],
  );

  const handleKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, Math.max(0, items.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(items[active]);
    }
  };

  const query = text.trim();
  let note: string;
  if (failure !== null) note = `The search failed. ${failure}`;
  else if (query === '') note = 'Type part of a name or of a path. Several words narrow it down.';
  else if (!result) note = 'Searching';
  else if (result.total === 0) note = `Nothing in this project matches "${result.query}".`;
  else if (result.total > items.length) {
    note = `The best ${formatCount(items.length)} of ${formatCount(result.total)} matches.`;
  } else note = `${formatCount(result.total)} ${result.total === 1 ? 'match' : 'matches'}.`;

  return (
    <dialog
      ref={dialog}
      aria-label="Search the project"
      className="cc-search"
      onClose={() => {
        setText('');
        setResult(null);
        onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="flex max-h-[70vh] flex-col" onKeyDown={handleKeyDown}>
        <label className="flex shrink-0 items-center gap-2 border-b border-cc-rule px-3 py-2">
          <span className="shrink-0 text-cc-ink-2">Search</span>
          <input
            type="text"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${String(active)}` : undefined}
            aria-autocomplete="list"
            autoFocus
            spellCheck={false}
            autoComplete="off"
            value={text}
            placeholder="A name or a path in this project"
            onChange={(event) => {
              setText(event.target.value);
            }}
            className="min-w-0 flex-1 rounded-[2px] bg-transparent px-1 py-0.5 text-[16px] text-cc-ink placeholder:text-cc-pencil"
          />
        </label>

        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label="Matches"
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {items.map((hit, index) => (
            <li
              key={hit.id}
              id={`${listId}-${String(index)}`}
              role="option"
              aria-selected={index === active}
              data-active={index === active}
              title={hit.id}
              className="cc-search-hit"
              onMouseMove={() => {
                setActive(index);
              }}
              onClick={() => {
                choose(hit);
              }}
            >
              <span className="truncate font-cc-code font-semibold text-cc-ink">{hit.label}</span>
              <span className="shrink-0 text-cc-ink-2">{NODE_KIND_WORD[hit.kind]}</span>
              <span className="ml-auto min-w-0 truncate pl-4 font-cc-code text-cc-pencil">
                {formatLocation(hit.path, hit.line ?? undefined)}
              </span>
            </li>
          ))}
        </ul>

        <p
          role={failure === null ? 'status' : 'alert'}
          className={`shrink-0 border-t border-cc-rule px-3 py-1.5 ${
            failure === null ? 'text-cc-ink-2' : 'font-semibold text-cc-redline'
          }`}
        >
          {note}
          {items.length > 0 && failure === null && (
            <> Enter opens the level that holds the block and selects it.</>
          )}
        </p>
      </div>
    </dialog>
  );
};
