import { IconArrowsExchange, IconCheck, IconPackage } from '@tabler/icons-react';
import type { KeyboardEvent } from 'react';

import type { Cell } from '../api/types';
import classes from './WarehouseGrid.module.css';

const COLUMNS = ['A', 'B', 'C', 'D', 'E'];
const ROWS = [1, 2, 3, 4, 5];

type State = 'free' | 'occupied' | 'transfer';
const STATE_LABEL: Record<State, string> = { free: 'Free', occupied: 'Occupied', transfer: 'Transfer' };
const STATE_ICON = { free: IconCheck, occupied: IconPackage, transfer: IconArrowsExchange };

export function cellState(cell: Cell): State {
  if (cell.kind === 'transfer') return 'transfer';
  return cell.occupied ? 'occupied' : 'free';
}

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

  // Arrow keys move focus between cells.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const code = (event.target as HTMLElement).dataset.code;
    if (!code) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (!move) return;
    const nextCol = COLUMNS[COLUMNS.indexOf(code[0]!) + move[0]];
    const nextRow = Number(code.slice(1)) + move[1];
    if (!nextCol || nextRow < 1 || nextRow > 5) return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-code="${nextCol}${nextRow}"]`)?.focus();
  }

  return (
    <div className={classes.grid} role="grid" aria-label="Warehouse floor, columns A to E, rows 1 to 5" onKeyDown={onKeyDown}>
      <div role="row" style={{ display: 'contents' }}>
        <span aria-hidden />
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
            const state = cellState(cell);
            const Icon = STATE_ICON[state];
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
                  <span className={classes.content}>
                    {cell.pallet && <span className={classes.pallet}>{cell.pallet.pallet_number}</span>}
                    {cell.pallet && <span className={classes.item}>{cell.pallet.item_name}</span>}
                    <span className={classes.state}>
                      <Icon stroke={2.2} aria-hidden />
                      {STATE_LABEL[state]}
                    </span>
                  </span>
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
  const items: { state: State; label: string }[] = [
    { state: 'free', label: 'Free' },
    { state: 'occupied', label: 'Occupied' },
    { state: 'transfer', label: 'A1 transfer point' },
  ];
  return (
    <ul className={classes.legend} aria-label="Legend">
      {items.map(({ state, label }) => (
        <li key={state}>
          <span className={`${classes.swatch} ${classes[state]}`} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
