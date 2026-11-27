import { Box, Button, Grid, Group, Skeleton, Text, Tooltip } from '@mantine/core';
import { useDocumentTitle, useInterval, useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconPlus } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { keys, MAP_POLL_MS, useWarehouse } from '../api/queries';
import type { Cell } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { LoadModal } from '../components/LoadModal';
import { LocationDetails, LocationSheet } from '../components/LocationDrawer';
import { PageHeader } from '../components/PageHeader';
import { Legend, WarehouseGrid } from '../components/WarehouseGrid';
import { ErrorState } from './StatusPages';

/** Green dot + "Updated 2s ago"; turns grey if polling has stalled. */
function LiveIndicator({ updatedAt, failing }: { updatedAt: number; failing: boolean }) {
  const [now, setNow] = useState(Date.now());
  useInterval(() => setNow(Date.now()), 1000, { autoInvoke: true });
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  const stale = failing || seconds > (MAP_POLL_MS / 1000) * 3;
  return (
    <Tooltip label={`Refreshes every ${MAP_POLL_MS / 1000} s while this tab is open`}>
      <Group gap={6} wrap="nowrap" data-testid="live-indicator">
        <Box
          w={8}
          h={8}
          style={{
            borderRadius: '50%',
            background: stale ? 'var(--mantine-color-gray-5)' : 'var(--mantine-color-green-6)',
            boxShadow: stale ? undefined : '0 0 0 3px var(--mantine-color-green-light)',
          }}
        />
        <Text size="xs" c="dimmed" className="tabular">
          {stale ? 'Reconnecting… ' : 'Live · '}updated {seconds}s ago
        </Text>
      </Group>
    </Tooltip>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Box>
      <Text className="eyebrow">{label}</Text>
      <Text fz={22} fw={650} className="tabular" c={tone} lh={1.25}>
        {value}
      </Text>
    </Box>
  );
}

export function MapPage() {
  useDocumentTitle('Map · Warehouse');
  const { can } = useAuth();
  const canOperate = can('technician', 'admin');
  const isMobile = useMediaQuery('(max-width: 62em)');
  const queryClient = useQueryClient();
  const warehouse = useWarehouse();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadLocation, setLoadLocation] = useState<string | null>(null);

  // Always read the selected cell from the latest poll, so the panel reflects other users' changes.
  const selectedCell: Cell | null = warehouse.data?.cells.find((c) => c.code === selectedCode) ?? null;
  const data = warehouse.data;

  function onSelect(cell: Cell) {
    if (cell.kind === 'storage' && !cell.occupied && canOperate) {
      openLoad(cell.code);
      return;
    }
    setSelectedCode(cell.code);
  }

  function openLoad(code: string | null) {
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

  const detailsProps = {
    cell: selectedCell,
    onLoadHere: openLoad,
    onConflict,
    onUnloaded: () => setSelectedCode(null),
  };

  return (
    <>
      <PageHeader
        title="Warehouse map"
        description={canOperate ? 'Select a location to inspect, load or unload it.' : 'Read-only view of the floor.'}
        actions={
          canOperate && (
            <Button leftSection={<IconPlus size={16} />} onClick={() => openLoad(null)}>
              Load pallet
            </Button>
          )
        }
      />

      <Grid gutter="lg" align="flex-start">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Box className="panel">
            <Group justify="space-between" px="md" py="sm" gap="lg" style={{ borderBottom: '1px solid var(--panel-border)' }}>
              <Group gap="xl" data-testid="map-counts">
                <Stat label="Occupied" value={data?.occupied ?? '–'} />
                <Stat label="Free" value={data?.free ?? '–'} />
                <Stat label="Utilisation" value={data ? `${Math.round((data.occupied / 24) * 100)}%` : '–'} />
              </Group>
              {data && <LiveIndicator updatedAt={warehouse.dataUpdatedAt} failing={warehouse.isError} />}
            </Group>
            <Box p={{ base: 'sm', sm: 'md' }}>
              {warehouse.isPending && <Skeleton height={420} />}
              {warehouse.isError && !data && <ErrorState error={warehouse.error} onRetry={() => warehouse.refetch()} />}
              {data && <WarehouseGrid cells={data.cells} selected={selectedCode} onSelect={onSelect} />}
            </Box>
            <Box px="md" py="sm" style={{ borderTop: '1px solid var(--panel-border)' }}>
              <Legend />
            </Box>
          </Box>
        </Grid.Col>

        {!isMobile && (
          <Grid.Col span={{ base: 12, lg: 4 }}>
            <Box className="panel" style={{ position: 'sticky', top: 24 }}>
              <LocationDetails {...detailsProps} />
            </Box>
          </Grid.Col>
        )}
      </Grid>

      {isMobile && <LocationSheet {...detailsProps} onClose={() => setSelectedCode(null)} />}

      <LoadModal
        opened={loadOpen}
        onClose={() => setLoadOpen(false)}
        cells={data?.cells ?? []}
        initialLocation={loadLocation}
        onLoaded={(code) => setSelectedCode(code)}
        onConflict={onConflict}
      />
    </>
  );
}
