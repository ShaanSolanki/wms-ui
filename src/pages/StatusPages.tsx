import { Alert, Button, Center, Stack, Text, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { IconAlertTriangle, IconLock, IconMapOff } from '@tabler/icons-react';
import { Link } from 'react-router-dom';

import { ApiError } from '../api/client';

export function ForbiddenPage() {
  useDocumentTitle('No access · Warehouse');
  return (
    <Center py="xl">
      <Stack align="center" gap="xs" maw={420} ta="center">
        <IconLock size={48} stroke={1.5} aria-hidden />
        <Title order={2}>You don't have access to this page</Title>
        <Text c="dimmed">Your role can't open this page. Ask an admin if you need it.</Text>
        <Button component={Link} to="/map" variant="light">
          Back to the map
        </Button>
      </Stack>
    </Center>
  );
}

export function NotFoundPage() {
  useDocumentTitle('Not found · Warehouse');
  return (
    <Center py="xl">
      <Stack align="center" gap="xs">
        <IconMapOff size={48} stroke={1.5} aria-hidden />
        <Title order={2}>Page not found</Title>
        <Button component={Link} to="/map" variant="light">
          Back to the map
        </Button>
      </Stack>
    </Center>
  );
}

/** Inline error with a retry button, used by every data-loading view. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const message = error instanceof ApiError ? error.message : 'Something went wrong.';
  return (
    <Alert color="red" icon={<IconAlertTriangle />} title="Couldn't load data" role="alert">
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{message}</Text>
        <Button size="xs" variant="white" color="red" onClick={onRetry}>
          Retry
        </Button>
      </Stack>
    </Alert>
  );
}
