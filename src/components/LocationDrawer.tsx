import { Badge, Box, Button, Drawer, Group, Modal, Skeleton, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconAlertTriangle,
  IconArrowsExchange,
  IconCheck,
  IconClick,
  IconPackage,
  IconPackageExport,
  IconPlus,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';

import { ApiError } from '../api/client';
import { usePallet, useUnloadPallet } from '../api/queries';
import type { Cell } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatAge, formatDateTime } from '../format';
import { ErrorState } from '../pages/StatusPages';

interface Props {
  cell: Cell | null;
  onLoadHere: (code: string) => void;
  onConflict: () => void;
  onUnloaded: () => void;
}

function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <Group justify="space-between" gap="md" wrap="nowrap" py={8} style={{ borderBottom: '1px solid var(--panel-border)' }}>
      <Text size="sm" c="dimmed" style={{ flex: 'none' }}>
        {label}
      </Text>
      <Text size="sm" fw={500} ta="right" className={mono ? 'mono' : 'tabular'} style={{ wordBreak: 'break-word' }}>
        {children}
      </Text>
    </Group>
  );
}

/** Details of the selected location. Rendered inline on desktop and inside a bottom sheet on phones. */
export function LocationDetails({ cell, onLoadHere, onConflict, onUnloaded }: Props) {
  const { can } = useAuth();
  const canOperate = can('technician', 'admin');
  const pallet = usePallet(cell?.pallet?.id ?? null);
  const unload = useUnloadPallet();
  const [confirmOpen, confirm] = useDisclosure(false);

  if (!cell) {
    return (
      <Stack align="center" justify="center" gap={6} py={48} px="md" ta="center">
        <IconClick size={28} stroke={1.5} color="var(--muted)" aria-hidden />
        <Text size="sm" fw={600}>
          No location selected
        </Text>
        <Text size="sm" c="dimmed" maw={240}>
          Select a location on the map to see what it holds.
        </Text>
      </Stack>
    );
  }

  async function doUnload() {
    if (!cell?.pallet) return;
    const number = cell.pallet.pallet_number;
    try {
      await unload.mutateAsync({ code: cell.code, expectedPalletId: cell.pallet.id });
      notifications.show({
        color: 'green',
        icon: <IconCheck size={18} />,
        title: 'Pallet unloaded',
        message: `${number} left ${cell.code} and was returned to A1`,
      });
      confirm.close();
      onUnloaded();
    } catch (err) {
      confirm.close();
      const message = err instanceof ApiError ? err.message : 'Unload failed.';
      notifications.show({ color: 'red', icon: <IconAlertTriangle size={18} />, title: 'Unload failed', message });
      if (err instanceof ApiError && err.status === 409) onConflict();
    }
  }

  const status =
    cell.kind === 'transfer' ? (
      <Badge color="blue" leftSection={<IconArrowsExchange size={12} />}>
        Transfer point
      </Badge>
    ) : cell.occupied ? (
      <Badge color="red" leftSection={<IconPackage size={12} />}>
        Occupied
      </Badge>
    ) : (
      <Badge color="green" leftSection={<IconCheck size={12} />}>
        Free
      </Badge>
    );

  return (
    <Box component="section" aria-label={`Location ${cell.code}`} data-testid="location-panel">
      <Group justify="space-between" px="md" py="sm" style={{ borderBottom: '1px solid var(--panel-border)' }}>
        <Box>
          <Text className="eyebrow">Location</Text>
          <Text fz={22} fw={700} className="mono" lh={1.1}>
            {cell.code}
          </Text>
        </Box>
        {status}
      </Group>

      <Box p="md">
        {cell.kind === 'transfer' && (
          <Text size="sm" c="dimmed">
            Pallets enter and leave the warehouse here. A1 never stores a pallet: a load goes straight to a storage
            location, and an unload brings the pallet back here and out of stock.
          </Text>
        )}

        {cell.kind === 'storage' && !cell.occupied && (
          <Stack gap="md">
            <Text size="sm" c="dimmed">
              This storage location is empty.
            </Text>
            {canOperate && (
              <Button leftSection={<IconPlus size={16} />} onClick={() => onLoadHere(cell.code)}>
                Load a pallet into {cell.code}
              </Button>
            )}
          </Stack>
        )}

        {cell.occupied && (
          <Stack gap="md">
            {pallet.isPending && <Skeleton h={240} />}
            {pallet.isError && <ErrorState error={pallet.error} onRetry={() => pallet.refetch()} />}
            {pallet.data && (
              <Box data-testid="pallet-details">
                <Field label="Pallet number" mono>
                  {pallet.data.pallet_number}
                </Field>
                <Field label="Barcode" mono>
                  {pallet.data.barcode}
                </Field>
                <Field label="Item">{pallet.data.item_name}</Field>
                <Field label="Quantity">{pallet.data.quantity.toLocaleString('en-IN')}</Field>
                <Field label="Loaded">{formatDateTime(pallet.data.loaded_at)}</Field>
                <Field label="Loaded by">{pallet.data.loaded_by ?? '—'}</Field>
                <Field label="In storage">{formatAge(pallet.data.age_hours)}</Field>
              </Box>
            )}
            {canOperate && cell.pallet && (
              <Button
                color="red"
                variant="outline"
                leftSection={<IconPackageExport size={16} />}
                onClick={confirm.open}
              >
                Unload to A1
              </Button>
            )}
          </Stack>
        )}
      </Box>

      <Modal opened={confirmOpen} onClose={confirm.close} title={<Text fw={650}>Unload pallet?</Text>}>
        <Stack>
          <Text size="sm">
            The shuttle returns <b className="mono">{cell.pallet?.pallet_number}</b> from <b>{cell.code}</b> to A1 and the
            pallet leaves warehouse stock. This can't be undone.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={confirm.close} disabled={unload.isPending}>
              Cancel
            </Button>
            <Button color="red" onClick={doUnload} loading={unload.isPending}>
              Unload {cell.pallet?.pallet_number}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}

/** Phone layout: the same details in a bottom sheet. */
export function LocationSheet(props: Props & { onClose: () => void }) {
  const { onClose, ...rest } = props;
  return (
    <Drawer
      opened={props.cell !== null}
      onClose={onClose}
      position="bottom"
      size="auto"
      withCloseButton={false}
      padding={0}
      styles={{
        content: { height: 'auto', flex: '0 0 auto', width: '100%', borderTopLeftRadius: 14, borderTopRightRadius: 14, maxHeight: '85dvh' },
        body: { paddingBottom: 'env(safe-area-inset-bottom)' },
      }}
    >
      <Box mx="auto" mt={8} mb={2} w={36} h={4} style={{ borderRadius: 2, background: 'var(--panel-border)' }} />
      <LocationDetails {...rest} />
    </Drawer>
  );
}
