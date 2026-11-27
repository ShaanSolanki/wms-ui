import { Badge, Box, Group, Progress, Skeleton, Stack, Text } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import {
  IconBatteryCharging,
  IconPlayerPause,
  IconPlugConnectedX,
  IconRobot,
  IconTool,
  IconTruckDelivery,
} from '@tabler/icons-react';

import { useShuttle } from '../api/queries';
import type { Shuttle } from '../api/types';
import { PageHeader } from '../components/PageHeader';
import { formatDateTime, formatRelative } from '../format';
import { ErrorState } from './StatusPages';

const STATUS: Record<Shuttle['status'], { color: string; label: string; Icon: typeof IconRobot }> = {
  idle: { color: 'green', label: 'Idle', Icon: IconPlayerPause },
  moving: { color: 'blue', label: 'Moving', Icon: IconTruckDelivery },
  charging: { color: 'yellow', label: 'Charging', Icon: IconBatteryCharging },
  maintenance: { color: 'orange', label: 'Maintenance', Icon: IconTool },
  offline: { color: 'gray', label: 'Offline', Icon: IconPlugConnectedX },
};

function batteryColor(percent: number) {
  if (percent >= 50) return 'green';
  if (percent >= 20) return 'yellow';
  return 'red';
}

function batteryNote(percent: number) {
  if (percent >= 50) return 'Healthy';
  if (percent >= 20) return 'Charge soon';
  return 'Low, charge before the next move';
}

export function ShuttlePage() {
  useDocumentTitle('Shuttle · Warehouse');
  const shuttle = useShuttle();
  const s = shuttle.data;

  return (
    <>
      <PageHeader title="Shuttle" description="Moves pallets between transfer point A1 and the storage locations." />
      {shuttle.isPending && <Skeleton h={220} maw={560} />}
      {shuttle.isError && <ErrorState error={shuttle.error} onRetry={() => shuttle.refetch()} />}
      {s && (
        <Box className="panel" maw={560} data-testid="shuttle-card">
          <Group justify="space-between" px="md" py="md" style={{ borderBottom: '1px solid var(--panel-border)' }}>
            <Group gap="sm">
              <Box
                w={40}
                h={40}
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: 'var(--mantine-radius-sm)',
                  background: 'var(--mantine-color-gray-light)',
                }}
              >
                <IconRobot size={22} stroke={1.6} aria-hidden />
              </Box>
              <Box>
                <Text className="eyebrow">Shuttle</Text>
                <Text fz={20} fw={700} className="mono" lh={1.2} data-testid="shuttle-identifier">
                  {s.identifier}
                </Text>
              </Box>
            </Group>
            {(() => {
              const st = STATUS[s.status];
              return (
                <Badge color={st.color} size="lg" leftSection={<st.Icon size={14} />} data-testid="shuttle-status">
                  {st.label}
                </Badge>
              );
            })()}
          </Group>

          <Stack gap="xs" p="md">
            <Group justify="space-between" align="baseline">
              <Text size="sm" c="dimmed">
                Battery
              </Text>
              <Text fz={28} fw={650} className="tabular" lh={1} data-testid="shuttle-battery">
                {s.battery_percent}%
              </Text>
            </Group>
            <Progress
              value={s.battery_percent}
              color={batteryColor(s.battery_percent)}
              size="lg"
              radius="sm"
              aria-label={`Battery ${s.battery_percent} percent`}
            />
            <Text size="xs" c="dimmed">
              {batteryNote(s.battery_percent)}
            </Text>
          </Stack>

          <Group justify="space-between" px="md" py="sm" style={{ borderTop: '1px solid var(--panel-border)' }}>
            <Text size="xs" c="dimmed">
              Last reported
            </Text>
            <Text size="xs" title={formatDateTime(s.updated_at)}>
              {formatRelative(s.updated_at)}
            </Text>
          </Group>
        </Box>
      )}
      <Text size="xs" c="dimmed" mt="md" maw={560}>
        Values come from the database. Loads and unloads complete instantly in this application, so shuttle movement
        is not simulated.
      </Text>
    </>
  );
}
