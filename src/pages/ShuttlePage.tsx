import { Badge, Group, Paper, RingProgress, Skeleton, Stack, Text, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import {
  IconBatteryCharging,
  IconCircleCheck,
  IconPlayerPause,
  IconPlugConnectedX,
  IconRobot,
  IconTool,
  IconTruckDelivery,
} from '@tabler/icons-react';

import { useShuttle } from '../api/queries';
import type { Shuttle } from '../api/types';
import { formatDateTime } from '../format';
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

export function ShuttlePage() {
  useDocumentTitle('Shuttle · Warehouse');
  const shuttle = useShuttle();

  return (
    <Stack gap="md" maw={520}>
      <Title order={1} size="h2">
        Shuttle status
      </Title>
      {shuttle.isPending && <Skeleton h={220} />}
      {shuttle.isError && <ErrorState error={shuttle.error} onRetry={() => shuttle.refetch()} />}
      {shuttle.data && (
        <Paper withBorder p="lg" data-testid="shuttle-card">
          <Group justify="space-between" wrap="wrap" gap="lg">
            <Stack gap="xs">
              <Group gap="xs">
                <IconRobot size={28} aria-hidden />
                <Text fz="xl" fw={700} data-testid="shuttle-identifier">
                  {shuttle.data.identifier}
                </Text>
              </Group>
              <Group gap="xs">
                <Text size="sm" c="dimmed">
                  Status
                </Text>
                {(() => {
                  const s = STATUS[shuttle.data.status];
                  return (
                    <Badge color={s.color} size="lg" leftSection={<s.Icon size={14} />} data-testid="shuttle-status">
                      {s.label}
                    </Badge>
                  );
                })()}
              </Group>
              <Text size="xs" c="dimmed">
                Last updated {formatDateTime(shuttle.data.updated_at)}
              </Text>
            </Stack>
            <RingProgress
              size={140}
              thickness={14}
              roundCaps
              sections={[{ value: shuttle.data.battery_percent, color: batteryColor(shuttle.data.battery_percent) }]}
              label={
                <Stack gap={0} align="center">
                  <Text fz="xl" fw={700} data-testid="shuttle-battery">
                    {shuttle.data.battery_percent}%
                  </Text>
                  <Text size="xs" c="dimmed">
                    battery
                  </Text>
                </Stack>
              }
              aria-label={`Battery ${shuttle.data.battery_percent} percent`}
            />
          </Group>
        </Paper>
      )}
      <Group gap={6}>
        <IconCircleCheck size={16} color="var(--mantine-color-dimmed)" aria-hidden />
        <Text size="xs" c="dimmed">
          Values are read from the database. Loads and unloads complete instantly in this application, so the
          shuttle is not animated.
        </Text>
      </Group>
    </Stack>
  );
}
