'use client';

import {
  CaretLeft,
  ChatCircleText,
  CircleNotch,
  CoffeeBean,
  Gauge,
  Gear,
  type Icon as PhosphorIcon,
  List,
  Receipt,
  SignOut,
  Stack,
  Storefront,
  Tag,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  useDialogFocusRestore,
  useDialogKeyTrap,
} from '@/components/admin/dialog-utils';
import { createSupabaseBrowserClient } from '@/lib/auth/supabase-browser';

export interface AdminShellProps {
  children: ReactNode;
  showBetaLogs: boolean;
  adminName?: string;
  adminEmail?: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: PhosphorIcon;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/admin') {
    return pathname === '/admin';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function buildNavGroups(showBetaLogs: boolean): NavGroup[] {
  const groups: NavGroup[] = [
    {
      title: 'Operasional',
      items: [
        { href: '/admin', label: 'Ringkasan', icon: Gauge },
        { href: '/admin/orders', label: 'Pesanan', icon: Receipt },
        { href: '/admin/settings', label: 'Pengaturan Toko', icon: Gear },
      ],
    },
    {
      title: 'Katalog',
      items: [
        { href: '/admin/products', label: 'Produk & Harga', icon: CoffeeBean },
        { href: '/admin/stock-logs', label: 'Buku Besar Stok', icon: Stack },
        { href: '/admin/vouchers', label: 'Voucher & Promo', icon: Tag },
      ],
    },
    {
      title: 'Pelanggan',
      items: [{ href: '/admin/members', label: 'Member B2B', icon: UsersThree }],
    },
  ];

  if (showBetaLogs) {
    groups.push({
      title: 'Staging',
      items: [
        {
          href: '/admin/beta-logs',
          label: 'Log Notifikasi Beta',
          icon: ChatCircleText,
        },
      ],
    });
  }

  return groups;
}

function BrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="32"
        height="32"
        rx="8"
        fill="var(--ptw-espresso-950)"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="7.5"
        ry="5"
        transform="rotate(-24 16 16)"
        fill="var(--ptw-cream-100)"
      />
      <path
        d="M11 18.5C14.5 16.8 17.5 15.2 21 13.5"
        stroke="var(--ptw-crema-300)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavLinkPendingIndicator({ collapsed }: { collapsed: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <CircleNotch
      size={14}
      weight="bold"
      aria-hidden="true"
      className={`shrink-0 text-[var(--ptw-crema-300)] motion-safe:animate-spin ${
        collapsed ? 'absolute right-1.5 top-1.5' : 'ml-auto'
      }`}
    />
  );
}

function NavListContent({
  groups,
  pathname,
  collapsed,
  adminName,
  adminEmail,
  onNavigate,
}: {
  groups: NavGroup[];
  pathname: string;
  collapsed: boolean;
  adminName?: string;
  adminEmail?: string;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const prefetchedAtRef = useRef<Map<string, number>>(new Map());

  const prefetchOnIntent = useCallback(
    (href: string) => {
      const now = Date.now();
      const last = prefetchedAtRef.current.get(href) ?? 0;
      if (now - last < 20_000) return;
      prefetchedAtRef.current.set(href, now);
      router.prefetch(href);
    },
    [router],
  );

  return (
    <div className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto overscroll-contain px-3 py-4">
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p
              className={
                collapsed
                  ? 'sr-only'
                  : 'px-3 pb-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ptw-sand-300)]/75'
              }
            >
              {group.title}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = isRouteActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      onMouseEnter={() => prefetchOnIntent(item.href)}
                      onFocus={() => prefetchOnIntent(item.href)}
                      onClick={onNavigate}
                      className={`ptw-btn-press relative flex min-h-[44px] items-center overflow-hidden rounded-[var(--ptw-radius-md)] px-3 py-2 text-sm transition-[background-color,color,box-shadow,gap] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        active
                          ? 'bg-[var(--ptw-crema-300)]/14 font-semibold text-[var(--ptw-ivory-50)] ring-1 ring-inset ring-[var(--ptw-crema-300)]/25'
                          : 'font-medium text-[var(--ptw-cream-100)]/82 hover:bg-white/[0.06] hover:text-[var(--ptw-ivory-50)]'
                      } ${collapsed ? 'justify-center gap-0 px-2' : 'gap-2.5'}`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-2.5 left-0 top-2.5 w-[2.5px] rounded-r-full bg-[var(--ptw-crema-300)]"
                        />
                      )}
                      <Icon
                        size={18}
                        weight={active ? 'fill' : 'regular'}
                        aria-hidden="true"
                        className={
                          active
                            ? 'shrink-0 text-[var(--ptw-crema-300)]'
                            : 'shrink-0 text-[var(--ptw-sand-200)]/80'
                        }
                      />
                      <span
                        aria-hidden={collapsed || undefined}
                        className={`overflow-hidden truncate whitespace-nowrap transition-[opacity,transform,max-width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          collapsed
                            ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0'
                            : 'max-w-[180px] translate-x-0 opacity-100'
                        }`}
                      >
                        {item.label}
                      </span>
                      <NavLinkPendingIndicator collapsed={collapsed} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="space-y-2.5 border-t border-[var(--ptw-cream-100)]/14 pt-4">
        <Link
          href="/"
          title={collapsed ? 'Lihat Toko' : undefined}
          aria-label={collapsed ? 'Lihat Toko' : undefined}
          onClick={onNavigate}
          className={`flex min-h-[44px] items-center overflow-hidden rounded-[var(--ptw-radius-md)] border border-[var(--ptw-crema-300)]/25 bg-[var(--ptw-espresso-950)]/45 px-3 py-2 text-sm font-medium text-[var(--ptw-cream-100)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[background-color,border-color,color,gap] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--ptw-crema-300)]/45 hover:bg-[var(--ptw-espresso-950)]/75 hover:text-[var(--ptw-ivory-50)] ${
            collapsed ? 'justify-center gap-0 px-2' : 'gap-2.5'
          }`}
        >
          <Storefront size={19} aria-hidden="true" className="shrink-0 text-[var(--ptw-crema-300)]" />
          <span
            aria-hidden={collapsed || undefined}
            className={`overflow-hidden truncate whitespace-nowrap transition-[opacity,transform,max-width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed
                ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0'
                : 'max-w-[160px] translate-x-0 opacity-100'
            }`}
          >
            Lihat Toko
          </span>
        </Link>

        <button
          type="button"
          title={collapsed ? 'Keluar' : undefined}
          aria-label={collapsed ? 'Keluar' : undefined}
          onClick={async () => {
            onNavigate?.();
            try {
              const supabase = createSupabaseBrowserClient();
              await supabase.auth.signOut();
            } catch {
              // Proceed to storefront even if sign-out request fails transiently.
            } finally {
              window.location.href = '/';
            }
          }}
          className={`flex w-full min-h-[44px] items-center overflow-hidden rounded-[var(--ptw-radius-md)] border border-red-400/25 bg-[var(--ptw-espresso-950)]/35 px-3 py-2 text-sm font-medium text-red-200 transition-[background-color,border-color,color,gap] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-red-300/50 hover:bg-red-950/50 hover:text-red-100 ${
            collapsed ? 'justify-center gap-0 px-2' : 'gap-2.5'
          }`}
        >
          <SignOut size={19} aria-hidden="true" className="shrink-0" />
          <span
            aria-hidden={collapsed || undefined}
            className={`overflow-hidden truncate whitespace-nowrap transition-[opacity,transform,max-width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed
                ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0'
                : 'max-w-[160px] translate-x-0 opacity-100'
            }`}
          >
            Keluar
          </span>
        </button>

        {!collapsed && (adminName || adminEmail) && (
          <div className="flex items-center gap-2.5 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-cream-100)]/10 bg-[var(--ptw-espresso-950)]/65 px-3 py-2.5 text-xs shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ptw-crema-300)]/20 font-semibold text-[var(--ptw-gold-200)] ring-1 ring-inset ring-[var(--ptw-crema-300)]/35"
            >
              {(adminName || adminEmail || 'A').charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--ptw-ivory-50)]">
                {adminName || 'Admin Patawi'}
              </p>
              {adminEmail && (
                <p className="mt-0.5 truncate text-[var(--ptw-sand-200)]/85">
                  {adminEmail}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MobileAdminDrawer({
  groups,
  pathname,
  adminName,
  adminEmail,
  triggerElement,
  open,
  onCaptureOpener,
  onClose,
}: {
  groups: NavGroup[];
  pathname: string;
  adminName?: string;
  adminEmail?: string;
  triggerElement: HTMLElement | null;
  open: boolean;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const dataState = open && entered ? 'open' : 'closed';

  useDialogKeyTrap({
    dialogRef,
    initialFocusRef: closeBtnRef,
    triggerElement,
    onCaptureOpener,
    onClose,
  });

  return (
    <div
      className={`fixed inset-0 z-50 flex md:hidden ${
        open ? '' : 'pointer-events-none'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup menu navigasi admin"
        onClick={onClose}
        data-state={dataState}
        className="ptw-drawer-backdrop fixed inset-0 bg-[var(--color-bg-anchor-deep)]/65"
      />
      <div
        id="admin-mobile-drawer"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigasi Admin"
        data-state={dataState}
        className="ptw-drawer-left ptw-admin-sidebar relative z-10 flex h-full w-72 max-w-[85vw] flex-col text-[var(--ptw-cream-100)] shadow-[0_8px_32px_rgba(22,12,7,0.45)]"
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--ptw-cream-100)]/12 px-4">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div className="leading-tight">
              <p className="font-display text-base font-bold text-[var(--ptw-ivory-50)]">
                PATAWI
              </p>
              <p className="text-xs text-[var(--ptw-sand-200)]">
                Konsol Admin
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Tutup menu navigasi admin"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--ptw-radius-md)] text-[var(--ptw-cream-100)] transition-colors duration-150 hover:bg-[var(--ptw-espresso-950)]/60"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Menu Admin Mobile"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <NavListContent
            groups={groups}
            pathname={pathname}
            collapsed={false}
            adminName={adminName}
            adminEmail={adminEmail}
            onNavigate={onClose}
          />
        </nav>
      </div>
    </div>
  );
}

export function AdminShell({
  children,
  showBetaLogs,
  adminName,
  adminEmail,
}: AdminShellProps) {
  const pathname = usePathname() ?? '/admin';
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobileMounted, setIsMobileMounted] = useState(false);
  const [drawerTrigger, setDrawerTrigger] = useState<HTMLElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const captureOpener = useDialogFocusRestore(isMobileOpen, drawerTrigger);
  const groups = buildNavGroups(showBetaLogs);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const closeMobile = useCallback(() => {
    setIsMobileOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setIsMobileMounted(false);
      closeTimerRef.current = null;
    }, 200);
  }, []);

  const openMobile = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setDrawerTrigger(mobileTriggerRef.current);
    setIsMobileMounted(true);
    setIsMobileOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] md:flex-row">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--ptw-radius-md)] focus:bg-[var(--btn-primary-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--btn-primary-fg)]"
      >
        Lewati ke konten utama
      </a>

      <aside
        aria-label="Navigasi Admin"
        className={`ptw-admin-sidebar hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:border-r md:border-[var(--ptw-espresso-950)] md:text-[var(--ptw-cream-100)] md:transition-[width] md:duration-[460ms] md:ease-[cubic-bezier(0.22,1,0.36,1)] md:will-change-[width] motion-reduce:transition-none ${
          isCollapsed ? 'md:w-20' : 'md:w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-[var(--ptw-cream-100)]/12 px-3 ${
            isCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!isCollapsed && (
            <Link
              href="/admin"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--ptw-radius-sm)] px-1"
            >
              <BrandMark />
              <span className="flex flex-col leading-tight">
                <span className="font-display text-base font-bold text-[var(--ptw-ivory-50)]">
                  PATAWI
                </span>
                <span className="text-xs text-[var(--ptw-sand-200)]">
                  Konsol Admin
                </span>
              </span>
            </Link>
          )}

          <button
            type="button"
            aria-expanded={!isCollapsed}
            aria-controls="admin-sidebar-nav"
            aria-label={
              isCollapsed ? 'Perluas bilah samping' : 'Ciutkan bilah samping'
            }
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="ptw-btn-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--ptw-radius-md)] text-[var(--ptw-cream-100)] transition-colors duration-150 hover:bg-white/[0.08]"
          >
            <CaretLeft
              size={18}
              weight="bold"
              aria-hidden="true"
              className={`transition-transform duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isCollapsed ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>
        </div>

        <nav
          id="admin-sidebar-nav"
          aria-label="Menu Admin"
          className="flex flex-1 flex-col overflow-hidden"
        >
          <NavListContent
            groups={groups}
            pathname={pathname}
            collapsed={isCollapsed}
            adminName={adminName}
            adminEmail={adminEmail}
          />
        </nav>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--ptw-espresso-950)] bg-[var(--ptw-espresso-900)] px-4 text-[var(--ptw-cream-100)] md:hidden">
        <Link
          href="/admin"
          className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--ptw-radius-sm)]"
        >
          <BrandMark />
          <span className="font-display text-base font-bold text-[var(--ptw-ivory-50)]">
            PATAWI Admin
          </span>
        </Link>

        <button
          ref={mobileTriggerRef}
          type="button"
          aria-expanded={isMobileOpen}
          aria-controls="admin-mobile-drawer"
          aria-label="Buka menu navigasi admin"
          onClick={openMobile}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--ptw-radius-md)] border border-[var(--ptw-sand-200)]/35 bg-[var(--ptw-espresso-950)]/45 px-3 text-sm font-semibold text-[var(--ptw-ivory-50)] transition-colors duration-150 hover:bg-[var(--ptw-espresso-950)]/75"
        >
          <List size={18} weight="bold" aria-hidden="true" />
          <span>Menu</span>
        </button>
      </header>

      {isMobileMounted && (
        <MobileAdminDrawer
          groups={groups}
          pathname={pathname}
          adminName={adminName}
          adminEmail={adminEmail}
          triggerElement={drawerTrigger}
          open={isMobileOpen}
          onCaptureOpener={captureOpener}
          onClose={closeMobile}
        />
      )}

      <main
        id="admin-main-content"
        className="ptw-roastery-bg min-w-0 flex-1 scroll-pt-16 px-4 py-6 sm:px-6 lg:px-8 lg:py-7 md:scroll-pt-6"
      >
        <div className="mx-auto w-full max-w-6xl space-y-6">{children}</div>
      </main>
    </div>
  );
}
