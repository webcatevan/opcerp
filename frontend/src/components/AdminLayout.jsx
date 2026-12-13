import { Outlet, Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import Breadcrumbs from "./Breadcrumbs";
import SecurityBadge from "./SecurityBadge";
import useActivityTokenRefresh from "../hooks/useActivityTokenRefresh";
import { useApi } from "../hooks/useApi";
import {
  getCurrentVersion,
  getCurrentVersionSync,
  formatVersion,
} from "../utils/version";
import { API_URL } from "../config/api";
import { useFeatureFlags } from "../hooks/useFeatureFlags";
import logoNavbar from "../assets/logo_navbar.png";
import { LogoutIcon, MenuIcon } from "./nav/navIcons";
import { navGroups } from "./nav/navConfig";
import { localizeNavGroups, navLabel } from "./nav/navI18n";
import { useI18n } from "../hooks/useI18n";
import { useLocale } from "../contexts/LocaleContext";
import { AiAutoConfirmProvider } from "./ai/AiAutoConfirmProvider";
import AssistantDialog from "./ai/AssistantDialog";

const NAV_COLLAPSED_GROUPS_KEY = "navCollapsedGroups";

function pathMatchesItem(pathname, item) {
  if (item.end) return pathname === item.path;
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}

function groupContainsPath(group, pathname) {
  return group.items.some((item) => pathMatchesItem(pathname, item));
}

function ChevronIcon({ open }) {
  return (
    <svg
      className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-90" : ""}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 5l7 7-7 7"
      />
    </svg>
  );
}

/**
 * The sidebar brand mark. A shop's uploaded logo replaces the FilaOps
 * wordmark; without one the wordmark shows. Collapsed, only an uploaded logo
 * shows, at icon width. onLogoError fires if the logo image fails to load,
 * so the caller can fall back to the no-logo layout.
 */
function SidebarBrand({ companyLogoUrl, compact = false, onLogoError }) {
  if (companyLogoUrl) {
    return (
      <img
        src={companyLogoUrl}
        alt="Company Logo"
        onError={onLogoError}
        className={`h-10 w-auto object-contain ${compact ? "max-w-[3rem]" : "max-w-[10rem]"}`}
      />
    );
  }
  if (compact) return null;
  return (
    <img
      src={logoNavbar}
      alt="OPCERP"
      className="h-10 w-auto max-w-[10rem] object-contain object-left"
    />
  );
}

/**
 * Attribution at the foot of the sidebar, shown only when a shop logo has
 * replaced the FilaOps wordmark at the top.
 */
function PoweredBy({ companyLogoUrl, compact = false }) {
  const { locale } = useLocale();
  if (!companyLogoUrl) return null;
  const credit = navLabel(locale, "Powered by FilaOps");
  return (
    <div
      className="shrink-0 px-4 py-3 text-xs text-center"
      style={{
        borderTop: "1px solid var(--border-subtle)",
        color: "var(--text-secondary)",
        opacity: 0.7,
      }}
      title={credit}
    >
      {compact ? "FilaOps" : credit}
    </div>
  );
}

/**
 * The admin shell: sidebar, top bar, and the outlet every /admin/* route
 * renders into.
 *
 * Owns session validation on entry, the collapsible/mobile sidebar state, and
 * the role- and tier-filtering of nav entries. The nav structure itself lives
 * in ./nav/navConfig and its glyphs in ./nav/navIcons.
 */
export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const api = useApi();
  const { locale } = useLocale();
  const { t } = useI18n();
  const [assistantExpandSignal, setAssistantExpandSignal] = useState(0);
  // Command Center embeds the assistant; other pages use the bottom-right dock.
  const showAssistantDock =
    location.pathname !== "/admin" && location.pathname !== "/admin/";
  // Persist sidebar state in localStorage
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem("sidebarOpen");
    if (saved === null) return true;
    try {
      return JSON.parse(saved);
    } catch {
      return true;
    }
  });
  // Group labels the user has collapsed (keys are English group labels).
  const [collapsedGroups, setCollapsedGroups] = useState(() => {
    try {
      const saved = localStorage.getItem(NAV_COLLAPSED_GROUPS_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Focus moves into the drawer when it opens and back to the trigger when
  // it closes, so keyboard and screen-reader users don't lose their place.
  const menuTriggerRef = useRef(null);
  const menuCloseRef = useRef(null);
  const menuWasOpen = useRef(false);
  useEffect(() => {
    if (mobileMenuOpen) {
      menuCloseRef.current?.focus();
    } else if (menuWasOpen.current) {
      menuTriggerRef.current?.focus();
    }
    menuWasOpen.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  // Save sidebar state to localStorage when it changes
  useEffect(() => {
    localStorage.setItem("sidebarOpen", JSON.stringify(sidebarOpen));
  }, [sidebarOpen]);

  useEffect(() => {
    localStorage.setItem(
      NAV_COLLAPSED_GROUPS_KEY,
      JSON.stringify([...collapsedGroups]),
    );
  }, [collapsedGroups]);

  const toggleGroup = useCallback((groupKey) => {
    if (!groupKey) return;
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }, []);

  // Auto-refresh tokens when user is active to prevent losing work
  useActivityTokenRefresh();

  // Ctrl/Cmd+J: focus embedded assistant on Command Center, else expand dock
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "j") return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (!showAssistantDock) {
        document.querySelector("[data-assistant-input]")?.focus();
        return;
      }
      setAssistantExpandSignal((n) => n + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAssistantDock]);
  const [currentVersion, setCurrentVersion] = useState(getCurrentVersionSync());
  const [user] = useState(() => {
    const userData = localStorage.getItem("adminUser");
    if (!userData) return null;

    try {
      return JSON.parse(userData);
    } catch (error) {
      console.error("Failed to parse adminUser from localStorage:", error);
      localStorage.removeItem("adminUser");
      return null;
    }
  });

  // Company logo from settings
  const [companyLogoUrl, setCompanyLogoUrl] = useState(null);

  useEffect(() => {
    const checkCompanyLogo = async () => {
      try {
        const res = await fetch(`${API_URL}/api/v1/settings/company/logo`, {
          credentials: "include",
        });
        if (res.ok) {
          setCompanyLogoUrl(`${API_URL}/api/v1/settings/company/logo`);
        }
      } catch {
        // No logo uploaded - show only the FilaOps logo
      }
    };
    checkCompanyLogo();
  }, []);

  // AI Settings for SecurityBadge — use api client so 401 triggers silent refresh
  const [aiSettings, setAiSettings] = useState(null);
  const [portalLinkLoading, setPortalLinkLoading] = useState(false);

  const fetchAiSettings = useCallback(async () => {
    if (!localStorage.getItem("adminUser")) return;
    try {
      const data = await api.get("/api/v1/settings/ai");
      setAiSettings(data);
    } catch (error) {
      // Keep last known badge state on transient errors; auth death redirects via useApi.
      console.error("Failed to fetch AI settings:", error);
    }
  }, [api]);

  useEffect(() => {
    fetchAiSettings();
    const interval = setInterval(fetchAiSettings, 30000);
    const onChanged = () => fetchAiSettings();
    window.addEventListener("filaops-ai-settings-changed", onChanged);
    return () => {
      clearInterval(interval);
      window.removeEventListener("filaops-ai-settings-changed", onChanged);
    };
  }, [fetchAiSettings]);

  // Filter nav items based on user role
  const isAdmin = user?.account_type === "admin";
  const { isPro, hasFeature } = useFeatureFlags();

  const filteredNavGroups = navGroups
    .filter((group) => {
      if (group.adminOnly && !isAdmin) return false;
      if (group.proOnly && !isPro) return false;
      if (group.feature && !hasFeature(group.feature)) return false;
      return true;
    })
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.adminOnly && !isAdmin) return false;
        if (item.proOnly && !isPro) return false;
        if (item.feature && !hasFeature(item.feature)) return false;
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const localizedNavGroups = localizeNavGroups(filteredNavGroups, locale, t);

  // Keep the section that owns the current page expanded.
  useEffect(() => {
    const active = localizedNavGroups.find(
      (group) => group.groupKey && groupContainsPath(group, location.pathname),
    );
    if (!active?.groupKey) return;
    setCollapsedGroups((prev) => {
      if (!prev.has(active.groupKey)) return prev;
      const next = new Set(prev);
      next.delete(active.groupKey);
      return next;
    });
  }, [location.pathname, localizedNavGroups]);

  const renderNavGroups = ({
    showLabels,
    allowCollapse,
    onItemClick,
  }) =>
    localizedNavGroups.map((group, groupIndex) => {
      const canCollapse = Boolean(allowCollapse && group.groupKey && showLabels);
      const isExpanded =
        !canCollapse || !collapsedGroups.has(group.groupKey);

      return (
        <div key={group.groupKey || `nav-${groupIndex}`} className={group.label ? "mt-4" : ""}>
          {group.label && showLabels && (
            canCollapse ? (
              <button
                type="button"
                onClick={() => toggleGroup(group.groupKey)}
                aria-expanded={isExpanded}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded-lg transition-colors hover:bg-[var(--bg-card)]"
                style={{ color: "var(--text-muted)" }}
              >
                <span>{group.label}</span>
                <ChevronIcon open={isExpanded} />
              </button>
            ) : (
              <div
                className="px-3 py-2 text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {group.label}
              </div>
            )
          )}
          {group.label && !showLabels && <div className="h-4" />}
          {isExpanded && (
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  title={!showLabels ? item.label : undefined}
                  onClick={onItemClick}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all ${
                      isActive ? "nav-item-active" : "nav-item"
                    } ${!showLabels ? "justify-center" : ""}`
                  }
                >
                  <item.icon />
                  {showLabels && <span>{item.label}</span>}
                  {showLabels &&
                    (group.proOnly || item.proOnly) &&
                    !isPro && (
                      <svg
                        className="w-3 h-3 ml-auto"
                        style={{ color: "var(--text-muted)" }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                        />
                      </svg>
                    )}
                </NavLink>
              ))}
            </div>
          )}
        </div>
      );
    });

  useEffect(() => {
    if (!localStorage.getItem("adminUser")) {
      navigate("/admin/login");
    }
  }, [navigate]);

  // Validate the session against the server on entering the admin shell.
  // The localStorage check above is only a fast hint — after a backend
  // restart the cookie session can be dead while adminUser persists,
  // which used to leave users on a 401-riddled page until they manually
  // re-signed in. The shared apiClient attempts a silent token refresh
  // on 401; if that fails, its onUnauthorized clears adminUser and
  // redirects to login, so a dead session bounces cleanly instead of
  // looking broken. Network-level failures (backend fully down) are
  // swallowed — login couldn't succeed either, and the connection
  // banner already communicates the outage.
  useEffect(() => {
    api.get("/api/v1/auth/me").catch(() => {});
  }, [api]);

  useEffect(() => {
    const fetchVersion = async () => {
      try {
        const version = await getCurrentVersion();
        setCurrentVersion(version);
      } catch (error) {
        console.error("Failed to fetch version:", error);
      }
    };
    fetchVersion();
  }, []);

  // The hosted buyer portal, when this farm has one. PRO reports it as
  // buyer_url next to the admin link; a shop with only the Core-served
  // portal gets null and no button.
  const [buyerPortalUrl, setBuyerPortalUrl] = useState(null);
  useEffect(() => {
    if (!isPro || !isAdmin) return;
    let cancelled = false;
    fetch(`${API_URL}/api/v1/pro/portal/admin-link`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setBuyerPortalUrl(data?.buyer_url || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isPro, isAdmin]);

  const handleOpenPortalAdmin = async () => {
    setPortalLinkLoading(true);
    // Open window synchronously to avoid popup blocker (must be in user-click call stack)
    // NOTE: Cannot use noopener here — it causes window.open to return null,
    // which prevents navigating the window after the fetch completes.
    const portalWindow = window.open("about:blank", "_blank");
    if (!portalWindow) {
      alert("Popup blocked. Please allow popups for this site and try again.");
      setPortalLinkLoading(false);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/v1/pro/portal/admin-link`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to get portal link");
      const data = await res.json();
      if (!data.url) throw new Error("No portal URL returned");
      portalWindow.location.href = data.url;
    } catch (err) {
      console.error("Portal admin link failed:", err);
      portalWindow.close();
      alert("Could not open Portal Admin. Please try again.");
    } finally {
      setPortalLinkLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_URL}/api/v1/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Continue with local cleanup even if server call fails
    }
    localStorage.removeItem("adminUser");
    navigate("/admin/login");
  };

  return (
    <AiAutoConfirmProvider>
      {/* Skip to content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-gray-900"
      >
        Skip to main content
      </a>
      <div
        className="min-h-screen flex"
        style={{ backgroundColor: "var(--bg-primary)" }}
      >
        {/* Mobile menu button. Hidden while the drawer is open: it sits above
            the drawer and would cover the brand mark; the drawer has its own
            close button. */}
        {!mobileMenuOpen && (
          <button
            ref={menuTriggerRef}
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden fixed top-4 left-4 z-50 p-2 rounded-lg text-white transition-all"
            style={{ backgroundColor: "var(--bg-card)" }}
            aria-label="Open navigation menu"
          >
            <MenuIcon />
          </button>
        )}

        {/* Mobile sidebar overlay */}
        {mobileMenuOpen && (
          <div
            className="md:hidden fixed inset-0 z-40 bg-black bg-opacity-50"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="w-64 h-full flex flex-col"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderRight: "1px solid var(--border-subtle)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="p-4 flex items-center justify-between"
                style={{ borderBottom: "1px solid var(--border-subtle)" }}
              >
                <Link
                  to="/admin"
                  aria-label={navLabel(locale, "Go to Intelligent Workbench")}
                  className="flex items-center gap-3 min-w-0"
                >
                  <SidebarBrand
                    companyLogoUrl={companyLogoUrl}
                    onLogoError={() => setCompanyLogoUrl(null)}
                  />
                </Link>
                <button
                  ref={menuCloseRef}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={navLabel(locale, "Close navigation menu")}
                  className="p-2 rounded-lg transition-colors"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <nav className="flex-1 p-4 overflow-y-auto">
                {renderNavGroups({
                  showLabels: true,
                  allowCollapse: true,
                  onItemClick: () => setMobileMenuOpen(false),
                })}
              </nav>
              <PoweredBy companyLogoUrl={companyLogoUrl} />
            </aside>
          </div>
        )}

        {/* Desktop sidebar */}
        <aside
          className={`hidden md:flex ${
            sidebarOpen ? "w-64" : "w-20"
          } transition-all duration-300 flex-col h-screen sticky top-0`}
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderRight: "1px solid var(--border-subtle)",
          }}
        >
          <div
            className="p-4 flex items-center justify-between"
            style={{ borderBottom: "1px solid var(--border-subtle)" }}
          >
            <Link
              to="/admin"
              aria-label={navLabel(locale, "Go to Intelligent Workbench")}
              className={`flex items-center ${sidebarOpen ? "gap-3" : "justify-center w-full"}`}
            >
              <SidebarBrand
                companyLogoUrl={companyLogoUrl}
                compact={!sidebarOpen}
                onLogoError={() => setCompanyLogoUrl(null)}
              />
            </Link>
            {sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-lg transition-colors"
                style={{ color: "var(--text-secondary)" }}
              >
                <MenuIcon />
              </button>
            )}
          </div>
          {!sidebarOpen && (
            <div
              className="p-2 flex justify-center"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-lg transition-colors"
                style={{ color: "var(--text-secondary)" }}
              >
                <MenuIcon />
              </button>
            </div>
          )}
          <nav className="flex-1 p-4 overflow-y-auto">
            {renderNavGroups({
              showLabels: sidebarOpen,
              allowCollapse: sidebarOpen,
            })}
          </nav>
          <PoweredBy companyLogoUrl={companyLogoUrl} compact={!sidebarOpen} />
        </aside>
        <div className="flex-1 flex flex-col">
          <header
            className="sticky top-0 z-30 glass px-6 py-4"
            style={{ borderBottom: "1px solid var(--border-subtle)" }}
          >
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <h1
                  className="text-lg font-semibold font-display"
                  style={{ color: "var(--text-primary)" }}
                >
                  ERP
                </h1>
                <span
                  className="text-xs font-mono-data"
                  style={{ color: "var(--text-muted)" }}
                >
                  v{formatVersion(currentVersion)}
                </span>
                <SecurityBadge
                  aiProvider={aiSettings?.ai_provider}
                  externalBlocked={aiSettings?.external_ai_blocked}
                />
              </div>
              <div className="flex items-center gap-4">
                {isPro && isAdmin && (
                  <button
                    onClick={handleOpenPortalAdmin}
                    disabled={portalLinkLoading}
                    className="flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg transition-all"
                    style={{
                      color: "var(--accent)",
                      border: "1px solid var(--accent)",
                      opacity: portalLinkLoading ? 0.6 : 1,
                    }}
                    title={navLabel(locale, "Open B2B Portal Admin")}
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                      />
                    </svg>
                    <span>
                      {portalLinkLoading
                        ? navLabel(locale, "Opening...")
                        : navLabel(locale, "Portal Admin")}
                    </span>
                  </button>
                )}
                {isPro && isAdmin && buyerPortalUrl && (
                  <a
                    href={buyerPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm px-3 py-1.5 rounded-lg transition-all"
                    style={{
                      color: "var(--text-secondary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                    title={navLabel(locale, "Open the buyer-facing portal")}
                  >
                    {navLabel(locale, "Buyer Portal")}
                  </a>
                )}
                {user && (
                  <span
                    className="text-sm"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span style={{ color: "var(--text-primary)" }}>
                      {user.first_name} {user.last_name}
                    </span>
                  </span>
                )}
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-sm transition-colors hover:text-red-400"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <LogoutIcon />
                  <span>{navLabel(locale, "Logout")}</span>
                </button>
              </div>
            </div>
          </header>
          <main
            id="main-content"
            className="flex-1 p-6 overflow-auto grid-pattern"
            tabIndex="-1"
          >
            <Breadcrumbs />
            <Outlet />
          </main>
        </div>

        {showAssistantDock && (
          <AssistantDialog
            variant="dock"
            expandSignal={assistantExpandSignal}
          />
        )}
      </div>
    </AiAutoConfirmProvider>
  );
}
