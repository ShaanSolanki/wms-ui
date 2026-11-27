export type Role = 'admin' | 'auditor' | 'technician';

export interface User {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_active: boolean;
  last_login: string | null;
  date_joined: string;
}

export interface CellPallet {
  id: number;
  pallet_number: string;
  item_name: string;
  quantity: number;
}

export interface Cell {
  code: string;
  row: number;
  col: string;
  kind: 'transfer' | 'storage';
  occupied: boolean;
  pallet: CellPallet | null;
}

export interface WarehouseMap {
  cells: Cell[];
  occupied: number;
  free: number;
  version: string;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  status: 'in_stock' | 'unloaded';
  location: string | null;
  loaded_at: string;
  loaded_by: string | null;
  unloaded_at: string | null;
  unloaded_by: string | null;
  age_hours: number;
}

export interface Movement {
  id: number;
  type: 'load' | 'unload';
  pallet: number;
  pallet_number: string;
  item_name: string;
  location: string;
  actor: string | null;
  created_at: string;
}

export interface Shuttle {
  identifier: string;
  status: 'idle' | 'moving' | 'charging' | 'maintenance' | 'offline';
  battery_percent: number;
  updated_at: string;
}

export interface Summary {
  storage_total: number;
  occupied: number;
  free: number;
  utilisation_percent: number;
  loaded_today: number;
  unloaded_today: number;
  total_quantity: number;
  distinct_items: number;
  oldest_pallet: { pallet_number: string; location: string; loaded_at: string } | null;
}

export interface HistoryPoint {
  date: string;
  occupied: number;
  free: number;
}

export interface History {
  definition: string;
  points: HistoryPoint[];
}

export interface LoadInput {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
}
