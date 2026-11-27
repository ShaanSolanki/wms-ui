import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Group, Modal, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconAlertTriangle, IconCheck } from '@tabler/icons-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '../api/client';
import { useLoadPallet } from '../api/queries';
import type { Cell } from '../api/types';
import { newIdempotencyKey } from '../format';

// Mirrors wms-api/warehouse/serializers.py. The server re-checks everything.
export const loadSchema = z.object({
  pallet_number: z
    .string()
    .trim()
    .min(1, 'Pallet number is required')
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9-]{3,20}$/, 'Use 3-20 letters, digits or dashes, e.g. PLT-104')),
  barcode: z
    .string()
    .trim()
    .min(1, 'Barcode is required')
    .regex(/^[0-9A-Za-z-]{6,32}$/, 'Use 6-32 letters, digits or dashes'),
  item_name: z.string().trim().min(1, 'Item name is required').max(100, 'At most 100 characters'),
  quantity: z
    .string()
    .trim()
    .min(1, 'Quantity is required')
    .regex(/^\d+$/, 'Enter a whole number')
    .transform(Number)
    .pipe(z.number().min(1, 'At least 1').max(100000, 'At most 100,000')),
  location: z.string().min(1, 'Choose a destination'),
});

type FormInput = z.input<typeof loadSchema>;
type FormOutput = z.output<typeof loadSchema>;

const EMPTY: FormInput = { pallet_number: '', barcode: '', item_name: '', quantity: '', location: '' };

interface Props {
  opened: boolean;
  onClose: () => void;
  cells: Cell[];
  initialLocation: string | null;
  onLoaded: (code: string) => void;
  onConflict: () => void;
}

export function LoadModal({ opened, onClose, cells, initialLocation, onLoaded, onConflict }: Props) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  const load = useLoadPallet();
  const [formError, setFormError] = useState<string | null>(null);
  // New key each time the dialog opens: retries of THIS submission are deduplicated by the API.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);

  const freeLocations = useMemo(
    () => cells.filter((c) => c.kind === 'storage' && !c.occupied).map((c) => ({ value: c.code, label: c.code })),
    [cells],
  );

  const form = useForm<FormInput, unknown, FormOutput>({ resolver: zodResolver(loadSchema), defaultValues: EMPTY });

  useEffect(() => {
    if (opened) {
      form.reset({ ...EMPTY, location: initialLocation ?? '' });
      setFormError(null);
      setIdempotencyKey(newIdempotencyKey());
    }
  }, [opened, initialLocation]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const pallet = await load.mutateAsync({ input: values, idempotencyKey });
      notifications.show({
        color: 'green',
        icon: <IconCheck size={18} />,
        title: 'Pallet stored',
        message: `${pallet.pallet_number} stored in ${pallet.location}`,
      });
      onLoaded(pallet.location ?? values.location);
      onClose();
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setFormError('Something went wrong. Please try again.');
        return;
      }
      // Map server field errors onto the inputs.
      for (const [field, messages] of Object.entries(err.fields)) {
        if (field in EMPTY) form.setError(field as keyof FormInput, { message: messages[0] });
      }
      if (err.status === 409) {
        onConflict();
        setIdempotencyKey(newIdempotencyKey()); // the next attempt is a new operation
        form.setValue('location', '');
      }
      if (Object.keys(err.fields).length === 0) setFormError(err.message);
      notifications.show({ color: 'red', icon: <IconAlertTriangle size={18} />, title: 'Load failed', message: err.message });
    }
  });

  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Load pallet</Text>} fullScreen={isMobile} size="lg">
      <form onSubmit={onSubmit} noValidate aria-label="Load pallet form">
        <Stack>
          <Text size="sm" c="dimmed">
            The pallet is built at transfer point A1, then the shuttle moves it to the chosen storage location.
          </Text>
          {formError && (
            <Alert color="red" icon={<IconAlertTriangle />} role="alert">
              {formError}
            </Alert>
          )}
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              label="Pallet number"
              placeholder="PLT-104"
              withAsterisk
              {...form.register('pallet_number')}
              error={form.formState.errors.pallet_number?.message}
            />
            <TextInput
              label="Barcode"
              placeholder="8901234567890"
              withAsterisk
              {...form.register('barcode')}
              error={form.formState.errors.barcode?.message}
            />
            <TextInput
              label="Item / product name"
              placeholder="Steel bolts M8"
              withAsterisk
              {...form.register('item_name')}
              error={form.formState.errors.item_name?.message}
            />
            <TextInput
              label="Quantity"
              placeholder="40"
              inputMode="numeric"
              withAsterisk
              {...form.register('quantity')}
              error={form.formState.errors.quantity?.message}
            />
          </SimpleGrid>
          <Controller
            control={form.control}
            name="location"
            render={({ field, fieldState }) => (
              <Select
                label="Destination storage location"
                placeholder={freeLocations.length ? 'Choose a free location' : 'No free locations'}
                data={freeLocations}
                value={field.value || null}
                onChange={(value) => field.onChange(value ?? '')}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                searchable
                withAsterisk
                nothingFoundMessage="No free location matches"
                comboboxProps={{ withinPortal: true }}
                description="Only free storage locations are listed. A1 is the transfer point."
              />
            )}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} disabled={load.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={load.isPending} disabled={freeLocations.length === 0}>
              Load pallet
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
