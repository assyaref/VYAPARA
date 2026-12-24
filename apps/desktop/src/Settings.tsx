import React, { useState, useEffect, useCallback } from 'react';
import useAuth from './authStore';
import SuperadminDataManager from './SuperadminDataManager';
import PasswordVisibilityToggle from './PasswordVisibilityToggle';

const vyapara = (window as any).vyapara;

type Setting = { key: string; value: string; updatedAt: string };
type AdminUser = { id: string; name: string; email: string; roleId: string | null; roleName: string | null; mustChangePassword: boolean; isActive: boolean; createdAt: string; updatedAt: string };
type UserEditForm = { name: string; email: string; roleId: string; isActive: boolean };
type Role = { id: string; name: string; description: string | null; createdAt: string };
type Permission = { id: string; name: string; description: string | null };
const permissionGroupLabels: Record<string, string> = {
  database: 'Database',
  customer: 'Pelanggan',
  finance: 'Keuangan',
  inventory: 'Persediaan',
  product: 'Produk',
  procurement: 'Pembelian',
  reports: 'Laporan',
  settings: 'Pengaturan',
  supplier: 'Pemasok',
  transaction: 'Transaksi',
};

const Settings: React.FC = () => {
  const { isAuthenticated, user, checkSession } = useAuth();
  const userPermissions = user?.permissions ?? [];
  const canWrite = userPermissions.includes('settings:write');
  const isSuperadmin = (user as any)?.role === 'superadmin';

  const [tab, setTab] = useState<'settings' | 'users' | 'roles' | 'permissions' | 'backup' | 'printer' | 'audit' | 'superadmin'>('settings');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditFilter, setAuditFilter] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [printerName, setPrinterName] = useState('');
  const [printerPaperWidth, setPrinterPaperWidth] = useState<'58mm' | '80mm'>('80mm');
  const [printerSilent, setPrinterSilent] = useState(false);
  const [printerList, setPrinterList] = useState<string[]>([]);
  const [printerStatus, setPrinterStatus] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ type: 'ok' | 'err' | 'info'; message: string } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<{ phase: string; currentVersion: string; latestVersion?: string; message?: string; downloadPercent?: number } | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);

  useEffect(() => {
    const off = vyapara?.onUpdateStatus?.((s: any) => setUpdateStatus(s));
    return () => { if (typeof off === 'function') off(); };
  }, []);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [rolePermissions, setRolePermissions] = useState<string[]>([]);
  const [rolePermissionsLoading, setRolePermissionsLoading] = useState(false);
  const [rolePermissionsSaving, setRolePermissionsSaving] = useState(false);
  const [roleStatus, setRoleStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settingKey, setSettingKey] = useState('');
  const [settingValue, setSettingValue] = useState('');
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', roleId: '' });
  const [userPasswordVisible, setUserPasswordVisible] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userEditForm, setUserEditForm] = useState<UserEditForm>({ name: '', email: '', roleId: '', isActive: true });
  const [userBusy, setUserBusy] = useState(false);
  const [userStatus, setUserStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [roleForm, setRoleForm] = useState({ name: '', description: '' });

  const loadSettings = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const result = await vyapara.settingsList({ token: '' });
      if (result.ok) {
        setSettings(result.data);
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memuat pengaturan');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const loadUsers = useCallback(async () => {
    if (!canWrite) return;
    const result = await vyapara.usersGetAll({ token: '', limit: 500 });
    if (result.ok) setUsers(result.data);
    else setError(result.error.message);
  }, [canWrite]);

  const loadRoles = useCallback(async () => {
    if (!canWrite) return;
    const result = await vyapara.rolesGetAll({ token: '', limit: 500 });
    if (result.ok) setRoles(result.data);
    else setError(result.error.message);
  }, [canWrite]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await vyapara.auditList({ token: '', limit: 300 });
      if (res?.ok) setAuditLogs(Array.isArray(res.data) ? res.data : []);
    } finally {
      setAuditLoading(false);
    }
  }, []);

  const loadPermissions = useCallback(async () => {
    if (!canWrite) return;
    const result = await vyapara.permissionsGetAll({ token: '' });
    if (result.ok) setPermissions(result.data);
    else setError(result.error.message);
  }, [canWrite]);

  useEffect(() => {
    loadSettings();
    loadUsers();
    loadRoles();
    loadPermissions();
    loadAuditLogs();
    vyapara?.getAppInfo?.().then((info: any) => {
      if (info?.version) setUpdateStatus((prev) => prev ?? { phase: 'idle', currentVersion: info.version });
    });
    vyapara?.updateGetStatus?.().then((res: any) => {
      if (res?.ok && res.data) setUpdateStatus(res.data);
    });
  }, [loadSettings, loadUsers, loadRoles, loadPermissions, loadAuditLogs]);

  useEffect(() => {
    if (roles.length === 0) {
      setSelectedRoleId('');
      return;
    }
    if (!roles.some((role) => role.id === selectedRoleId)) {
      setSelectedRoleId(roles.find((role) => role.name !== 'superadmin')?.id ?? roles[0]!.id);
    }
  }, [roles, selectedRoleId]);

  useEffect(() => {
    if (!selectedRoleId) {
      setRolePermissions([]);
      return;
    }
    let active = true;
    setRolePermissionsLoading(true);
    setRoleStatus(null);
    void vyapara.rolesGetPermissions({ token: '', id: selectedRoleId })
      .then((result: any) => {
        if (!active) return;
        if (result?.ok && Array.isArray(result.data)) {
          setRolePermissions(result.data);
        } else {
          setRoleStatus({ type: 'err', message: result?.error?.message ?? 'Gagal memuat izin peran' });
        }
      })
      .catch((err: unknown) => {
        if (active) setRoleStatus({ type: 'err', message: err instanceof Error ? err.message : 'Gagal memuat izin peran' });
      })
      .finally(() => {
        if (active) setRolePermissionsLoading(false);
      });
    return () => { active = false; };
  }, [selectedRoleId]);

  useEffect(() => {
    vyapara?.getPrinterConfig?.({ token: '' }).then((res: any) => {
      if (res?.ok && res.data) {
        setPrinterName(res.data.printerName ?? '');
        setPrinterPaperWidth(res.data.paperWidth ?? '80mm');
        setPrinterSilent(!!res.data.silent);
      }
    }).catch(() => {});
    vyapara?.listPrinters?.({ token: '' }).then((res: any) => {
      if (res?.ok && Array.isArray(res.data)) setPrinterList(res.data);
    }).catch(() => {});
  }, []);


  const handleUpsertSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const result = await vyapara.settingsUpsert({ token: '', key: settingKey, value: settingValue });
      if (result.ok) {
        setSettingKey('');
        setSettingValue('');
        await loadSettings();
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan pengaturan');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUserStatus(null);
    setUserBusy(true);
    try {
      const result = await vyapara.usersCreate({
        token: '',
        name: userForm.name,
        email: userForm.email,
        password: userForm.password,
        roleId: userForm.roleId,
      });
      if (!result?.ok) {
        const message = result?.error?.message ?? 'Gagal membuat pengguna';
        setUserStatus({ type: 'err', message });
        setError(message);
        return;
      }
      setUserForm({ name: '', email: '', password: '', roleId: '' });
      setUserPasswordVisible(false);
      setUserStatus({ type: 'ok', message: 'Pengguna berhasil dibuat.' });
      await loadUsers();
    } catch (err: any) {
      const message = err?.message || 'Gagal membuat pengguna';
      setUserStatus({ type: 'err', message });
      setError(message);
    } finally {
      setUserBusy(false);
    }
  };

  const startEditUser = (target: AdminUser) => {
    setError(null);
    setUserStatus(null);
    setEditingUserId(target.id);
    setUserEditForm({ name: target.name, email: target.email, roleId: target.roleId ?? '', isActive: target.isActive });
  };

  const cancelEditUser = () => {
    setEditingUserId(null);
    setUserEditForm({ name: '', email: '', roleId: '', isActive: true });
    setUserStatus(null);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    setError(null);
    setUserStatus(null);
    setUserBusy(true);
    try {
      const result = await vyapara.usersUpdate({
        token: '',
        id: editingUserId,
        name: userEditForm.name,
        email: userEditForm.email,
        roleId: userEditForm.roleId,
        isActive: userEditForm.isActive,
      });
      if (!result?.ok) {
        const message = result?.error?.message ?? 'Gagal memperbarui pengguna';
        setUserStatus({ type: 'err', message });
        setError(message);
        return;
      }
      cancelEditUser();
      setUserStatus({ type: 'ok', message: 'Pengguna berhasil diperbarui.' });
      await loadUsers();
      if (editingUserId === user?.id) await checkSession();
    } catch (err: any) {
      const message = err?.message || 'Gagal memperbarui pengguna';
      setUserStatus({ type: 'err', message });
      setError(message);
    } finally {
      setUserBusy(false);
    }
  };

  const handleDeactivateUser = async (target: AdminUser) => {
    setError(null);
    setUserStatus(null);
    if (target.id === user?.id) {
      setUserStatus({ type: 'err', message: 'Tidak dapat menonaktifkan akun sendiri.' });
      return;
    }
    if (!window.confirm(`Nonaktifkan pengguna "${target.name}"? Akun ini tidak dapat masuk sampai diaktifkan kembali.`)) {
      return;
    }
    setUserBusy(true);
    try {
      const result = await vyapara.usersDeactivate({ token: '', id: target.id });
      if (!result?.ok) {
        const message = result?.error?.message ?? 'Gagal menonaktifkan pengguna';
        setUserStatus({ type: 'err', message });
        setError(message);
        return;
      }
      if (editingUserId === target.id) cancelEditUser();
      setUserStatus({ type: 'ok', message: `Pengguna ${target.name} dinonaktifkan.` });
      await loadUsers();
    } catch (err: any) {
      const message = err?.message || 'Gagal menonaktifkan pengguna';
      setUserStatus({ type: 'err', message });
      setError(message);
    } finally {
      setUserBusy(false);
    }
  };

  const handleActivateUser = async (target: AdminUser) => {
    setError(null);
    setUserStatus(null);
    setUserBusy(true);
    try {
      const result = await vyapara.usersUpdate({ token: '', id: target.id, isActive: true });
      if (!result?.ok) {
        const message = result?.error?.message ?? 'Gagal mengaktifkan pengguna';
        setUserStatus({ type: 'err', message });
        setError(message);
        return;
      }
      setUserStatus({ type: 'ok', message: `Pengguna ${target.name} diaktifkan kembali.` });
      await loadUsers();
    } catch (err: any) {
      const message = err?.message || 'Gagal mengaktifkan pengguna';
      setUserStatus({ type: 'err', message });
      setError(message);
    } finally {
      setUserBusy(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const result = await vyapara.rolesCreate({
        token: '',
        name: roleForm.name,
        description: roleForm.description || undefined,
      });
      if (result.ok) {
        setRoleForm({ name: '', description: '' });
        if (result.data?.id) setSelectedRoleId(result.data.id);
        await loadRoles();
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal membuat peran');
    }
  };

  const handleSaveRolePermissions = async () => {
    if (!selectedRoleId) return;
    setRolePermissionsSaving(true);
    setRoleStatus(null);
    try {
      const result = await vyapara.rolesSetPermissions({
        token: '',
        roleId: selectedRoleId,
        permissions: rolePermissions,
      });
      if (!result?.ok) {
        setRoleStatus({ type: 'err', message: result?.error?.message ?? 'Gagal menyimpan izin peran' });
        return;
      }
      setRolePermissions(Array.isArray(result.data) ? result.data : rolePermissions);
      setRoleStatus({ type: 'ok', message: 'Izin peran berhasil disimpan.' });
      if (roles.find((role) => role.id === selectedRoleId)?.name === user?.role) {
        await checkSession();
      }
    } catch (err: unknown) {
      setRoleStatus({ type: 'err', message: err instanceof Error ? err.message : 'Gagal menyimpan izin peran' });
    } finally {
      setRolePermissionsSaving(false);
    }
  };

  const checkUpdate = async () => {
    setUpdateBusy(true);
    try {
      const res = await vyapara.updateCheck();
      if (res?.ok && res.data) setUpdateStatus(res.data);
    } finally {
      setUpdateBusy(false);
    }
  };

  const downloadUpdate = async () => {
    setUpdateBusy(true);
    try {
      const res = await vyapara.updateDownload();
      if (res?.ok && res.data) setUpdateStatus(res.data);
    } finally {
      setUpdateBusy(false);
    }
  };

  const installUpdate = async () => {
    setUpdateBusy(true);
    try {
      await vyapara.updateInstall();
    } finally {
      setUpdateBusy(false);
    }
  };

  const savePrinter = async () => {
    setPrinterStatus(null);
    try {
      const res = await vyapara.setPrinterConfig({ token: '', printerName: printerName.trim(), paperWidth: printerPaperWidth, silent: printerSilent });
      setPrinterStatus(res?.ok ? 'Pengaturan printer tersimpan.' : (res?.error?.message ?? 'Gagal menyimpan'));
    } catch (err: any) {
      setPrinterStatus(err.message || 'Gagal menyimpan');
    }
  };

  const testPrint = async () => {
    setPrinterStatus(null);
    try {
      const res = await vyapara.printReceipt({
        token: '',
        payload: {
          storeName: 'PARKER GRAFIKA', tagline: 'TEST PRINT', footer: 'Test print berhasil',
          transactionNumber: 'TEST-001',
          date: new Date().toLocaleString('id-ID'),
          cashier: user?.name ?? 'Admin',
          customerName: null,
          items: [{ name: 'TEST ITEM', qty: 1, unitPrice: 10000, subtotal: 10000 }],
          subtotal: 10000, discount: 0, total: 10000,
          payments: [{ method: 'Tunai', amount: 10000 }],
          change: 0,
        },
      });
      setPrinterStatus(res?.ok ? 'Test print terkirim.' : (res?.error?.message ?? 'Gagal test print'));
    } catch (err: any) {
      setPrinterStatus(err.message || 'Gagal test print');
    }
  };

  const handleBackup = async () => {
    setBackupBusy(true);
    setBackupStatus(null);
    setError(null);
    try {
      const pick = await vyapara.pickBackupSavePath({ token: '', defaultName: `vyapara-backup-${new Date().toISOString().slice(0, 10)}.vyapara-backup` });
      if (!pick?.ok || !pick.data?.path) {
        setBackupStatus({ type: 'info', message: 'Backup dibatalkan.' });
        return;
      }
      const res = await vyapara.backupDatabase({ token: '', backupPath: pick.data.path });
      if (res?.ok) {
        setBackupStatus({ type: 'ok', message: `Backup berhasil disimpan di:\n${pick.data.path}` });
      } else {
        setBackupStatus({ type: 'err', message: res?.error?.message ?? 'Backup gagal' });
      }
    } catch (err: any) {
      setBackupStatus({ type: 'err', message: err.message || 'Backup gagal' });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestore = async () => {
    setRestoreBusy(true);
    setBackupStatus(null);
    setError(null);
    try {
      const pick = await vyapara.pickRestoreFile({ token: '' });
      if (!pick?.ok || !pick.data?.path) {
        setBackupStatus({ type: 'info', message: 'Restore dibatalkan.' });
        return;
      }
      const ok = window.confirm(
        `Anda yakin ingin mengganti seluruh database dengan file backup ini?\n\n${pick.data.path}\n\nData saat ini akan digantikan. Cadangan otomatis disimpan dengan nama .pre-restore di lokasi asli sebelum diganti.`,
      );
      if (!ok) {
        setBackupStatus({ type: 'info', message: 'Restore dibatalkan.' });
        return;
      }
      const res = await vyapara.restoreDatabase({ token: '', backupPath: pick.data.path });
      if (res?.ok) {
        setBackupStatus({ type: 'ok', message: 'Restore berhasil. Aplikasi akan dimuat ulang.' });
        window.setTimeout(() => window.location.reload(), 1500);
      } else {
        setBackupStatus({ type: 'err', message: res?.error?.message ?? 'Restore gagal' });
      }
    } catch (err: any) {
      setBackupStatus({ type: 'err', message: err.message || 'Restore gagal' });
    } finally {
      setRestoreBusy(false);
    }
  };

  const selectedRole = roles.find((role) => role.id === selectedRoleId);
  const activeSuperadminCount = users.filter((row) => row.roleName === 'superadmin' && row.isActive).length;
  const canEditSelectedRole = Boolean(
    selectedRole &&
    selectedRole.name !== 'superadmin' &&
    (selectedRole.name !== 'admin' || isSuperadmin),
  );
  const groupedPermissions = permissions.reduce<Record<string, Permission[]>>((groups, permission) => {
    const group = permission.name.split(':')[0] ?? 'other';
    (groups[group] ??= []).push(permission);
    return groups;
  }, {});

  return (
    <div className="min-h-screen bg-vyapara-surface text-vyapara-text font-inter">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-vyapara-navy mb-2">Pengaturan & Administrasi</h1>
          <p className="text-vyapara-secondary">Profil toko, pengguna, peran, dan izin akses</p>
        </div>
      </header>

      {error && (
        <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-vyapara-border overflow-hidden">
        <div className="p-4 border-b border-vyapara-border flex flex-wrap gap-2">
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              tab === 'settings' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
            }`}
          >
            Pengaturan Aplikasi
          </button>
          <button
            onClick={() => { setTab('audit'); void loadAuditLogs(); }}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              tab === 'audit' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
            }`}
          >
            Audit Log
          </button>
          {canWrite && (
            <button
              onClick={() => setTab('printer')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === 'printer' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
              }`}
            >
              Printer
            </button>
          )}
          {canWrite && (
            <button
              onClick={() => setTab('backup')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === 'backup' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
              }`}
            >
              Backup &amp; Restore
            </button>
          )}
          {canWrite && (
            <button
              onClick={() => setTab('users')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === 'users' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
              }`}
            >
              Pengguna
            </button>
          )}
          {canWrite && (
            <button
              onClick={() => setTab('roles')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === 'roles' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
              }`}
            >
              Peran
            </button>
          )}
          {canWrite && (
            <button
              onClick={() => setTab('permissions')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === 'permissions' ? 'bg-vyapara-blue text-white' : 'text-vyapara-text hover:bg-vyapara-surface'
              }`}
            >
              Izin Akses
            </button>
          )}
          {isSuperadmin && (
            <button
              onClick={() => setTab('superadmin')}
              className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors ${
                tab === 'superadmin' ? 'bg-amber-500 text-white' : 'text-amber-700 hover:bg-amber-50'
              }`}
            >
              Superadmin · Full CRUD
            </button>
          )}
        </div>

        <div className="p-6">
          {tab === 'superadmin' && isSuperadmin && <SuperadminDataManager />}

          {tab === 'settings' && (
            <div className="max-w-lg">
              <div className="mb-6 p-4 rounded-xl border border-vyapara-border bg-vyapara-light-blue/40">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-vyapara-navy">Pembaruan Aplikasi</h3>
                    <p className="text-xs text-vyapara-secondary mt-0.5">Versi terpasang: <strong>{updateStatus?.currentVersion ?? '…'}</strong>{updateStatus?.latestVersion ? <> • tersedia: <strong>{updateStatus.latestVersion}</strong></> : null}</p>
                  </div>
                  {(updateStatus?.phase === 'available') && <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-amber-100 text-amber-800">Baru</span>}
                  {(updateStatus?.phase === 'downloaded') && <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-emerald-100 text-emerald-800">Siap pasang</span>}
                </div>
                {updateStatus?.message && <p className="text-xs mt-2 text-amber-800">{updateStatus.message}</p>}
                {updateStatus?.phase === 'downloading' && (
                  <div className="mt-3">
                    <div className="h-2 rounded bg-vyapara-border overflow-hidden"><div className="h-full bg-vyapara-blue transition-all" style={{ width: `${updateStatus.downloadPercent ?? 0}%` }} /></div>
                    <p className="text-[11px] text-vyapara-secondary mt-1">Mengunduh… {updateStatus.downloadPercent ?? 0}%</p>
                  </div>
                )}
                <div className="flex gap-2 mt-3">
                  {(updateStatus?.phase === 'available' || updateStatus?.phase === 'error') && (
                    <button onClick={downloadUpdate} disabled={updateBusy} className="px-4 py-2 text-xs font-bold bg-vyapara-navy text-white rounded-lg hover:bg-vyapara-blue disabled:opacity-60">Unduh &amp; Pasang</button>
                  )}
                  {updateStatus?.phase === 'downloaded' && (
                    <button onClick={installUpdate} disabled={updateBusy} className="px-4 py-2 text-xs font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60">Restart &amp; Pasang</button>
                  )}
                  <button onClick={checkUpdate} disabled={updateBusy} className="px-4 py-2 text-xs font-semibold border border-vyapara-border rounded-lg text-vyapara-secondary hover:bg-vyapara-surface disabled:opacity-60">{updateBusy ? 'Memeriksa…' : 'Periksa Pembaruan'}</button>
                </div>
              </div>

              <h3 className="text-lg font-bold text-vyapara-navy mb-4">Konfigurasi Aplikasi</h3>
              <form onSubmit={handleUpsertSetting} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-vyapara-secondary mb-1">Kunci Pengaturan *</label>
                  <input
                    type="text"
                    value={settingKey}
                    onChange={(e) => setSettingKey(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                    placeholder="store_name, tax_rate_bps, receipt_footer, dll"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-vyapara-secondary mb-1">Nilai *</label>
                  <input
                    type="text"
                    value={settingValue}
                    onChange={(e) => setSettingValue(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg font-medium transition-colors"
                >
                  Simpan Pengaturan
                </button>
              </form>

              <div className="mt-8">
                <h4 className="text-sm font-medium text-vyapara-secondary mb-2">Pengaturan Saat Ini</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-vyapara-surface border-b border-vyapara-border">
                      <tr>
                        <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Kunci</th>
                        <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nilai</th>
                        <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Diperbarui</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vyapara-border">
                      {settings.map((s) => (
                        <tr key={s.key}>
                          <td className="px-6 py-4 text-sm font-mono">{s.key}</td>
                          <td className="px-6 py-4 text-sm">{s.value}</td>
                          <td className="px-6 py-4 text-sm text-vyapara-secondary">{s.updatedAt}</td>
                        </tr>
                      ))}
                      {settings.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-8 text-center text-vyapara-secondary">
                            Belum ada pengaturan
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-vyapara-navy">Audit Log</h3>
                  <p className="text-sm text-vyapara-secondary">Jejak aksi penting: restore database, penghapusan akun, reset pabrik</p>
                </div>
                <button onClick={loadAuditLogs} className="px-4 py-2 text-sm font-semibold border border-vyapara-border rounded-lg hover:bg-vyapara-surface">Muat Ulang</button>
              </div>
              <input
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter aksi/pengguna/entitas…"
                className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none"
              />
              {auditLoading ? (
                <div className="p-8 text-center text-vyapara-secondary">Memuat…</div>
              ) : (
                <div className="overflow-x-auto border border-vyapara-border rounded-lg">
                  <table className="w-full text-left">
                    <thead className="bg-vyapara-surface border-b border-vyapara-border">
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-vyapara-secondary">Waktu</th>
                        <th className="px-4 py-3 text-xs font-medium text-vyapara-secondary">Pengguna</th>
                        <th className="px-4 py-3 text-xs font-medium text-vyapara-secondary">Aksi</th>
                        <th className="px-4 py-3 text-xs font-medium text-vyapara-secondary">Entitas</th>
                        <th className="px-4 py-3 text-xs font-medium text-vyapara-secondary">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vyapara-border">
                      {auditLogs
                        .filter((r) => !auditFilter || [r.action, r.userName, r.entity, r.detail].join(' ').toLowerCase().includes(auditFilter.toLowerCase()))
                        .map((r) => (
                          <tr key={r.id} className="hover:bg-vyapara-surface/50">
                            <td className="px-4 py-2 text-xs whitespace-nowrap">{new Date(r.createdAt).toLocaleString('id-ID')}</td>
                            <td className="px-4 py-2 text-xs">{r.userName ?? '—'}</td>
                            <td className="px-4 py-2 text-xs font-mono">{r.action}</td>
                            <td className="px-4 py-2 text-xs">{r.entity ?? '—'}</td>
                            <td className="px-4 py-2 text-xs text-vyapara-secondary max-w-xs truncate" title={r.detail ?? ''}>{r.detail ?? '—'}</td>
                          </tr>
                        ))}
                      {auditLogs.length === 0 && (
                        <tr><td colSpan={5} className="px-6 py-8 text-center text-vyapara-secondary">Belum ada jejak audit</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'printer' && canWrite && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h3 className="text-lg font-bold text-vyapara-navy mb-1">Printer Thermal (ESC/POS)</h3>
                <p className="text-sm text-vyapara-secondary">Cetak struk kasir langsung ke printer thermal melalui driver Windows (ESC/POS). Ukuran kertas 58mm / 80mm.</p>
              </div>

              {printerStatus && (
                <div className="text-sm rounded-lg px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800">{printerStatus}</div>
              )}

              <div className="bg-vyapara-surface rounded-xl border border-vyapara-border p-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-vyapara-secondary mb-1 uppercase tracking-wide" htmlFor="printer-name">Nama Printer (Windows)</label>
                  <select id="printer-name" value={printerName} onChange={(e) => setPrinterName(e.target.value)} className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none bg-white">
                    <option value="">-- Printer default Windows --</option>
                    {printerList.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <p className="text-[10px] text-vyapara-secondary mt-1">Terdeteksi: {printerList.length} printer. Kosongkan untuk memakai printer default.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-vyapara-secondary mb-1 uppercase tracking-wide" htmlFor="printer-width">Lebar Kertas</label>
                    <select id="printer-width" value={printerPaperWidth} onChange={(e) => setPrinterPaperWidth(e.target.value as any)} className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none bg-white">
                      <option value="80mm">80mm (standar kasir)</option>
                      <option value="58mm">58mm (kasir mini)</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium mt-6">
                    <input type="checkbox" checked={printerSilent} onChange={(e) => setPrinterSilent(e.target.checked)} className="w-4 h-4 accent-vyapara-blue" />
                    Cetak langsung (tanpa dialog Windows)
                  </label>
                </div>
                <p className="text-[11px] text-vyapara-secondary">
                  Pratinjau dokumen ditampilkan di aplikasi sebelum dicetak. Aktifkan cetak langsung agar dialog printer Windows tidak dibuka.
                </p>
                <div className="flex gap-2">
                  <button onClick={savePrinter} className="px-5 py-2.5 bg-vyapara-navy text-white text-sm font-semibold rounded-lg hover:bg-vyapara-blue">Simpan Pengaturan</button>
                  <button onClick={testPrint} className="px-5 py-2.5 border border-vyapara-border text-sm font-semibold rounded-lg hover:bg-white">Test Print</button>
                </div>
              </div>

              <div className="text-xs text-vyapara-secondary border border-vyapara-border rounded-lg p-4 bg-white">
                <p className="font-semibold text-vyapara-navy mb-1">Cara pakai:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Instal driver printer thermal Anda di Windows (58/80mm).</li>
                  <li>Pilih printer di atas, klik Test Print.</li>
                  <li>Jika berhasil, tombol Cetak Nota di kasir mencetak langsung tanpa dialog.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'backup' && canWrite && (
            <div className="max-w-2xl space-y-6">
              <div>
                <h3 className="text-lg font-bold text-vyapara-navy mb-2">Backup &amp; Restore Database</h3>
                <p className="text-sm text-vyapara-secondary">Cadangkan seluruh data toko (transaksi, produk, pengguna, pengaturan) ke file <code>.vyapara-backup</code>, dan pulihkan kapan pun diperlukan.</p>
              </div>

              {backupStatus && (
                <div className={`text-sm rounded-lg px-4 py-3 border ${
                  backupStatus.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                  backupStatus.type === 'err' ? 'bg-red-50 text-red-800 border-red-200' :
                  'bg-slate-50 text-slate-700 border-slate-200'
                }`}>
                  <pre className="whitespace-pre-wrap font-sans">{backupStatus.message}</pre>
                </div>
              )}

              <div className="bg-vyapara-surface rounded-xl border border-vyapara-border p-5 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-vyapara-navy">1. Buat Backup</h4>
                  <p className="text-xs text-vyapara-secondary mt-1">Membuat salinan database terenkripsi-integrity-check. Gunakan USB atau drive eksternal untuk cadangan offline.</p>
                  <button
                    onClick={handleBackup}
                    disabled={backupBusy}
                    className="mt-3 inline-flex items-center gap-2 px-5 py-2.5 bg-vyapara-navy text-white text-sm font-semibold rounded-lg hover:bg-vyapara-blue disabled:opacity-60 transition-colors"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    {backupBusy ? 'Sedang membuat cadangan…' : 'Buat Backup Sekarang'}
                  </button>
                </div>

                <div className="border-t border-vyapara-border pt-4">
                  <h4 className="text-sm font-bold text-vyapara-navy">2. Restore dari File</h4>
                  <p className="text-xs text-vyapara-secondary mt-1"><strong className="text-vyapara-red">Perhatian:</strong> mengganti seluruh database aktif. File asli akan disimpan sebagai <code>vyapara.db.pre-restore</code> sebelum diganti. Restart otomatis setelah restore.</p>
                  <button
                    onClick={handleRestore}
                    disabled={restoreBusy}
                    className="mt-3 inline-flex items-center gap-2 px-5 py-2.5 border border-vyapara-red text-vyapara-red text-sm font-semibold rounded-lg hover:bg-red-50 disabled:opacity-60 transition-colors"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 10a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" />
                    </svg>
                    {restoreBusy ? 'Sedang memulihkan…' : 'Restore dari File'}
                  </button>
                </div>
              </div>

              <div className="text-xs text-vyapara-secondary border border-vyapara-border rounded-lg p-4 bg-white">
                <p className="font-semibold text-vyapara-navy mb-1">Tips penyimpanan:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Simpan file <code>.vyapara-backup</code> di minimal 2 lokasi (mis. USB + cloud folder).</li>
                  <li>Backup sebaiknya dilakukan setiap akhir shift/minggu.</li>
                  <li>Jangan hapus file <code>.pre-restore</code> sampai yakin restore sudah benar.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'users' && canWrite && (
            <div className="max-w-4xl space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-vyapara-navy">Manajemen Pengguna</h3>
                  <p className="text-sm text-vyapara-secondary mt-1">Tambah, ubah, dan nonaktifkan akun. Pengguna nonaktif tidak dapat masuk.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  disabled={userBusy}
                  className="px-4 py-2 text-sm font-semibold border border-vyapara-border rounded-lg hover:bg-vyapara-surface disabled:opacity-60"
                >
                  Muat Ulang
                </button>
              </div>

              {userStatus && (
                <div role="status" className={`rounded-lg border px-4 py-3 text-sm ${
                  userStatus.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}>
                  {userStatus.message}
                </div>
              )}

              <form onSubmit={handleCreateUser} className="space-y-4 rounded-xl border border-vyapara-border bg-white p-5">
                <h4 className="text-sm font-bold text-vyapara-navy">Tambah Pengguna</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-vyapara-secondary mb-1">Nama *</label>
                    <input
                      type="text"
                      value={userForm.name}
                      onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                      required
                      disabled={userBusy}
                      className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-vyapara-secondary mb-1">Email *</label>
                    <input
                      type="email"
                      value={userForm.email}
                      onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                      required
                      disabled={userBusy}
                      className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-vyapara-secondary mb-1">Kata Sandi * (min. 10 karakter)</label>
                    <div className="relative">
                      <input
                        type={userPasswordVisible ? 'text' : 'password'}
                        value={userForm.password}
                        onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                        required
                        minLength={10}
                        disabled={userBusy}
                        className="w-full px-4 py-2 pr-11 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                      />
                      <PasswordVisibilityToggle
                        visible={userPasswordVisible}
                        onToggle={() => setUserPasswordVisible((visible) => !visible)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-vyapara-secondary hover:text-vyapara-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-vyapara-blue rounded"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-vyapara-secondary mb-1">Peran *</label>
                    <select
                      value={userForm.roleId}
                      onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}
                      required
                      disabled={userBusy}
                      className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                    >
                      <option value="">Pilih peran</option>
                      {roles.filter((r) => isSuperadmin || r.name !== 'superadmin').map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={userBusy}
                  className="px-6 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg font-medium transition-colors disabled:opacity-60"
                >
                  Buat Pengguna
                </button>
              </form>

              {editingUserId && (
                <form onSubmit={handleUpdateUser} className="space-y-4 rounded-xl border border-vyapara-blue bg-vyapara-light-blue/30 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-vyapara-navy">Ubah Pengguna</h4>
                    <button
                      type="button"
                      onClick={cancelEditUser}
                      disabled={userBusy}
                      className="text-sm font-semibold text-vyapara-secondary hover:text-vyapara-navy disabled:opacity-60"
                    >
                      Batal
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-vyapara-secondary mb-1">Nama *</label>
                      <input
                        type="text"
                        value={userEditForm.name}
                        onChange={(e) => setUserEditForm({ ...userEditForm, name: e.target.value })}
                        required
                        maxLength={120}
                        disabled={userBusy}
                        className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-vyapara-secondary mb-1">Email *</label>
                      <input
                        type="email"
                        value={userEditForm.email}
                        onChange={(e) => setUserEditForm({ ...userEditForm, email: e.target.value })}
                        required
                        disabled={userBusy}
                        className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-vyapara-secondary mb-1">Peran *</label>
                      <select
                        value={userEditForm.roleId}
                        onChange={(e) => setUserEditForm({ ...userEditForm, roleId: e.target.value })}
                        required
                        disabled={userBusy || editingUserId === user?.id}
                        className="w-full px-4 py-2 border border-vyapara-border rounded-lg focus:ring-2 focus:ring-vyapara-blue outline-none disabled:opacity-60"
                      >
                        <option value="">Pilih peran</option>
                        {roles.filter((r) => isSuperadmin || r.name !== 'superadmin').map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                      {editingUserId === user?.id && <p className="text-[11px] text-vyapara-secondary mt-1">Peran akun sendiri tidak dapat diubah.</p>}
                    </div>
                    <label className="flex items-center gap-2 text-sm font-medium mt-6">
                      <input
                        type="checkbox"
                        checked={userEditForm.isActive}
                        onChange={(e) => setUserEditForm({ ...userEditForm, isActive: e.target.checked })}
                        disabled={userBusy || editingUserId === user?.id}
                        className="w-4 h-4 accent-vyapara-blue"
                      />
                      Akun aktif
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={userBusy}
                    className="px-6 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg font-medium transition-colors disabled:opacity-60"
                  >
                    {userBusy ? 'Menyimpan…' : 'Simpan Perubahan'}
                  </button>
                </form>
              )}

              <div className="overflow-x-auto border border-vyapara-border rounded-lg">
                <table className="w-full text-left">
                  <thead className="bg-vyapara-surface border-b border-vyapara-border">
                    <tr>
                      <th className="px-4 py-3 text-sm font-medium text-vyapara-secondary">Nama</th>
                      <th className="px-4 py-3 text-sm font-medium text-vyapara-secondary">Email</th>
                      <th className="px-4 py-3 text-sm font-medium text-vyapara-secondary">Peran</th>
                      <th className="px-4 py-3 text-sm font-medium text-vyapara-secondary">Status</th>
                      <th className="px-4 py-3 text-sm font-medium text-vyapara-secondary">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vyapara-border">
                    {users.map((u) => {
                      const isSelf = u.id === user?.id;
                      const isSuperadminAccount = u.roleName === 'superadmin';
                      const isLastSuperadmin = isSuperadminAccount && u.isActive && activeSuperadminCount <= 1;
                      return (
                        <tr key={u.id} className={editingUserId === u.id ? 'bg-vyapara-light-blue/40' : ''}>
                          <td className="px-4 py-3 text-sm">{u.name}</td>
                          <td className="px-4 py-3 text-sm font-mono">{u.email}</td>
                          <td className="px-4 py-3 text-sm">{u.roleName || '-'}</td>
                          <td className="px-4 py-3 text-sm">
                            <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                              u.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {u.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => startEditUser(u)}
                                disabled={userBusy || (isSuperadminAccount && !isSuperadmin)}
                                title={isSuperadminAccount && !isSuperadmin ? 'Hanya superadmin yang dapat mengubah akun superadmin' : undefined}
                                className="px-3 py-1.5 text-xs font-semibold border border-vyapara-border rounded-lg hover:bg-white disabled:opacity-50"
                              >
                                Ubah
                              </button>
                              {u.isActive ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDeactivateUser(u)}
                                  disabled={userBusy || isSelf || isLastSuperadmin}
                                  title={isSelf ? 'Tidak dapat menonaktifkan akun sendiri' : isLastSuperadmin ? 'Minimal satu superadmin aktif harus tersisa' : undefined}
                                  className="px-3 py-1.5 text-xs font-semibold border border-vyapara-red text-vyapara-red rounded-lg hover:bg-red-50 disabled:opacity-50"
                                >
                                  Nonaktifkan
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleActivateUser(u)}
                                  disabled={userBusy}
                                  className="px-3 py-1.5 text-xs font-semibold border border-emerald-500 text-emerald-700 rounded-lg hover:bg-emerald-50 disabled:opacity-50"
                                >
                                  Aktifkan
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-8 text-center text-vyapara-secondary">
                          Belum ada pengguna
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'roles' && canWrite && (
            <div className="space-y-6">
              <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-vyapara-navy">Role &amp; akses</h3>
                  <p className="text-sm text-vyapara-secondary mt-1">Pilih role untuk mengatur izin tiap modul. Perubahan akses administrator berlaku pada login berikutnya.</p>
                </div>
                <form onSubmit={handleCreateRole} className="grid sm:grid-cols-[1fr_1.5fr_auto] gap-2 w-full xl:max-w-3xl">
                  <input
                    type="text"
                    value={roleForm.name}
                    onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                    required
                    maxLength={50}
                    aria-label="Nama role baru"
                    placeholder="Nama role baru"
                    className="w-full px-3 py-2 text-sm border border-vyapara-border rounded-lg bg-white focus:ring-2 focus:ring-vyapara-blue outline-none"
                  />
                  <input
                    type="text"
                    value={roleForm.description}
                    onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                    maxLength={200}
                    aria-label="Deskripsi role baru"
                    placeholder="Deskripsi (opsional)"
                    className="w-full px-3 py-2 text-sm border border-vyapara-border rounded-lg bg-white focus:ring-2 focus:ring-vyapara-blue outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-vyapara-navy hover:bg-vyapara-blue text-white rounded-lg text-sm font-semibold transition-colors"
                  >
                    Tambah role
                  </button>
                </form>
              </div>

              {roleStatus && (
                <div role="status" className={`rounded-lg border px-4 py-3 text-sm ${
                  roleStatus.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}>
                  {roleStatus.message}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)] gap-5">
                <section aria-label="Daftar role" className="space-y-2">
                  {roles.map((role) => {
                    const selected = role.id === selectedRoleId;
                    const systemRole = role.name === 'admin' || role.name === 'superadmin';
                    const label = role.name === 'admin' ? 'Administrator' : role.name === 'superadmin' ? 'Superadmin' : role.name;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedRoleId(role.id)}
                        className={`w-full rounded-xl border p-4 text-left transition-colors ${
                          selected
                            ? 'border-vyapara-blue bg-vyapara-light-blue/50 ring-1 ring-vyapara-blue/20'
                            : 'border-vyapara-border bg-white hover:bg-vyapara-surface'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-vyapara-navy truncate">{label}</span>
                          {systemRole && <span className="text-[10px] rounded-full bg-slate-100 text-slate-600 px-2 py-1">Sistem</span>}
                        </span>
                        <span className="mt-1 block text-xs text-vyapara-secondary line-clamp-2">{role.description || 'Role khusus'}</span>
                        <span className="mt-3 block text-[11px] text-vyapara-secondary">
                          {users.filter((userRow) => userRow.roleId === role.id).length} pengguna
                        </span>
                      </button>
                    );
                  })}
                  {roles.length === 0 && <p className="rounded-xl border border-dashed border-vyapara-border p-5 text-sm text-vyapara-secondary">Belum ada role.</p>}
                </section>

                <section className="min-w-0 rounded-xl border border-vyapara-border bg-white p-4 sm:p-5">
                  {selectedRole ? (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-vyapara-border pb-4">
                        <div>
                          <h4 className="font-bold text-vyapara-navy">
                            Izin {selectedRole.name === 'admin' ? 'Administrator' : selectedRole.name === 'superadmin' ? 'Superadmin' : selectedRole.name}
                          </h4>
                          <p className="mt-1 text-xs text-vyapara-secondary">
                            {selectedRole.name === 'superadmin'
                              ? 'Role sistem ini selalu memiliki akses penuh dan tidak dapat diubah.'
                              : selectedRole.name === 'admin' && !isSuperadmin
                                ? 'Hanya superadmin yang dapat mengubah izin administrator.'
                                : selectedRole.name === 'admin'
                                  ? 'Atur akses administrator; perubahan akan digunakan pada sesi berikutnya.'
                                  : 'Pilih tindakan yang dapat dilakukan oleh pengguna dengan role ini.'}
                          </p>
                        </div>
                        {canEditSelectedRole && (
                          <button
                            type="button"
                            onClick={() => void handleSaveRolePermissions()}
                            disabled={rolePermissionsLoading || rolePermissionsSaving}
                            className="shrink-0 rounded-lg bg-vyapara-navy px-4 py-2 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {rolePermissionsSaving ? 'Menyimpan…' : 'Simpan izin'}
                          </button>
                        )}
                      </div>

                      {rolePermissionsLoading ? (
                        <p className="py-8 text-center text-sm text-vyapara-secondary">Memuat izin role…</p>
                      ) : (
                        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
                          {Object.entries(groupedPermissions).map(([group, groupPermissions]) => (
                            <fieldset key={group} className="rounded-lg border border-vyapara-border p-3">
                              <legend className="px-1 text-sm font-semibold text-vyapara-navy">
                                {permissionGroupLabels[group] ?? group}
                              </legend>
                              <div className="mt-1 space-y-1">
                                {groupPermissions.map((permission) => {
                                  const checked = rolePermissions.includes(permission.name);
                                  return (
                                    <label key={permission.name} className={`flex items-start gap-3 rounded-md px-2 py-2 text-sm ${
                                      canEditSelectedRole ? 'cursor-pointer hover:bg-vyapara-surface' : 'cursor-not-allowed opacity-70'
                                    }`}>
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!canEditSelectedRole}
                                        onChange={() => setRolePermissions((current) =>
                                          checked
                                            ? current.filter((name) => name !== permission.name)
                                            : [...current, permission.name],
                                        )}
                                        className="mt-0.5 h-4 w-4 accent-vyapara-blue"
                                      />
                                      <span className="min-w-0">
                                        <span className="block font-medium text-vyapara-text">{permission.name}</span>
                                        {permission.description && permission.description !== permission.name && (
                                          <span className="block text-xs text-vyapara-secondary">{permission.description}</span>
                                        )}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </fieldset>
                          ))}
                          {permissions.length === 0 && <p className="text-sm text-vyapara-secondary">Daftar izin tidak tersedia.</p>}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="py-8 text-center text-sm text-vyapara-secondary">Pilih role untuk melihat izinnya.</p>
                  )}
                </section>
              </div>
            </div>
          )}

          {tab === 'permissions' && canWrite && (
            <div className="max-w-lg">
              <h3 className="text-lg font-bold text-vyapara-navy mb-4">Daftar Izin Akses</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-vyapara-surface border-b border-vyapara-border">
                    <tr>
                      <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Nama Izin</th>
                      <th className="px-6 py-3 text-sm font-medium text-vyapara-secondary">Deskripsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vyapara-border">
                    {permissions.map((p) => (
                      <tr key={p.name}>
                        <td className="px-6 py-4 text-sm font-mono">{p.name}</td>
                        <td className="px-6 py-4 text-sm">{p.description || '-'}</td>
                      </tr>
                    ))}
                    {permissions.length === 0 && (
                      <tr>
                        <td colSpan={2} className="px-6 py-8 text-center text-vyapara-secondary">
                          Belum ada izin
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
