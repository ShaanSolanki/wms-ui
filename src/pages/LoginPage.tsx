import { Alert, Box, Button, Group, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { IconAlertCircle, IconInfoCircle } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/AppLayout';

// Decorative floor plan for the side panel: A1 transfer + a fixed mix of occupied/free slots.
const FLOOR = 'TOFOFOFOOFFOOFOFOOFFOFOOF';

function FloorIllustration() {
  return (
    <Box
      aria-hidden
      style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 44px)', gap: 8 }}
    >
      {FLOOR.split('').map((c, i) => (
        <Box
          key={i}
          h={44}
          style={{
            borderRadius: 6,
            border: `1px ${c === 'T' ? 'dashed' : 'solid'} rgba(255,255,255,${c === 'F' ? 0.18 : 0.35})`,
            background: c === 'O' ? 'rgba(255,255,255,0.16)' : c === 'T' ? 'rgba(255,255,255,0.08)' : 'transparent',
            boxShadow: c === 'O' ? 'inset 0 3px 0 rgba(255,255,255,0.55)' : undefined,
          }}
        />
      ))}
    </Box>
  );
}

export function LoginPage() {
  useDocumentTitle('Sign in · Warehouse');
  const { status, login, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/map';
  if (status === 'authenticated') return <Navigate to={from} replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError('Incorrect username or password, or the account is disabled.');
      else if (err instanceof ApiError && err.status === 429) setError('Too many attempts. Wait a minute and try again.');
      else setError(err instanceof ApiError ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Box mih="100dvh" style={{ display: 'flex', background: 'var(--app-bg)' }}>
      {/* Brand panel, desktop only */}
      <Box
        visibleFrom="md"
        p={48}
        style={{
          flex: '0 0 44%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'var(--mantine-color-blue-9)',
          color: 'white',
        }}
      >
        <Group gap={10}>
          <BrandMark size={32} />
          <Text fw={650}>Warehouse</Text>
        </Group>
        <Stack gap="xl">
          <FloorIllustration />
          <Box maw={380}>
            <Text fz={26} fw={650} lh={1.25}>
              One floor, 24 storage locations, every pallet accounted for.
            </Text>
            <Text mt="sm" c="rgba(255,255,255,0.7)" size="sm">
              Load and unload pallets, follow the shuttle and review occupancy history.
            </Text>
          </Box>
        </Stack>
        <Text size="xs" c="rgba(255,255,255,0.55)">
          Synthetic demo data
        </Text>
      </Box>

      {/* Form */}
      <Box style={{ flex: 1, display: 'grid', placeItems: 'center' }} p="lg">
        <Box w="100%" maw={360}>
          <form onSubmit={onSubmit} noValidate>
            <Stack gap="md">
              <Group gap={10} hiddenFrom="md">
                <BrandMark />
                <Text fw={650}>Warehouse</Text>
              </Group>
              <Box>
                <Title order={1} fz={24} fw={650}>
                  Sign in
                </Title>
                <Text c="dimmed" size="sm" mt={4}>
                  Use the account your administrator gave you.
                </Text>
              </Box>
              {notice && (
                <Alert color="yellow" icon={<IconInfoCircle />} variant="light">
                  {notice}
                </Alert>
              )}
              {error && (
                <Alert color="red" icon={<IconAlertCircle />} role="alert" variant="light">
                  {error}
                </Alert>
              )}
              <TextInput
                label="Username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.currentTarget.value)}
                autoFocus
                size="md"
              />
              <PasswordInput
                label="Password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                size="md"
              />
              <Button type="submit" loading={submitting} fullWidth size="md">
                Sign in
              </Button>
            </Stack>
          </form>
        </Box>
      </Box>
    </Box>
  );
}
