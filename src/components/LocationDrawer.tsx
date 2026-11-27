import { Alert, Badge, Button, Drawer, Group, Modal, Skeleton, Stack, Table, Text } from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconAlertTriangle, IconArrowsExchange, IconCheck, IconPackageExport, IconPlus } from '@tabler/icons-react';

import { ApiError } from '../api/client';
import { usePallet, useUnloadPallet } from '../api/queries';
import type { Cell } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatAge, formatDateTime } from '../format';
import { ErrorState } from '../pages/StatusPages';

interface Props {
  cell: Cell | null;
  onClose: () => void;
  onLoadHere: (code: string) => void;
  onConflict: () => void;
}

/** Details of the selected location: side drawer on desktop, bottom sheet on mobile. */
export function LocationDrawer({ cell, onClose, onLoadHere, onConflict }: Props) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  const { can } = useAuth();
  const canOperate = can('technician', 'admin');
  const palletId = cell?.pallet?.id ?? null;
  const pallet = usePallet(palletId);
  const unload = useUnloadPallet();
  const [confirmOpen, confirm] = useDisclosure(false);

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
      onClose();
    } catch (err) {
      confirm.close();
      const message = err instanceof ApiError ? err.message : 'Unload failed.';
      notifications.show({ color: 'red', icon: <IconAlertTriangle size={18} />, title: 'Unload failed', message });
      if (err instanceof ApiError && err.status === 409) onConflict();
    }
  }

  const title = cell ? `Location ${cell.code}` : '';
  return (
    <>
      <Drawer
        opened={cell !== null}
        onClose={onClose}
        position={isMobile ? 'bottom' : 'right'}
        size={isMobile ? '65%' : 'md'}
        styles={isMobile ? { content: { borderTopLeftRadius: 16, borderTopRightRadius: 16 } } : undefined}
        title={<Text fw={700}>{title}</Text>}
        aria-label={title}
      >
        {cell?.kind === 'transfer' && (
          <Alert color="blue" icon={<IconArrowsExchange />} title="Transfer point">
            Pallets enter and leave the warehouse at A1. It never stores a pallet: loading places the pallet straight
            into a storage location, and unloading returns it here and removes it from stock.
          </Alert>
        )}

        {cell?.kind === 'storage' && !cell.occupied && (
          <Stack>
            <Group>
              <Badge color="green" leftSection={<IconCheck size={12} />}>
                Free
              </Badge>
              <Text size="sm">This storage location is empty.</Text>
            </Group>
            {canOperate && (
              <Button leftSection={<IconPlus size={16} />} onClick={() => onLoadHere(cell.code)}>
                Load a pallet into {cell.code}
              </Button>
            )}
          </Stack>
        )}

        {cell?.occupied && (
          <Stack>
            {pallet.isPending && <Skeleton h={220} />}
            {pallet.isError && <ErrorState error={pallet.error} onRetry={() => pallet.refetch()} />}
            {pallet.data && (
              <Table variant="vertical" layout="fixed" withTableBorder data-testid="pallet-details">
                <Table.Tbody>
                  <Table.Tr>
                    <Table.Th w={130}>Status</Table.Th>
                    <Table.Td>
                      <Badge color="red">Occupied</Badge>
                    </Table.Td>
                  </Table.Tr>
                  <Row label="Pallet number" value={pallet.data.pallet_number} />
                  <Row label="Barcode" value={pallet.data.barcode} />
                  <Row label="Item" value={pallet.data.item_name} />
                  <Row label="Quantity" value={pallet.data.quantity.toLocaleString('en-IN')} />
                  <Row label="Loaded at" value={formatDateTime(pallet.data.loaded_at)} />
                  <Row label="Loaded by" value={pallet.data.loaded_by ?? '—'} />
                  <Row label="In storage for" value={formatAge(pallet.data.age_hours)} />
                </Table.Tbody>
              </Table>
            )}
            {canOperate && cell.pallet && (
              <Button color="red" variant="light" leftSection={<IconPackageExport size={16} />} onClick={confirm.open}>
                Unload
              </Button>
            )}
          </Stack>
        )}
      </Drawer>

      <Modal opened={confirmOpen} onClose={confirm.close} title={<Text fw={700}>Unload pallet?</Text>} centered>
        <Stack>
          <Text>
            The shuttle will return <b>{cell?.pallet?.pallet_number}</b> from <b>{cell?.code}</b> to A1, and the pallet
            will leave warehouse stock.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={confirm.close} disabled={unload.isPending}>
              Cancel
            </Button>
            <Button color="red" onClick={doUnload} loading={unload.isPending}>
              Unload {cell?.pallet?.pallet_number}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Table.Tr>
      <Table.Th w={130}>{label}</Table.Th>
      <Table.Td style={{ wordBreak: 'break-word' }}>{value}</Table.Td>
    </Table.Tr>
  );
}
