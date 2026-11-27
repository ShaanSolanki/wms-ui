import { IconArrowsExchange, IconCheck, IconPackage } from '@tabler/icons-react';
import type { KeyboardEvent } from 'react';

import type { Cell } from '../api/types';
import classes from './WarehouseGrid.module.css';

const COLUMNS = ['A', 'B', 'C', 'D', 'E'];
const ROWS = [1, 2, 3, 4, 5];

export function describeCell(cell: Cell): string {
  if (cell.kind === 'transfer') return `${cell.code}, transfer point`;
  if (cell.pallet) return `${cell.code}, occupied, pallet ${cell.pallet.pallet_number}`;
  return `${cell.code}, free`;
}

interface Props {
  cells: Cell[];
  selected: string | null;
  onSelect: (cell: Cell) => void;
}

/** 5x5 floor. Colour is never the only signal: every cell also has an icon and a word. */
export function WarehouseGrid({ cells, selected, onSelect }: Props) {
  const byCode = new Map(cells.map((c) => [c.code, c]));

  // Arrow keys move focus between cells (optional polish, cheap to add).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const code = (event.target as HTMLElement).dataset.code;
    if (!code) return;
    const col = COLUMNS.indexOf(code[0]!);
    const row = Number(code.slice(1));
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (!move) return;
    const nextCol = COLUMNS[col + move[0]];
    const nextRow = row + move[1];
    if (!nextCol || nextRow < 1 || nextRow > 5) return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-code="${nextCol}${nextRow}"]`)?.focus();
  }

  return (
    <div className={classes.grid} role="grid" aria-label="Warehouse floor, columns A to E, rows 1 to 5" onKeyDown={onKeyDown}>
      <div role="row" style={{ display: 'contents' }}>
        <span className={classes.axis} aria-hidden />
        {COLUMNS.map((col) => (
          <span key={col} className={classes.axis} role="columnheader">
            {col}
          </span>
        ))}
      </div>
      {ROWS.map((row) => (
        <div key={row} role="row" style={{ display: 'contents' }}>
          <span className={classes.axis} role="rowheader">
            {row}
          </span>
          {COLUMNS.map((col) => {
            const cell = byCode.get(`${col}${row}`);
            if (!cell) return <span key={col} />;
            const state = cell.kind === 'transfer' ? 'transfer' : cell.occupied ? 'occupied' : 'free';
            const Icon = state === 'transfer' ? IconArrowsExchange : state === 'occupied' ? IconPackage : IconCheck;
            return (
              <span key={col} role="gridcell" style={{ display: 'contents' }}>
                <button
                  type="button"
                  className={`${classes.cell} ${classes[state]} ${selected === cell.code ? classes.selected : ''}`}
                  aria-label={describeCell(cell)}
                  aria-pressed={selected === cell.code}
                  data-code={cell.code}
                  data-state={state}
                  data-testid={`cell-${cell.code}`}
                  onClick={() => onSelect(cell)}
                >
                  <span className={classes.code}>{cell.code}</span>
                  <Icon className={classes.icon} stroke={2} aria-hidden />
                  <span className={classes.state}>
                    {state === 'transfer' ? 'Transfer' : state === 'occupied' ? 'Occupied' : 'Free'}
                  </span>
                  {cell.pallet && <span className={classes.pallet}>{cell.pallet.pallet_number}</span>}
                </button>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Legend() {
  const items = [
    { cls: classes.free, Icon: IconCheck, label: 'Free storage' },
    { cls: classes.occupied, Icon: IconPackage, label: 'Occupied storage' },
    { cls: classes.transfer, Icon: IconArrowsExchange, label: 'A1 transfer point' },
  ];
  return (
    <ul aria-label="Legend" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, listStyle: 'none', margin: 0, padding: 0 }}>
      {items.map(({ cls, Icon, label }) => (
        <li key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--mantine-font-size-sm)' }}>
          <span
            className={`${classes.cell} ${cls}`}
            style={{ width: 24, height: 24, padding: 0, cursor: 'default', borderWidth: 2 }}
            aria-hidden
          >
            <Icon size={14} />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}
