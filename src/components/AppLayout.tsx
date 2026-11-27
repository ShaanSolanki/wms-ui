import {
  ActionIcon,
  AppShell,
  Avatar,
  Box,
  Burger,
  Group,
  Menu,
  NavLink,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import {
  IconChartBar,
  IconDots,
  IconLayoutGrid,
  IconLogout,
  IconMoon,
  IconRobot,
  IconSun,
  IconUsers,
} from '@tabler/icons-react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';

import type { Role } from '../api/types';
import { useAuth } from '../auth/AuthContext';

const NAV: { to: string; label: string; icon: typeof IconLayoutGrid; roles: Role[] }[] = [
  { to: '/map', label: 'Warehouse map', icon: IconLayoutGrid, roles: ['admin', 'auditor', 'technician'] },
  { to: '/shuttle', label: 'Shuttle', icon: IconRobot, roles: ['admin', 'auditor', 'technician'] },
  { to: '/dashboard', label: 'Dashboard', icon: IconChartBar, roles: ['admin', 'auditor'] },
  { to: '/users', label: 'Users', icon: IconUsers, roles: ['admin'] },
];

/** "demo_technician" -> "DT", "ravi" -> "RA". */
function initials(username: string): string {
  const parts = username.split(/[_.\s-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : username.slice(0, 2);
  return letters.toUpperCase();
}

export const ROLE_COLOR: Record<Role, string> = { admin: 'grape', auditor: 'cyan', technician: 'orange' };
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', auditor: 'Auditor', technician: 'Technician' };

/** Small 2x2 mark: four storage slots, one filled. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect width="28" height="28" rx="6" fill="var(--mantine-color-blue-7)" />
      <rect x="6" y="6" width="7" height="7" rx="1.5" fill="#fff" />
      <rect x="15" y="6" width="7" height="7" rx="1.5" fill="#fff" fillOpacity=".35" />
      <rect x="6" y="15" width="7" height="7" rx="1.5" fill="#fff" fillOpacity=".35" />
      <rect x="15" y="15" width="7" height="7" rx="1.5" fill="#fff" fillOpacity=".35" />
    </svg>
  );
}

function Brand() {
  return (
    <Group gap={10} wrap="nowrap">
      <BrandMark />
      <Box>
        <Text fw={650} size="sm" lh={1.2}>
          Warehouse
        </Text>
        <Text size="xs" c="dimmed" lh={1.2}>
          Floor operations
        </Text>
      </Box>
    </Group>
  );
}

function ColorSchemeToggle() {
  const { setColorScheme } = useMantineColorScheme();
  const computed = useComputedColorScheme('light');
  const next = computed === 'dark' ? 'light' : 'dark';
  return (
    <Tooltip label={`Switch to ${next} mode`}>
      <ActionIcon variant="subtle" color="gray" aria-label={`Switch to ${next} mode`} onClick={() => setColorScheme(next)}>
        {computed === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
      </ActionIcon>
    </Tooltip>
  );
}

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const isDesktop = useMediaQuery('(min-width: 48em)');
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  if (!user) return null;

  const items = NAV.filter((item) => item.roles.includes(user.role));
  const signOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AppShell
      header={{ height: 56, collapsed: !!isDesktop }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding={{ base: 'md', sm: 'xl' }}
      styles={{
        header: { background: 'var(--panel-bg)', borderColor: 'var(--panel-border)' },
        navbar: { background: 'var(--panel-bg)', borderColor: 'var(--panel-border)' },
      }}
    >
      {/* The header only exists on small screens; on desktop the sidebar carries the brand. */}
      <AppShell.Header hiddenFrom="sm">
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} size="sm" aria-label="Toggle navigation" />
            <Brand />
          </Group>
          <ColorSchemeToggle />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar aria-label="Main navigation">
        <Stack h="100%" gap={0} justify="space-between">
          <Box>
            <Box px="md" py={14} visibleFrom="sm" style={{ borderBottom: '1px solid var(--panel-border)' }}>
              <Brand />
            </Box>
            <Stack gap={2} p="sm">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  component={Link}
                  to={item.to}
                  label={item.label}
                  leftSection={<item.icon size={18} stroke={1.6} />}
                  active={location.pathname.startsWith(item.to)}
                  onClick={close}
                  fw={500}
                  style={{ borderRadius: 'var(--mantine-radius-sm)' }}
                />
              ))}
            </Stack>
          </Box>

          <Group p="sm" gap="xs" wrap="nowrap" style={{ borderTop: '1px solid var(--panel-border)' }}>
            <Avatar color={ROLE_COLOR[user.role]} radius="sm" size={34}>
              {initials(user.username)}
            </Avatar>
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" fw={600} truncate>
                {user.username}
              </Text>
              <Text size="xs" c="dimmed" tt="capitalize" data-testid="role-badge">
                {user.role}
              </Text>
            </Box>
            <Box visibleFrom="sm">
              <ColorSchemeToggle />
            </Box>
            <Menu position="top-end" withinPortal>
              <Menu.Target>
                <UnstyledButton aria-label="User menu" data-testid="user-menu" p={4}>
                  <IconDots size={18} />
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Signed in as {user.username}</Menu.Label>
                <Menu.Item leftSection={<IconLogout size={16} />} onClick={signOut}>
                  Sign out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main>
        <Box maw={1280} mx="auto">
          <Outlet />
        </Box>
      </AppShell.Main>
    </AppShell>
  );
}
