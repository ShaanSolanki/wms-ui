import { BarChart } from '@mantine/charts';
import {
  Box,
  Button,
  Grid,
  Group,
  ScrollArea,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
} from '@mantine/core';
import { useDebouncedValue, useDocumentTitle } from '@mantine/hooks';
import { IconDownload, IconPackageExport, IconPackageImport, IconSearch } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';

import { useHistory, useMovements, usePallets, useSummary } from '../api/queries';
import type { Pallet } from '../api/types';
import { PageHeader } from '../components/PageHeader';
import { formatAge, formatDateTime, formatDay, formatRelative } from '../format';
import { ErrorState } from './StatusPages';

function Stat({ label, value, hint, testId }: { label: string; value: ReactNode; hint?: string; testId: string }) {
  return (
    <Box className="panel" p="md">
      <Text className="eyebrow">{label}</Text>
      <Text fz={28} fw={650} className="tabular" lh={1.3} data-testid={testId}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </Box>
  );
}

function Section({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Box className="panel">
      <Group justify="space-between" px="md" py="sm" gap="sm" wrap="wrap" style={{ borderBottom: '1px solid var(--panel-border)' }}>
        <Box>
          <Text fw={650} size="sm" component="h2" m={0}>
            {title}
          </Text>
          {description && (
            <Text size="xs" c="dimmed">
              {description}
            </Text>
          )}
        </Box>
        {actions}
      </Group>
      <Box p="md">{children}</Box>
    </Box>
  );
}

function downloadCsv(pallets: Pallet[]) {
  const header = ['location', 'pallet_number', 'barcode', 'item_name', 'quantity', 'loaded_at', 'loaded_by'];
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = pallets.map((p) => [p.location, p.pallet_number, p.barcode, p.item_name, p.quantity, p.loaded_at, p.loaded_by]);
  const csv = [header, ...rows].map((r) => r.map(escape).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `stock-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function DashboardPage() {
  useDocumentTitle('Dashboard · Warehouse');
  const summary = useSummary();
  const history = useHistory();
  const movements = useMovements(12);
  const [search, setSearch] = useState('');
  const [q] = useDebouncedValue(search.trim(), 250);
  const pallets = usePallets({ status: 'in_stock', ...(q ? { q } : {}) });

  const rows = [...(pallets.data ?? [])].sort((a, b) => (a.location ?? '').localeCompare(b.location ?? ''));
  const s = summary.data;

  return (
    <>
      <PageHeader title="Dashboard" description="Current occupancy, the last seven days and recent stock movements." />

      <Stack gap="lg">
        {summary.isError && <ErrorState error={summary.error} onRetry={() => summary.refetch()} />}
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
          {s ? (
            <>
              <Stat label="Occupied" value={s.occupied} hint={`of ${s.storage_total} storage locations`} testId="stat-occupied" />
              <Stat label="Free" value={s.free} hint="ready for a pallet" testId="stat-free" />
              <Stat label="Utilisation" value={`${s.utilisation_percent}%`} hint={`${s.total_quantity.toLocaleString('en-IN')} units in stock`} testId="stat-utilisation" />
              <Stat label="Moves today" value={`${s.loaded_today} in · ${s.unloaded_today} out`} hint="loads · unloads since midnight IST" testId="stat-today" />
            </>
          ) : (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={98} />)
          )}
        </SimpleGrid>

        <Section
          title="Occupancy, last 7 days"
          description="Storage locations holding a pallet at the end of each day (23:59 IST). Today shows the live state."
        >
          {history.isPending && <Skeleton h={240} />}
          {history.isError && <ErrorState error={history.error} onRetry={() => history.refetch()} />}
          {history.data && (
            <>
              <BarChart
                h={240}
                data={history.data.points.map((p) => ({ ...p, day: formatDay(p.date) }))}
                dataKey="day"
                type="stacked"
                withLegend
                legendProps={{ verticalAlign: 'top', height: 36 }}
                yAxisProps={{ domain: [0, 24], allowDecimals: false, width: 28 }}
                gridAxis="y"
                barProps={{ radius: 2 }}
                series={[
                  { name: 'occupied', label: 'Occupied', color: 'red.6' },
                  { name: 'free', label: 'Free', color: 'green.6' },
                ]}
                data-testid="history-chart"
              />
              <ScrollArea type="auto" mt="md">
                <Table fz="xs" withTableBorder miw={560} className="tabular" aria-label="Occupancy values by day" data-testid="history-table">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Day</Table.Th>
                      {history.data.points.map((p) => (
                        <Table.Th key={p.date}>{formatDay(p.date)}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Th>Occupied</Table.Th>
                      {history.data.points.map((p) => (
                        <Table.Td key={p.date}>{p.occupied}</Table.Td>
                      ))}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Th>Free</Table.Th>
                      {history.data.points.map((p) => (
                        <Table.Td key={p.date}>{p.free}</Table.Td>
                      ))}
                    </Table.Tr>
                  </Table.Tbody>
                </Table>
              </ScrollArea>
              <Text size="xs" c="dimmed" mt="xs" data-testid="history-definition">
                Each value is replayed from the load/unload log at the end of that day, so the last bar always equals
                the map. Sample history comes from <span className="mono">seed_demo</span> (fixed random seed).
              </Text>
            </>
          )}
        </Section>

        <Grid gutter="lg">
          <Grid.Col span={{ base: 12, lg: 8 }}>
            <Section
              title="Pallets in stock"
              description={pallets.data ? `${rows.length} pallet${rows.length === 1 ? '' : 's'}${q ? ` matching "${q}"` : ''}` : undefined}
              actions={
                <Group gap="xs">
                  <TextInput
                    placeholder="Search pallet, barcode, item"
                    aria-label="Search pallets"
                    leftSection={<IconSearch size={14} />}
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                    size="xs"
                    w={220}
                  />
                  <Button size="xs" variant="default" leftSection={<IconDownload size={14} />} disabled={!rows.length} onClick={() => downloadCsv(rows)}>
                    Export CSV
                  </Button>
                </Group>
              }
            >
              {pallets.isError && <ErrorState error={pallets.error} onRetry={() => pallets.refetch()} />}
              <ScrollArea type="auto" mx="-md" mb="-md">
                <Table highlightOnHover miw={560} data-testid="pallet-table" className="tabular">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th pl="md">Location</Table.Th>
                      <Table.Th>Pallet</Table.Th>
                      <Table.Th>Item</Table.Th>
                      <Table.Th ta="right">Qty</Table.Th>
                      <Table.Th pr="md" ta="right">
                        In storage
                      </Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {rows.map((p) => (
                      <Table.Tr key={p.id}>
                        <Table.Td pl="md" fw={600} className="mono">
                          {p.location}
                        </Table.Td>
                        <Table.Td className="mono">{p.pallet_number}</Table.Td>
                        <Table.Td>{p.item_name}</Table.Td>
                        <Table.Td ta="right">{p.quantity.toLocaleString('en-IN')}</Table.Td>
                        <Table.Td pr="md" ta="right" c="dimmed">
                          {formatAge(p.age_hours)}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                    {pallets.data && rows.length === 0 && (
                      <Table.Tr>
                        <Table.Td colSpan={5}>
                          <Text c="dimmed" ta="center" py="lg" size="sm">
                            {q ? `No pallets match "${q}".` : 'The warehouse is empty.'}
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    )}
                  </Table.Tbody>
                </Table>
              </ScrollArea>
            </Section>
          </Grid.Col>

          <Grid.Col span={{ base: 12, lg: 4 }}>
            <Section title="Recent activity" description="Latest loads and unloads">
              {movements.isPending && <Skeleton h={200} />}
              {movements.isError && <ErrorState error={movements.error} onRetry={() => movements.refetch()} />}
              {movements.data?.length === 0 && (
                <Text c="dimmed" size="sm">
                  No activity yet.
                </Text>
              )}
              {movements.data && movements.data.length > 0 && (
                <Stack gap={0} data-testid="activity" mx="-md" my="-md">
                  {movements.data.map((m) => {
                    const isLoad = m.type === 'load';
                    return (
                      <Group
                        key={m.id}
                        gap="sm"
                        wrap="nowrap"
                        px="md"
                        py={10}
                        style={{ borderBottom: '1px solid var(--panel-border)' }}
                      >
                        <ThemeIcon variant="light" color={isLoad ? 'blue' : 'gray'} size={30} radius="sm">
                          {isLoad ? <IconPackageImport size={16} /> : <IconPackageExport size={16} />}
                        </ThemeIcon>
                        <Box style={{ minWidth: 0, flex: 1 }}>
                          <Text size="sm" truncate>
                            <span className="mono">{m.pallet_number}</span> {isLoad ? 'loaded into' : 'unloaded from'}{' '}
                            <b className="mono">{m.location}</b>
                          </Text>
                          <Text size="xs" c="dimmed" truncate title={formatDateTime(m.created_at)}>
                            {m.actor ?? 'unknown'} · {formatRelative(m.created_at)}
                          </Text>
                        </Box>
                      </Group>
                    );
                  })}
                </Stack>
              )}
            </Section>
          </Grid.Col>
        </Grid>
      </Stack>
    </>
  );
}
