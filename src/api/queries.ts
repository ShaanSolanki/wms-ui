import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, request, toApiError } from './client';
import type { History, LoadInput, Movement, Pallet, Shuttle, Summary, User, WarehouseMap } from './types';

/** Poll every 3 s: changes from another session show within the brief's 5 s. */
export const MAP_POLL_MS = 3000;

export const keys = {
  warehouse: ['warehouse'] as const,
  pallets: (params: Record<string, string>) => ['pallets', params] as const,
  pallet: (id: number) => ['pallet', id] as const,
  movements: (limit: number) => ['movements', limit] as const,
  shuttle: ['shuttle'] as const,
  summary: ['dashboard', 'summary'] as const,
  history: ['dashboard', 'history'] as const,
  users: ['users'] as const,
};

// ETag cache for the map: when the server answers 304 we reuse the last body.
let lastMap: { etag: string; data: WarehouseMap } | null = null;

async function fetchWarehouse(): Promise<WarehouseMap> {
  const res = await request('/api/warehouse/', {
    headers: lastMap ? { 'If-None-Match': `"${lastMap.etag}"` } : {},
  });
  if (res.status === 304 && lastMap) return lastMap.data;
  if (!res.ok) throw await toApiError(res);
  const data = (await res.json()) as WarehouseMap;
  lastMap = { etag: data.version, data };
  return data;
}

export function useWarehouse() {
  return useQuery({
    queryKey: keys.warehouse,
    queryFn: fetchWarehouse,
    refetchInterval: MAP_POLL_MS,
    refetchIntervalInBackground: false, // paused while the tab is hidden
    refetchOnWindowFocus: true,
  });
}

export function usePallet(id: number | null) {
  return useQuery({
    queryKey: keys.pallet(id ?? 0),
    queryFn: () => api<Pallet>(`/api/pallets/${id}/`),
    enabled: id !== null,
  });
}

export function usePallets(params: Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  return useQuery({
    queryKey: keys.pallets(params),
    queryFn: () => api<Pallet[]>(`/api/pallets/?${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
}

export function useMovements(limit = 15) {
  return useQuery({
    queryKey: keys.movements(limit),
    queryFn: () => api<Movement[]>(`/api/movements/?limit=${limit}`),
    refetchInterval: 10_000,
  });
}

export function useShuttle() {
  return useQuery({ queryKey: keys.shuttle, queryFn: () => api<Shuttle>('/api/shuttle/'), refetchInterval: 10_000 });
}

export function useSummary() {
  return useQuery({ queryKey: keys.summary, queryFn: () => api<Summary>('/api/dashboard/summary/'), refetchInterval: 10_000 });
}

export function useHistory() {
  return useQuery({ queryKey: keys.history, queryFn: () => api<History>('/api/dashboard/history/?days=7') });
}

export function useUsers() {
  return useQuery({ queryKey: keys.users, queryFn: () => api<User[]>('/api/users/') });
}

/** After any stock change, refresh everything that shows stock right away (not on the next poll). */
function useInvalidateStock() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.warehouse }),
      qc.invalidateQueries({ queryKey: ['pallets'] }),
      qc.invalidateQueries({ queryKey: ['pallet'] }),
      qc.invalidateQueries({ queryKey: ['movements'] }),
      qc.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
}

export function useLoadPallet() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: LoadInput; idempotencyKey: string }) =>
      api<Pallet>('/api/pallets/load/', { method: 'POST', body: input, headers: { 'Idempotency-Key': idempotencyKey } }),
    onSettled: invalidate, // success or conflict: either way the map must be current
  });
}

export function useUnloadPallet() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: ({ code, expectedPalletId }: { code: string; expectedPalletId: number }) =>
      api<Pallet>(`/api/locations/${code}/unload/`, { method: 'POST', body: { expected_pallet_id: expectedPalletId } }),
    onSettled: invalidate,
  });
}

export function useUserMutations() {
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: keys.users });
  return {
    create: useMutation({
      mutationFn: (body: { username: string; role: string; password: string }) =>
        api<User>('/api/users/', { method: 'POST', body }),
      onSettled,
    }),
    update: useMutation({
      mutationFn: ({ id, ...body }: { id: number; role?: string; is_active?: boolean }) =>
        api<User>(`/api/users/${id}/`, { method: 'PATCH', body }),
      onSettled,
    }),
    resetPassword: useMutation({
      mutationFn: ({ id, password }: { id: number; password: string }) =>
        api<void>(`/api/users/${id}/reset-password/`, { method: 'POST', body: { password } }),
    }),
  };
}
