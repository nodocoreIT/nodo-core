import { useEffect, useMemo, useState, useCallback } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Home,
  Users,
  UserCheck,
  FileText,
  CreditCard,
  Wallet,
  FolderOpen,
  Building2,
  Calendar,
  LogOut,
  Settings,
  Menu,
  X,
  HandCoins,
  LineChart,
  Lock,
  AlertCircle,
  Fingerprint,
  Bot,
  Share2,
} from "lucide-react";
import {
  Button,
  GlobalSearchInput,
  PortalHeaderActions,
  useSearchStore,
  SidebarNavGroup,
  SidebarNavAccordionProvider,
  SidebarCommandPaletteHint,
  AdminCommandPaletteProvider,
  type AdminCommandPaletteItem,
  useFixedDocumentTitle,
} from "@nodocore/shared-components";
import { HostingNotice } from "@/features/hosting-notice/hosting-notice";
import { BrandMark } from "@/shared/components/brand-mark";
import { ProfileDialog } from "@/features/profile/components/profile-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/shared/components/ui/dialog";
import { AgencyProfileForm } from "@/features/agency-profile/components/agency-profile-form";
import {
  useAuth,
  useBillingLockout,
  type BillingLockoutResult,
} from "@nodocore/shared-components";
import { useOrgProfile } from "@/features/agency-profile/hooks/use-org-profile";
import { cn } from "@/shared/lib/utils";
import { SettingsDialog, type SettingsTabId } from "@nodocore/nodo-modules/settings";
import { NodoSwitcher } from "@nodocore/nodo-modules";
import { InmoSettingsModuleProvider } from "@/shared/lib/inmo-settings-module";
import { FeedbackFAB, nodoBrandMarkUrl } from "@nodocore/nodo-modules/feedback";
import { supabase } from "@/shared/lib/supabase";
import { NotificationsBell } from "@/features/dashboard/components/notifications-bell";
import { IndicesBadge } from "@/features/ipc/components/IndicesBadge";
import { PlanBadge } from "@/features/plan/components/plan-badge";
import { INMO_DEFAULT_EMPLOYEE_SECTIONS } from "@/shared/lib/inmo-staff-nav";
import { isProOnlyAdminRoute } from "@/shared/lib/pro-features";
import { useSettingsTrigger } from "@/shared/hooks/use-settings-trigger";

// ── Nav item definition ───────────────────────────────────────────────────────

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
  proOnly?: boolean;
}

type NavEntry = NavItem | { group: string; items: NavItem[] };

const NAV_ENTRIES: NavEntry[] = [
  { to: "/admin/dashboard", label: "Inicio", icon: LayoutDashboard },
  {
    group: "Gestión Inmobiliaria",
    items: [
      { to: "/admin/properties", label: "Propiedades", icon: Home },
      { to: "/admin/owners", label: "Propietarios", icon: UserCheck },
      { to: "/admin/tenants", label: "Inquilinos", icon: Users },
      { to: "/admin/contracts", label: "Contratos", icon: FileText },
      { to: "/admin/redes-sociales", label: "Redes Sociales", icon: Share2 },
    ],
  },
  {
    group: "Finanzas",
    items: [
      { to: "/admin/payments", label: "Pagos", icon: CreditCard },
      { to: "/admin/caja", label: "Caja", icon: Wallet, adminOnly: true },
      { to: "/admin/rendiciones", label: "Rendiciones", icon: HandCoins, adminOnly: true },
      { to: "/admin/ganancias", label: "Ganancias", icon: LineChart, adminOnly: true },
    ],
  },
  {
    group: "Herramientas",
    items: [
      { to: "/admin/documentos", label: "Documentos", icon: FolderOpen },
      { to: "/admin/agenda", label: "Agenda y Tareas", icon: Calendar },
    ],
  },
];

const PRO_NAV_ITEMS: NavItem[] = [
  { to: "/admin/reclamos", label: "Reclamos", icon: AlertCircle, proOnly: true },
  { to: "/admin/portal", label: "Portales", icon: Building2, proOnly: true },
  { to: "/admin/nodo-id", label: "Nodo ID", icon: Fingerprint, proOnly: true },
  { to: "/admin/bot-integraciones", label: "Bot e Integraciones", icon: Bot, proOnly: true },
];

// JWT role → display name (matches settings-dialog role permission keys)
const ROLE_DISPLAY: Record<string, string> = {
  super_admin: "Super Admin",
  admin:   "Administrador",
  agent:   "Empleado",
  tenant:  "Inquilino",
  owner:   "Propietario",
};

// Top-bar search placeholder per searchable route.
const SEARCH_PLACEHOLDERS: Record<string, string> = {
  "/admin/properties": "Buscar propiedades…",
  "/admin/owners": "Buscar propietarios…",
  "/admin/tenants": "Buscar inquilinos…",
  "/admin/contracts": "Buscar contratos…",
  "/admin/documentos": "Buscar por inquilino, propiedad…",
  "/admin/agenda": "Buscar tareas…",
};

// Header title per route (shown in the top bar, nodo-core style).
const ROUTE_TITLES: Record<string, string> = {
  "/admin/dashboard": "Inicio",
  "/admin/properties": "Propiedades",
  "/admin/owners": "Propietarios",
  "/admin/tenants": "Inquilinos",
  "/admin/contracts": "Contratos",
  "/admin/payments": "Pagos",
  "/admin/caja": "Caja",
  "/admin/rendiciones": "Rendiciones",
  "/admin/ganancias": "Ganancias",
  "/admin/documentos": "Documentos",
  "/admin/agenda": "Agenda y Tareas",
  "/admin/reclamos": "Reclamos",
  "/admin/redes-sociales": "Redes Sociales",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function focusGlobalSearch() {
  const input = document.querySelector<HTMLInputElement>(
    "[data-global-search-input]",
  );
  input?.focus();
  input?.select();
}

function groupIdFromLabel(label: string) {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-");
}

function initials(value: string): string {
  const base = value.trim();
  if (!base) return "?";
  const parts = base.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

// ── Layout ────────────────────────────────────────────────────────────────────

export function AdminLayout() {
  const { user, role, plan, billingLocked, accessReason, signOut } = useAuth();
  const { data: profile } = useOrgProfile();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Suscripción lives inside the settings dialog now, not a dedicated route —
  // there's nowhere to redirect to, so the gate always fails closed (blocks
  // the route and surfaces a notice) while the effect below opens the dialog
  // on the Suscripción tab so the user can still check their billing status.
  const billingGate = useBillingLockout({ billingLocked, pathname });

  const resetSearch = useSearchStore((s) => s.reset);
  const setSearchQuery = useSearchStore((s) => s.setQuery);
  const [profileOpen, setProfileOpen] = useState(false);
  const [agencyProfileOpen, setAgencyProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId | undefined>();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isMobile, setIsMobile] = useState(false);

  const pendingSettingsTab = useSettingsTrigger((s) => s.pendingTab);
  const clearPendingSettings = useSettingsTrigger((s) => s.clearPending);

  useEffect(() => {
    if (!pendingSettingsTab) return;
    setSettingsInitialTab(pendingSettingsTab as SettingsTabId);
    setSettingsOpen(true);
    clearPendingSettings();
  }, [pendingSettingsTab, clearPendingSettings]);

  useEffect(() => {
    if (billingGate.shouldRedirect) {
      setSettingsInitialTab("suscripcion");
      setSettingsOpen(true);
    }
  }, [billingGate.shouldRedirect]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(max-width: 640px)");
    setIsMobile(media.matches);
    const listener = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  // Clear the search query when switching areas so they don't inherit it.
  useEffect(() => {
    resetSearch();
  }, [pathname, resetSearch]);

  const themeSettings = profile?.theme_settings as Record<string, unknown> | null;
  const userPermissions = themeSettings?.userPermissions as Record<string, string[]> | undefined;
  const rolePermissions = themeSettings?.rolePermissions as Record<string, string[]> | undefined;
  const displayRole = ROLE_DISPLAY[role ?? ""] ?? "Empleado";
  const userId = user?.id;

  const hasFullAccess = role === "admin" || role === "super_admin";

  const isItemVisible = (item: NavItem) => {
    if (hasFullAccess) return true;
    if (userId && userPermissions?.[userId]) {
      return userPermissions[userId].includes(item.to);
    }
    if (item.adminOnly) return false;
    if (role === "agent") {
      return INMO_DEFAULT_EMPLOYEE_SECTIONS.includes(
        item.to as (typeof INMO_DEFAULT_EMPLOYEE_SECTIONS)[number],
      );
    }
    if (rolePermissions?.[displayRole]) {
      return rolePermissions[displayRole].includes(item.to);
    }
    return true;
  };

  const placeholder = SEARCH_PLACEHOLDERS[pathname]
    ? (isMobile ? "Buscar..." : SEARCH_PLACEHOLDERS[pathname])
    : undefined;
  const title = ROUTE_TITLES[pathname] ?? "Gestión";
  const fullName = (user?.user_metadata?.full_name as string | undefined) ?? "";
  const email = user?.email ?? "";
  const displayName = fullName || email;

  const sidebarItemCount = useMemo(() => {
    let count = PRO_NAV_ITEMS.length;
    for (const entry of NAV_ENTRIES) {
      if ("group" in entry) {
        count += entry.items.filter(isItemVisible).length;
      } else if (isItemVisible(entry)) {
        count += 1;
      }
    }
    return count;
  }, [role, userId, userPermissions, rolePermissions, displayRole, hasFullAccess]);

  useFixedDocumentTitle("Nodo | Inmo");

  const commandItems = useMemo((): AdminCommandPaletteItem[] => {
    const items: AdminCommandPaletteItem[] = [];

    for (const entry of NAV_ENTRIES) {
      if ("group" in entry) {
        for (const item of entry.items.filter(isItemVisible)) {
          items.push({
            id: item.to,
            label: item.label,
            href: item.to,
            group: entry.group,
            keywords: [entry.group, item.label],
          });
        }
        continue;
      }

      if (!isItemVisible(entry)) continue;
      items.push({
        id: entry.to,
        label: entry.label,
        href: entry.to,
        group: "Secciones",
      });
    }

    for (const item of PRO_NAV_ITEMS) {
      items.push({
        id: item.to,
        label: item.label,
        href: item.to,
        group: "Plan Pro",
        keywords: [item.label, "pro"],
      });
    }

    return items;
  }, [role, userId, userPermissions, rolePermissions, displayRole, hasFullAccess, plan]);

  const listSearch = SEARCH_PLACEHOLDERS[pathname]
    ? { label: ROUTE_TITLES[pathname] ?? "esta sección" }
    : undefined;

  const handleCommandSelect = useCallback(
    (item: AdminCommandPaletteItem, query: string) => {
      const trimmed = query.trim();
      if (trimmed) setSearchQuery(trimmed);
      else resetSearch();
      navigate(item.href);
      setMobileMenuOpen(false);
    },
    [navigate, resetSearch, setSearchQuery],
  );

  const handleFilterCurrentList = useCallback(
    (query: string) => {
      setSearchQuery(query);
      focusGlobalSearch();
    },
    [setSearchQuery],
  );

  return (
    <AdminCommandPaletteProvider
      items={commandItems}
      onSelectItem={handleCommandSelect}
      listSearch={listSearch}
      onFilterCurrentList={listSearch ? handleFilterCurrentList : undefined}
    >
      <HostingNotice />
      <AdminLayoutShell
        plan={plan}
        signOut={signOut}
        pathname={pathname}
        billingGate={billingGate}
        accessReason={accessReason}
        placeholder={placeholder}
        title={title}
        fullName={fullName}
        email={email}
        displayName={displayName}
        sidebarItemCount={sidebarItemCount}
        isItemVisible={isItemVisible}
        profileOpen={profileOpen}
        setProfileOpen={setProfileOpen}
        agencyProfileOpen={agencyProfileOpen}
        setAgencyProfileOpen={setAgencyProfileOpen}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        settingsInitialTab={settingsInitialTab}
        setSettingsInitialTab={setSettingsInitialTab}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />
    </AdminCommandPaletteProvider>
  );
}

interface AdminLayoutShellProps {
  plan: ReturnType<typeof useAuth>["plan"];
  signOut: ReturnType<typeof useAuth>["signOut"];
  pathname: string;
  billingGate: BillingLockoutResult;
  accessReason: ReturnType<typeof useAuth>["accessReason"];
  placeholder: string | undefined;
  title: string;
  fullName: string;
  email: string;
  displayName: string;
  sidebarItemCount: number;
  isItemVisible: (item: NavItem) => boolean;
  profileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  agencyProfileOpen: boolean;
  setAgencyProfileOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsInitialTab: SettingsTabId | undefined;
  setSettingsInitialTab: (tab: SettingsTabId | undefined) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
}

function AdminLayoutShell({
  plan,
  signOut,
  pathname,
  billingGate,
  accessReason,
  placeholder,
  title,
  fullName,
  email,
  displayName,
  sidebarItemCount,
  isItemVisible,
  profileOpen,
  setProfileOpen,
  agencyProfileOpen,
  setAgencyProfileOpen,
  settingsOpen,
  setSettingsOpen,
  settingsInitialTab,
  setSettingsInitialTab,
  mobileMenuOpen,
  setMobileMenuOpen,
}: AdminLayoutShellProps) {
  return (
    <InmoSettingsModuleProvider>
    <div className="flex h-[100dvh] overflow-hidden bg-paper">
      {/* Mobile Sidebar/Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 transition-opacity md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ── Sidebar (Responsive: Sidebar on Desktop, Drawer on Mobile) ── */}
      <aside
        className={cn(
          // h-svh (not h-[100dvh]) so iOS Safari's address-bar-visible
          // viewport doesn't clip the footer — see mobile user block below.
          "fixed bottom-0 top-0 left-0 z-50 flex h-svh max-h-svh w-60 flex-shrink-0 flex-col bg-[var(--color-sidebar-bg)] transition-transform duration-300 ease-in-out border-r border-border md:static md:z-auto md:translate-x-0 md:flex",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand mark — full sidebar width */}
        <div className="relative mt-2.5 flex h-16 w-full flex-shrink-0 items-center">
          <BrandMark onDark fillWidth iconClassName="h-6 w-6" />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 md:hidden text-[var(--color-sidebar-text)] hover:text-white"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Mobile-only: user + settings + logout, pinned right below the
            logo instead of at the bottom — on mobile the footer depended on
            how much space the nav menu left, and iOS Safari's dynamic
            toolbar could push it off-screen entirely. Desktop keeps the
            original bottom-pinned footer below, unchanged. */}
        <div className="md:hidden flex-shrink-0 border-b border-[var(--color-sidebar-border)] px-4 pb-3">
          <div className="flex items-center gap-3 py-1">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
              {initials(displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {displayName}
              </p>
              {fullName && (
                <p className="truncate text-xs text-[var(--color-sidebar-text)]">{email}</p>
              )}
            </div>
            <button
              type="button"
              aria-label="Configuración"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsOpen(true);
              }}
              className="flex-shrink-0 rounded-md p-1.5 text-[var(--color-sidebar-text)] transition-colors hover:text-brand"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Cerrar sesión"
              onClick={() => signOut()}
              className="flex-shrink-0 rounded-md p-1.5 text-[var(--color-sidebar-text)] transition-colors hover:text-brand"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Nav — scrollable middle section */}
        <SidebarNavAccordionProvider itemCount={sidebarItemCount}>
        <nav
          className="min-h-0 flex-1 overflow-y-auto px-3 py-4"
          aria-label="Navegación principal"
        >
          <div className="flex flex-col gap-1">
            {NAV_ENTRIES.map((entry) => {
              if ("group" in entry) {
                const items = entry.items.filter(isItemVisible);
                if (items.length === 0) return null;
                const groupActive = items.some((i) => pathname.startsWith(i.to));
                const groupId = groupIdFromLabel(entry.group);
                return (
                  <SidebarNavGroup key={entry.group} groupId={groupId} label={entry.group} isActive={groupActive}>
                    {items.map(({ to, label, icon: Icon, proOnly: proOnlyFlag }) => {
                      const locked = (proOnlyFlag ?? isProOnlyAdminRoute(to)) && plan !== "pro";
                      return (
                        <NavLink
                          key={to}
                          to={to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium transition-colors",
                              isActive
                                ? "bg-brand text-[var(--color-primary-foreground)]"
                                : "text-[var(--color-sidebar-text)] hover:bg-brand/10 hover:text-brand",
                            )
                          }
                        >
                          <Icon className="h-4 w-4 flex-shrink-0" />
                          <span className="flex-1">{label}</span>
                          {locked && <Lock className="h-3 w-3 opacity-50 flex-shrink-0" />}
                        </NavLink>
                      );
                    })}
                  </SidebarNavGroup>
                );
              }
              if (!isItemVisible(entry)) return null;
              const { to, label, icon: Icon } = entry;
              return (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-brand text-[var(--color-primary-foreground)]"
                        : "text-[var(--color-sidebar-text)] hover:bg-brand/10 hover:text-brand",
                    )
                  }
                >
                  <Icon className="h-4 w-4 flex-shrink-0" />
                  <span>{label}</span>
                </NavLink>
              );
            })}

            <SidebarNavGroup
              groupId="plan-pro"
              label="Plan Pro"
              isActive={PRO_NAV_ITEMS.some((item) => pathname.startsWith(item.to))}
            >
              {PRO_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-brand text-[var(--color-primary-foreground)]"
                        : "text-[var(--color-sidebar-text)] hover:bg-brand/10 hover:text-brand",
                    )
                  }
                >
                  <Icon className="h-4 w-4 flex-shrink-0" />
                  <span className="flex-1">{label}</span>
                  {plan !== "pro" && (
                    <Lock className="h-3 w-3 flex-shrink-0 opacity-50" />
                  )}
                </NavLink>
              ))}
            </SidebarNavGroup>
          </div>

          <SidebarCommandPaletteHint />
        </nav>
        </SidebarNavAccordionProvider>

        {/* Bottom: configuración + user (desktop) / plan badge (mobile) —
            el bloque de usuario en sí se movió arriba en mobile, ver más
            arriba; este PlanBadge sigue anclado abajo en ambos tamaños. */}
        <div className="flex-shrink-0 border-t border-[var(--color-sidebar-border)] p-3">
          <div className="mb-3 md:hidden">
            <PlanBadge variant="sidebar" />
          </div>
          <div className="hidden md:flex items-center gap-3 px-1 py-1">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
              {initials(displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {displayName}
              </p>
              {fullName && (
                <p className="truncate text-xs text-[var(--color-sidebar-text)]">{email}</p>
              )}
            </div>
            <button
              type="button"
              aria-label="Configuración"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsOpen(true);
              }}
              className="flex-shrink-0 rounded-md p-1.5 text-[var(--color-sidebar-text)] transition-colors hover:text-brand"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>

          <Button
            variant="outline"
            onClick={() => signOut()}
            className="mt-2 hidden w-full cursor-pointer justify-center gap-2 border-[var(--color-sidebar-border)] bg-transparent text-[var(--color-sidebar-text)] hover:bg-brand/10 hover:text-brand hover:border-brand md:flex"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </aside>

      {/* ── Main area ── */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top bar — stacked on mobile, single line on desktop */}
        <header className="flex flex-col gap-3 border-b border-border bg-[#EEF3F8] px-4 py-3 shadow-sm flex-shrink-0 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:min-h-20">
          {/* Mobile: title row + actions row (evita solapamiento) */}
          <div className="flex w-full min-w-0 flex-col gap-2 md:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="shrink-0 text-navy hover:text-brand"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú"
              >
                <Menu className="h-6 w-6" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate2">
                  Nodo Inmo · Gestión
                </p>
                <h1 className="truncate text-base font-bold text-navy">{title}</h1>
              </div>
              <IndicesBadge />
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <NotificationsBell />
              <NodoSwitcher product="inmo" />
            </div>
          </div>

          {/* Desktop / tablet: title + actions */}
          <div className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate2">
                Nodo Inmo · Gestión
              </p>
              <h1 className="truncate text-xl font-bold text-navy">{title}</h1>
            </div>
          </div>

          <PortalHeaderActions
            search={
              placeholder ? (
                <GlobalSearchInput placeholder={placeholder} />
              ) : undefined
            }
            metrics={
              <>
                <IndicesBadge />
                <PlanBadge />
              </>
            }
            notifications={<NotificationsBell />}
            trailing={<NodoSwitcher product="inmo" />}
          />
        </header>

        {/* Content area — extra bottom padding on mobile for the feedback nodo FAB */}
        <main className="flex-1 overflow-auto p-4 pb-24 sm:p-6 sm:pb-6">
          {billingGate.shouldRedirect ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <Lock className="h-10 w-10 text-slate2" />
              <p className="text-sm text-slate2 max-w-sm">
                {accessReason === "trial_expired"
                  ? "Tu período de prueba terminó. El nodo quedó pausado — suscribite para seguir usando Nodo Inmo."
                  : "No pudimos procesar tu último pago. El nodo quedó pausado hasta que regularices la suscripción."}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSettingsInitialTab("suscripcion");
                  setSettingsOpen(true);
                }}
              >
                Ver mi suscripción
              </Button>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {/* Profile editor */}
      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        currentName={fullName}
        email={email}
      />

      {/* Agency profile settings (admin-only) */}
      <Dialog open={agencyProfileOpen} onOpenChange={setAgencyProfileOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Datos de la agencia</DialogTitle>
            <DialogDescription>
              Información que aparece en el comprobante de liquidación.
            </DialogDescription>
          </DialogHeader>
          <AgencyProfileForm onSuccess={() => setAgencyProfileOpen(false)} />
        </DialogContent>
      </Dialog>

      {/* Global Config Settings Dialog */}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={(v) => {
          setSettingsOpen(v);
          if (!v) setSettingsInitialTab(undefined);
        }}
        initialTab={settingsInitialTab}
      />

      {/* Floating feedback node (only on Dashboard/Inicio) */}
      {pathname === "/admin/dashboard" && (
        <FeedbackFAB
          supabase={supabase}
          sourceNode="inmo"
          imgSrc={nodoBrandMarkUrl("brand/nodo-mark-white.png", import.meta.env.BASE_URL)}
        />
      )}
    </div>
    </InmoSettingsModuleProvider>
  );
}
