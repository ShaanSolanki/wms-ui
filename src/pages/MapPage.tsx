import { Badge, Button, Group, Paper, Skeleton, Stack, Text, Title, Tooltip } from '@mantine/core';
import { useDocumentTitle, useInterval } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconPlus } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { keys, MAP_POLL_MS, useWarehouse } from '../api/queries';
import type { Cell } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { LoadModal } from '../components/LoadModal';
import { LocationDrawer } from '../components/LocationDrawer';
import { Legend, WarehouseGrid } from '../components/WarehouseGrid';
import { ErrorState } from './StatusPages';

/** "Updated 2s ago" with a live dot; turns grey if polling has stalled. */
function LiveIndicator({ updatedAt, failing }: { updatedAt: number; failing: boolean }) {
  const [now, setNow] = useState(Date.now());
  useInterval(() => setNow(Date.now()), 1000, { autoInvoke: true });
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  const stale = failing || seconds > (MAP_POLL_MS / 1000) * 3;
  return (
    <Tooltip label={`The map refreshes every ${MAP_POLL_MS / 1000} s while this tab is visible`}>
      <Badge
        variant="dot"
        color={stale ? 'gray' : 'green'}
        size="lg"
        data-testid="live-indicator"
        aria-live="off"
      >
        {stale ? 'Reconnecting… ' : 'Live · '}updated {seconds}s ago
      </Badge>
    </Tooltip>
  );
}

export function MapPage() {
  useDocumentTitle('Map · Warehouse');
  const { can } = useAuth();
  const canOperate = can('technician', 'admin');
  const queryClient = useQueryClient();
  const warehouse = useWarehouse();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadLocation, setLoadLocation] = useState<string | null>(null);

  // Always read the selected cell from the latest poll, so the drawer reflects other users' changes.
  const selectedCell: Cell | null = warehouse.data?.cells.find((c) => c.code === selectedCode) ?? null;

  function onSelect(cell: Cell) {
    if (cell.kind === 'storage' && !cell.occupied && canOperate) {
      openLoad(cell.code);
      return;
    }
    setSelectedCode(cell.code);
  }

  function openLoad(code: string | null) {
    setSelectedCode(null);
    setLoadLocation(code);
    setLoadOpen(true);
  }

  function onConflict() {
    queryClient.invalidateQueries({ queryKey: keys.warehouse });
    notifications.show({
      color: 'yellow',
      title: 'The warehouse changed',
      message: 'Another user changed this location. The map has been refreshed.',
    });
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end" wrap="wrap">
        <Stack gap={4}>
          <Title order={1} size="h2">
            Warehouse map
          </Title>
          {warehouse.data && (
            <Text size="sm" c="dimmed" data-testid="map-counts">
              {warehouse.data.occupied} occupied · {warehouse.data.free} free · 24 storage locations
            </Text>
          )}
        </Stack>
        <Group gap="sm">
          {warehouse.data && <LiveIndicator updatedAt={warehouse.dataUpdatedAt} failing={warehouse.isError} />}
          {canOperate && (
            <Button leftSection={<IconPlus size={16} />} onClick={() => openLoad(null)}>
              Load pallet
            </Button>
          )}
        </Group>
      </Group>

      <Legend />

      <Paper withBorder p={{ base: 'xs', sm: 'md' }} maw={660}>
        {warehouse.isPending && <Skeleton height={400} />}
        {warehouse.isError && !warehouse.data && (
          <ErrorState error={warehouse.error} onRetry={() => warehouse.refetch()} />
        )}
        {warehouse.data && (
          <WarehouseGrid cells={warehouse.data.cells} selected={selectedCode} onSelect={onSelect} />
        )}
      </Paper>
      <Text size="xs" c="dimmed">
        {canOperate
          ? 'Select an occupied location to see its pallet or unload it; select a free one to load a pallet.'
          : 'Select an occupied location to see its pallet. Your role has read-only access.'}
      </Text>

      <LocationDrawer
        cell={selectedCell}
        onClose={() => setSelectedCode(null)}
        onLoadHere={openLoad}
        onConflict={onConflict}
      />
      <LoadModal
        opened={loadOpen}
        onClose={() => setLoadOpen(false)}
        cells={warehouse.data?.cells ?? []}
        initialLocation={loadLocation}
        onLoaded={(code) => setSelectedCode(code)}
        onConflict={onConflict}
      />
    </Stack>
  );
}
