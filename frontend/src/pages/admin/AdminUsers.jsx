import { useState, useEffect } from "react";
import { useApi } from "../../hooks/useApi";
import { useCRUD } from "../../hooks/useCRUD";
import { useToast } from "../../components/Toast";
import Modal from "../../components/Modal";
import { useI18n } from "../../hooks/useI18n";

const ROLE_META = [
  { value: "admin", color: "purple", labelKey: "users.role.admin", descKey: "users.role.adminDesc" },
  { value: "operator", color: "blue", labelKey: "users.role.operator", descKey: "users.role.operatorDesc" },
];

const STATUS_META = [
  { value: "active", color: "green", labelKey: "users.status.active" },
  { value: "inactive", color: "gray", labelKey: "users.status.inactive" },
  { value: "suspended", color: "red", labelKey: "users.status.suspended" },
];

export default function AdminUsers() {
  const toast = useToast();
  const api = useApi();
  const { t } = useI18n();
  const {
    items: users,
    loading,
    error,
    fetchAll: fetchUsers,
    refresh,
  } = useCRUD("/api/v1/admin/users", {
    extractKey: null,
    defaultParams: { limit: "200" },
  });
  const [filters, setFilters] = useState({
    search: "",
    role: "all",
    includeInactive: false,
  });

  // Modal states
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);
  const [resetPasswordUser, setResetPasswordUser] = useState(null);
  const [savingUser, setSavingUser] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Re-fetch when filters change (initial load handled by useCRUD immediate:true)
  useEffect(() => {
    const params = {};
    if (filters.role !== "all") params.account_type = filters.role;
    if (filters.includeInactive) params.include_inactive = "true";
    if (Object.keys(params).length > 0) {
      fetchUsers(params).catch(() => {});
    }
  }, [filters.role, filters.includeInactive]);

  const filteredUsers = users.filter((user) => {
    if (!filters.search) return true;
    const search = filters.search.toLowerCase();
    return (
      user.email?.toLowerCase().includes(search) ||
      user.full_name?.toLowerCase().includes(search)
    );
  });

  // Stats calculations
  const stats = {
    total: users.length,
    admins: users.filter(
      (u) => u.account_type === "admin" && u.status === "active"
    ).length,
    operators: users.filter(
      (u) => u.account_type === "operator" && u.status === "active"
    ).length,
    inactive: users.filter((u) => u.status !== "active").length,
  };

  const getRoleStyle = (role) => {
    const found = ROLE_META.find((r) => r.value === role);
    if (!found) return "bg-gray-500/20 text-gray-400";
    return {
      purple: "bg-purple-500/20 text-purple-400",
      blue: "bg-blue-500/20 text-blue-400",
    }[found.color];
  };

  const getStatusStyle = (status) => {
    const found = STATUS_META.find((s) => s.value === status);
    if (!found) return "bg-gray-500/20 text-gray-400";
    return {
      green: "bg-green-500/20 text-green-400",
      gray: "bg-gray-500/20 text-gray-400",
      red: "bg-red-500/20 text-red-400",
    }[found.color];
  };

  const roleLabel = (role) => {
    const found = ROLE_META.find((r) => r.value === role);
    return found ? t(found.labelKey) : role;
  };

  const statusLabel = (status) => {
    const found = STATUS_META.find((s) => s.value === status);
    return found ? t(found.labelKey) : status;
  };

  // Save user
  const handleSaveUser = async (userData) => {
    setSavingUser(true);
    try {
      if (editingUser) {
        await api.patch(`/api/v1/admin/users/${editingUser.id}`, userData);
      } else {
        await api.post("/api/v1/admin/users", userData);
      }

      toast.success(editingUser ? t("users.toast.updated") : t("users.toast.created"));
      setShowUserModal(false);
      setEditingUser(null);
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingUser(false);
    }
  };

  // Deactivate user
  const handleDeactivate = async (user) => {
    if (
      !confirm(
        t("users.confirm.deactivate", { email: user.email })
      )
    )
      return;

    try {
      await api.del(`/api/v1/admin/users/${user.id}`);
      toast.success(t("users.toast.deactivated"));
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Reactivate user
  const handleReactivate = async (user) => {
    try {
      await api.post(`/api/v1/admin/users/${user.id}/reactivate`);
      toast.success(t("users.toast.reactivated"));
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Reset password
  const handleResetPassword = async (newPassword) => {
    if (!resetPasswordUser) return;

    setResettingPassword(true);
    try {
      await api.post(
        `/api/v1/admin/users/${resetPasswordUser.id}/reset-password`,
        { new_password: newPassword }
      );

      setShowResetPasswordModal(false);
      setResetPasswordUser(null);
      toast.success(t("users.toast.passwordReset"));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("users.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("users.subtitle")}
          </p>
        </div>
        <button
          onClick={() => {
            setEditingUser(null);
            setShowUserModal(true);
          }}
          className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:from-blue-600 disabled:hover:to-purple-600"
        >
          {t("users.add")}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <p className="text-gray-400 text-sm">{t("users.stats.totalActive")}</p>
          <p className="text-2xl font-bold text-white">
            {stats.admins + stats.operators}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <p className="text-gray-400 text-sm">{t("users.stats.admins")}</p>
          <p className="text-2xl font-bold text-purple-400">{stats.admins}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <p className="text-gray-400 text-sm">{t("users.stats.operators")}</p>
          <p className="text-2xl font-bold text-blue-400">{stats.operators}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <p className="text-gray-400 text-sm">{t("users.stats.inactive")}</p>
          <p className="text-2xl font-bold text-gray-500">{stats.inactive}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder={t("users.searchPlaceholder")}
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500"
          />
        </div>
        <select
          value={filters.role}
          onChange={(e) => setFilters({ ...filters, role: e.target.value })}
          className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
        >
          <option value="all">{t("users.filter.allRoles")}</option>
          {ROLE_META.map((role) => (
            <option key={role.value} value={role.value}>
              {t(role.labelKey)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-gray-400 cursor-pointer">
          <input
            type="checkbox"
            checked={filters.includeInactive}
            onChange={(e) =>
              setFilters({ ...filters, includeInactive: e.target.checked })
            }
            className="rounded bg-gray-800 border-gray-700"
          />
          {t("users.filter.showInactive")}
        </label>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      )}

      {/* Users Table */}
      {!loading && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-gray-800/50">
              <tr>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.user")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.email")}
                </th>
                <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.role")}
                </th>
                <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.status")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.lastLogin")}
                </th>
                <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("users.col.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr
                  key={user.id}
                  className={`border-b border-gray-800 hover:bg-gray-800/50 ${
                    user.status !== "active" ? "opacity-60" : ""
                  }`}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center text-white text-sm font-medium">
                        {user.first_name?.[0] || user.email?.[0]?.toUpperCase() || "?"}
                      </div>
                      <span className="text-white">
                        {user.full_name || "-"}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-gray-300">{user.email}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${getRoleStyle(
                        user.account_type
                      )}`}
                    >
                      {roleLabel(user.account_type)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${getStatusStyle(
                        user.status
                      )}`}
                    >
                      {statusLabel(user.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-gray-400 text-sm">
                    {user.last_login_at
                      ? new Date(user.last_login_at).toLocaleDateString()
                      : t("users.never")}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setEditingUser(user);
                          setShowUserModal(true);
                        }}
                        className="text-blue-400 hover:text-blue-300 text-sm"
                      >
                        {t("users.action.edit")}
                      </button>
                      <button
                        onClick={() => {
                          setResetPasswordUser(user);
                          setShowResetPasswordModal(true);
                        }}
                        className="text-gray-400 hover:text-white text-sm"
                      >
                        {t("users.action.resetPw")}
                      </button>
                      {user.status === "active" ? (
                        <button
                          onClick={() => handleDeactivate(user)}
                          className="text-red-400 hover:text-red-300 text-sm"
                        >
                          {t("users.action.deactivate")}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleReactivate(user)}
                          className="text-green-400 hover:text-green-300 text-sm"
                        >
                          {t("users.action.reactivate")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    {t("users.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Role Info */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h3 className="text-sm font-medium text-gray-400 uppercase mb-3">
          {t("users.rolePermissions")}
        </h3>
        <div className="grid grid-cols-2 gap-4">
          {ROLE_META.map((role) => (
            <div key={role.value} className="flex items-start gap-3">
              <span
                className={`px-2 py-1 rounded-full text-xs ${getRoleStyle(
                  role.value
                )}`}
              >
                {t(role.labelKey)}
              </span>
              <span className="text-gray-400 text-sm">{t(role.descKey)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* User Create/Edit Modal */}
      {showUserModal && (
        <UserModal
          user={editingUser}
          onSave={handleSaveUser}
          onClose={() => {
            setShowUserModal(false);
            setEditingUser(null);
          }}
          saving={savingUser}
        />
      )}

      {/* Reset Password Modal */}
      {showResetPasswordModal && resetPasswordUser && (
        <ResetPasswordModal
          user={resetPasswordUser}
          onReset={handleResetPassword}
          onClose={() => {
            setShowResetPasswordModal(false);
            setResetPasswordUser(null);
          }}
          saving={resettingPassword}
        />
      )}
    </div>
  );
}

// User Create/Edit Modal
function UserModal({ user, onSave, onClose, saving }) {
  const toast = useToast();
  const { t } = useI18n();
  const [form, setForm] = useState({
    email: user?.email || "",
    password: "",
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    account_type: user?.account_type || "operator",
    status: user?.status || "active",
  });
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validation
    if (!user && form.password.length < 8) {
      toast.error(t("users.modal.passwordTooShort"));
      return;
    }

    // Build payload - exclude password if editing and not changed
    const payload = { ...form };
    if (user && !form.password) {
      delete payload.password;
    }

    onSave(payload);
  };

  return (
    <Modal isOpen={true} onClose={onClose} title={user ? t("users.modal.editTitle") : t("users.modal.addTitle")} disableClose={saving}>
      <div className="p-6 border-b border-gray-800" data-zh-skip>
        <h2 className="text-xl font-bold text-white">
          {user ? t("users.modal.editTitle") : t("users.modal.addTitle")}
        </h2>
        {!user && (
          <p className="text-gray-400 text-sm mt-1">
            {t("users.modal.addHint")}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4" data-zh-skip>
          <div>
            <label className="block text-sm text-gray-400 mb-1">{t("users.modal.email")}</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
            />
          </div>

          {!user && (
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                {t("users.modal.tempPassword")}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  required
                  minLength={8}
                  placeholder={t("users.modal.passwordPlaceholder")}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showPassword ? (
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                {t("users.modal.firstName")}
              </label>
              <input
                type="text"
                value={form.first_name}
                onChange={(e) =>
                  setForm({ ...form, first_name: e.target.value })
                }
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                {t("users.modal.lastName")}
              </label>
              <input
                type="text"
                value={form.last_name}
                onChange={(e) =>
                  setForm({ ...form, last_name: e.target.value })
                }
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">{t("users.modal.role")}</label>
              <select
                value={form.account_type}
                onChange={(e) =>
                  setForm({ ...form, account_type: e.target.value })
                }
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
              >
                {ROLE_META.map((role) => (
                  <option key={role.value} value={role.value}>
                    {t(role.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            {user && (
              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  {t("users.modal.status")}
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
                >
                  {STATUS_META.map((s) => (
                    <option key={s.value} value={s.value}>
                      {t(s.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Role Description */}
          <div className="bg-gray-800/50 rounded-lg p-3">
            <p className="text-sm text-gray-400">
              <span className="text-white font-medium">
                {t(ROLE_META.find((r) => r.value === form.account_type)?.labelKey || "users.role.operator")}
                :
              </span>{" "}
              {t(ROLE_META.find((r) => r.value === form.account_type)?.descKey || "users.role.operatorDesc")}
            </p>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-4 pt-4 border-t border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-400 hover:text-white"
            >
              {t("users.modal.cancel")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-500 hover:to-purple-500"
            >
              {user ? t("users.modal.save") : t("users.modal.create")}
            </button>
          </div>
      </form>
    </Modal>
  );
}

// Reset Password Modal
function ResetPasswordModal({ user, onReset, onClose, saving }) {
  const toast = useToast();
  const { t } = useI18n();
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error(t("users.modal.passwordTooShort"));
      return;
    }
    onReset(newPassword);
  };

  const generatePassword = () => {
    const chars =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(password);
    setShowPassword(true);
  };

  return (
    <Modal isOpen={true} onClose={onClose} title={t("users.reset.title")} className="w-full max-w-md" disableClose={saving}>
      <div className="p-6 border-b border-gray-800" data-zh-skip>
        <h2 className="text-xl font-bold text-white">{t("users.reset.title")}</h2>
        <p className="text-gray-400 text-sm mt-1">
          {t("users.reset.forUser", { email: user.email })}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4" data-zh-skip>
          <div>
            <label className="block text-sm text-gray-400 mb-1">
              {t("users.reset.newPassword")}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder={t("users.modal.passwordPlaceholder")}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                {showPassword ? (
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                    />
                  </svg>
                ) : (
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={generatePassword}
            className="text-sm text-blue-400 hover:text-blue-300"
          >
            {t("users.reset.generate")}
          </button>

          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
            <p className="text-yellow-400 text-sm">
              {t("users.reset.warning")}
            </p>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-4 pt-4 border-t border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-400 hover:text-white"
            >
              {t("users.reset.cancel")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-lg hover:from-orange-500 hover:to-red-500"
            >
              {t("users.reset.submit")}
            </button>
          </div>
      </form>
    </Modal>
  );
}
