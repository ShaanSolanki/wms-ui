import {
  Alert,
  Box,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  PasswordInput,
  ScrollArea,
  Select,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconAlertTriangle, IconCheck, IconDots, IconKey, IconUserCheck, IconUserOff, IconUserPlus } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';

import { ApiError } from '../api/client';
import { useUserMutations, useUsers } from '../api/queries';
import type { Role, User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { ROLE_COLOR } from '../components/AppLayout';
import { PageHeader } from '../components/PageHeader';
import { formatDateTime } from '../format';
import { ErrorState } from './StatusPages';

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'technician', label: 'Technician (load / unload)' },
  { value: 'auditor', label: 'Auditor (read-only + dashboard)' },
  { value: 'admin', label: 'Admin (everything)' },
];

const PASSWORD_HINT = 'At least 12 characters, not a common password, not only digits.';

function errorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong.';
  const first = Object.values(err.fields).flat()[0];
  return first ?? err.message;
}

function toastOk(message: string) {
  notifications.show({ color: 'green', icon: <IconCheck size={18} />, title: 'Done', message });
}

function toastError(err: unknown) {
  notifications.show({ color: 'red', icon: <IconAlertTriangle size={18} />, title: 'Not saved', message: errorMessage(err) });
}

type Dialog =
  | { kind: 'create' }
  | { kind: 'role'; user: User }
  | { kind: 'password'; user: User }
  | { kind: 'active'; user: User }
  | null;

export function UsersPage() {
  useDocumentTitle('Users · Warehouse');
  const { user: me } = useAuth();
  const users = useUsers();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);

  return (
    <Stack gap="md">
      <PageHeader
        title="Users"
        description="Create accounts, assign roles and remove access."
        actions={
          <Button leftSection={<IconUserPlus size={16} />} onClick={() => setDialog({ kind: 'create' })}>
            New user
          </Button>
        }
      />

      {users.isPending && <Skeleton h={240} />}
      {users.isError && <ErrorState error={users.error} onRetry={() => users.refetch()} />}
      {users.data && (
        <Box className="panel">
          <ScrollArea type="auto">
            <Table miw={560} verticalSpacing="sm" highlightOnHover data-testid="users-table">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Username</Table.Th>
                  <Table.Th>Role</Table.Th>
                  <Table.Th>Access</Table.Th>
                  <Table.Th>Last login</Table.Th>
                  <Table.Th aria-label="Actions" />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {users.data.map((u) => (
                  <Table.Tr key={u.id} data-testid={`user-row-${u.username}`}>
                    <Table.Td fw={600}>
                      {u.username}
                      {u.id === me?.id && (
                        <Text span c="dimmed" size="xs">
                          {' '}
                          (you)
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Badge color={ROLE_COLOR[u.role]} variant="light" tt="capitalize">
                        {u.role}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {u.is_active ? (
                        <Badge color="green" variant="outline" leftSection={<IconUserCheck size={12} />}>
                          Active
                        </Badge>
                      ) : (
                        <Badge color="gray" variant="outline" leftSection={<IconUserOff size={12} />}>
                          Removed
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{u.last_login ? formatDateTime(u.last_login) : 'Never'}</Text>
                    </Table.Td>
                    <Table.Td ta="right">
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <Button variant="subtle" size="xs" aria-label={`Actions for ${u.username}`} rightSection={<IconDots size={14} />}>
                            Manage
                          </Button>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item onClick={() => setDialog({ kind: 'role', user: u })} disabled={u.id === me?.id}>
                            Change role
                          </Menu.Item>
                          <Menu.Item leftSection={<IconKey size={14} />} onClick={() => setDialog({ kind: 'password', user: u })}>
                            Reset password
                          </Menu.Item>
                          <Menu.Divider />
                          <Menu.Item
                            color={u.is_active ? 'red' : 'green'}
                            leftSection={u.is_active ? <IconUserOff size={14} /> : <IconUserCheck size={14} />}
                            onClick={() => setDialog({ kind: 'active', user: u })}
                            disabled={u.id === me?.id}
                          >
                            {u.is_active ? 'Remove access' : 'Restore access'}
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Box>
      )}
      <Text size="xs" c="dimmed">
        Removing access deactivates the account: the person can no longer sign in, existing sessions stop working,
        and their past activity keeps its attribution. You cannot remove your own admin access, and at least one active
        admin must remain.
      </Text>

      <CreateUserModal opened={dialog?.kind === 'create'} onClose={close} />
      {dialog?.kind === 'role' && <ChangeRoleModal user={dialog.user} onClose={close} />}
      {dialog?.kind === 'password' && <ResetPasswordModal user={dialog.user} onClose={close} />}
      {dialog?.kind === 'active' && <ToggleActiveModal user={dialog.user} onClose={close} />}
    </Stack>
  );
}

function CreateUserModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { create } = useUserMutations();
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('technician');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!username.trim()) local.username = 'Username is required';
    if (password.length < 12) local.password = 'At least 12 characters';
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      const user = await create.mutateAsync({ username: username.trim(), role, password });
      toastOk(`User ${user.username} created as ${user.role}`);
      setUsername('');
      setPassword('');
      setRole('technician');
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, v[0] ?? ''])));
      } else toastError(err);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={700}>New user</Text>}>
      <form onSubmit={submit} noValidate aria-label="New user form">
        <Stack>
          <TextInput label="Username" value={username} onChange={(e) => setUsername(e.currentTarget.value)} error={errors.username} withAsterisk autoComplete="off" />
          <Select label="Role" data={ROLE_OPTIONS} value={role} onChange={(v) => setRole((v as Role) ?? 'technician')} allowDeselect={false} error={errors.role} comboboxProps={{ withinPortal: true }} />
          <PasswordInput
            label="Temporary password"
            description={PASSWORD_HINT}
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            error={errors.password}
            withAsterisk
            autoComplete="new-password"
          />
          {errors.non_field_errors && <Alert color="red">{errors.non_field_errors}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Create user
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function ChangeRoleModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { update } = useUserMutations();
  const [role, setRole] = useState<Role>(user.role);
  async function save() {
    try {
      await update.mutateAsync({ id: user.id, role });
      toastOk(`${user.username} is now ${role}`);
      onClose();
    } catch (err) {
      toastError(err);
    }
  }
  return (
    <Modal opened onClose={onClose} title={<Text fw={700}>Change role for {user.username}</Text>}>
      <Stack>
        <Select label="Role" data={ROLE_OPTIONS} value={role} onChange={(v) => setRole((v as Role) ?? user.role)} allowDeselect={false} comboboxProps={{ withinPortal: true }} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={update.isPending} disabled={role === user.role}>
            Save role
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { resetPassword } = useUserMutations();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (password.length < 12) {
      setError('At least 12 characters');
      return;
    }
    try {
      await resetPassword.mutateAsync({ id: user.id, password });
      toastOk(`Password reset for ${user.username}. Their other sessions were signed out.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Modal opened onClose={onClose} title={<Text fw={700}>Reset password for {user.username}</Text>}>
      <form onSubmit={save} noValidate aria-label="Reset password form">
        <Stack>
          <PasswordInput label="New password" description={PASSWORD_HINT} value={password} onChange={(e) => setPassword(e.currentTarget.value)} error={error} autoComplete="new-password" withAsterisk />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={resetPassword.isPending}>
              Reset password
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function ToggleActiveModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { update } = useUserMutations();
  const removing = user.is_active;
  async function save() {
    try {
      await update.mutateAsync({ id: user.id, is_active: !removing });
      toastOk(removing ? `${user.username} can no longer sign in` : `${user.username} can sign in again`);
      onClose();
    } catch (err) {
      toastError(err);
    }
  }
  return (
    <Modal opened onClose={onClose} title={<Text fw={700}>{removing ? 'Remove access?' : 'Restore access?'}</Text>} centered>
      <Stack>
        <Text>
          {removing
            ? `${user.username} will be signed out and won't be able to sign in. Their history is kept.`
            : `${user.username} will be able to sign in again with their current password.`}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button color={removing ? 'red' : 'green'} onClick={save} loading={update.isPending}>
            {removing ? `Remove ${user.username}` : `Restore ${user.username}`}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
