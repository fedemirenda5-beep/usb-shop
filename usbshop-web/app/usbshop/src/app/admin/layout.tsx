'use client';

import { useAdminSession } from '@/hooks/useAdminSession';
import { fetchApiResponse, getApiBaseUrl, getFriendlyApiError, resolveImageUrl } from '@/lib/api';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ADMIN_LIMITS } from './adminConfig';
import { NAV_MODULES } from './adminModules';
import { canAccessAdminModule } from './adminPermissions';
import styles from './admin.module.css';
import { ImeiReportDialog, type ImeiLookupResponse } from '@/components/ImeiReport';

interface AdminLayoutProps {
  children: React.ReactNode;
}

type ScannerProductPreview = {
  id: number;
  name: string;
  sku: string;
  barcode?: string | null;
  barcodes?: string[];
  price: number;
  price_list_1?: number | null;
  stock: number;
  imageUrl?: string | null;
  image_path?: string | null;
};

const getCurrentModule = (pathname: string | null) => {
  if (!pathname || !pathname.startsWith('/admin')) {
    return null;
  }
  return (
    [...NAV_MODULES]
      .sort((left, right) => right.href.length - left.href.length)
      .find((module) => pathname === module.href || pathname.startsWith(`${module.href}/`)) || null
  );
};

export default function AdminLayout({ children }: AdminLayoutProps) {
  const { user, logout, isLoading, error, refreshSession, isVerified } = useAdminSession();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [scannerPreviewError, setScannerPreviewError] = useState('');
  const [scannerPreviewProduct, setScannerPreviewProduct] = useState<ScannerProductPreview | null>(null);
  const [imeiReport, setImeiReport] = useState<ImeiLookupResponse | null>(null);
  const scannerRequestId = useRef(0);
  const scannerBufferRef = useRef('');
  const scannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentModule = getCurrentModule(pathname);
  const visibleModules = NAV_MODULES.filter((module) => canAccessAdminModule(user?.role, module.id));
  const isGenerateInvoicePage = Boolean(pathname?.startsWith('/admin/generar-comprobante'));
  const isDashboardPage = pathname === '/admin';
  const quickMobileModules = isDashboardPage
    ? visibleModules.filter((module) => module.id === 'pedidos')
    : visibleModules.slice(0, 4);
  const scannerPreviewImageUrl = scannerPreviewProduct
    ? resolveImageUrl(scannerPreviewProduct.imageUrl || scannerPreviewProduct.image_path, getApiBaseUrl())
    : null;

  const clearScannerTimer = () => {
    if (scannerTimeoutRef.current) {
      clearTimeout(scannerTimeoutRef.current);
      scannerTimeoutRef.current = null;
    }
  };

  const resetScannerBuffer = () => {
    scannerBufferRef.current = '';
    clearScannerTimer();
  };

  const isEditableTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return (
      target.isContentEditable ||
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    );
  };

  const loadScannerProducts = async (rawValue: string) => {
    const params = new URLSearchParams({
      q: rawValue.trim(),
      limit: String(ADMIN_LIMITS.scannerLookup),
    });
    const res = await fetchApiResponse(`/admin/products?${params.toString()}`);
    if (!res.ok) {
      throw new Error('No se pudieron cargar los productos para el lector');
    }
    const data = await res.json();
    return Array.isArray(data) ? (data as ScannerProductPreview[]) : [];
  };

  const findScannerProduct = (products: ScannerProductPreview[], rawValue: string) => {
    const normalizedValue = rawValue.trim().toLowerCase();
    if (!normalizedValue) return null;
    return (
      products.find((product) => (product.barcodes || [product.barcode]).some((barcode) => String(barcode || '').trim().toLowerCase() === normalizedValue)) ||
      products.find((product) => String(product.sku || '').trim().toLowerCase() === normalizedValue) ||
      products.find((product) => String(product.id) === normalizedValue) ||
      null
    );
  };

  useEffect(() => {
    if (!isLoading && isVerified && !user && !error) {
      const targetPath =
        typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
          ? `${window.location.pathname}${window.location.search || ''}`
          : pathname?.startsWith('/admin')
            ? pathname
            : '/admin';
      router.replace(`/login?from=${encodeURIComponent(targetPath)}`);
    }
  }, [user, isLoading, isVerified, error, pathname, router]);

  useEffect(() => {
    if (!user) return;
    const restricted = currentModule && !canAccessAdminModule(user.role, currentModule.id) ? currentModule : null;
    if (restricted) {
      router.replace('/admin');
    }
  }, [pathname, router, user]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen || window.innerWidth > 768) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!isDashboardPage) {
      setScannerPreviewProduct(null);
    }
  }, [isDashboardPage]);

  useEffect(() => {
    setScannerPreviewError('');
  }, [pathname]);

  useEffect(() => {
    if (!scannerPreviewError) return;
    const timeout = window.setTimeout(() => setScannerPreviewError(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [scannerPreviewError]);

  useEffect(() => {
    if (!user || isGenerateInvoicePage) {
      resetScannerBuffer();
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (isEditableTarget(event.target)) return;

      if (event.key === 'Escape') {
        scannerRequestId.current += 1;
        setImeiReport(null);
        setScannerPreviewError('');
        setScannerPreviewProduct(null);
        resetScannerBuffer();
        return;
      }

      if (event.key === 'Enter') {
        const scannedValue = scannerBufferRef.current.trim();
        resetScannerBuffer();
        if (!scannedValue) return;
        const requestId = ++scannerRequestId.current;
        void (async () => {
          try {
            setScannerPreviewError('');
            setImeiReport(null);
            if (/^\d{14,17}$/.test(scannedValue)) {
              const res = await fetchApiResponse(`/admin/imei-lookup?${new URLSearchParams({ q: scannedValue })}`);
              if (!res.ok) throw new Error('No se pudo consultar el IMEI. Volvé a escanear para intentar nuevamente.');
              const data = await res.json() as ImeiLookupResponse;
              if (requestId !== scannerRequestId.current) return;
              if (data.found) {
                setScannerPreviewProduct(null);
                setImeiReport(data);
                return;
              }
            }
            const products = await loadScannerProducts(scannedValue);
            if (requestId !== scannerRequestId.current) return;
            const matchedProduct = findScannerProduct(products, scannedValue);
            if (!matchedProduct) {
              setScannerPreviewProduct(null);
              setScannerPreviewError(`No existe un producto con el codigo "${scannedValue}"`);
              return;
            }
            if (isDashboardPage) {
              setScannerPreviewProduct(matchedProduct);
              return;
            }
            setScannerPreviewProduct(null);
            router.push(`/admin/productos?edit=${matchedProduct.id}`);
          } catch (scanError) {
            if (requestId !== scannerRequestId.current) return;
            setScannerPreviewProduct(null);
            setScannerPreviewError(getFriendlyApiError(scanError, 'No se pudo resolver el producto escaneado'));
          }
        })();
        return;
      }

      if (event.key.length !== 1) return;
      scannerBufferRef.current += event.key;
      clearScannerTimer();
      scannerTimeoutRef.current = setTimeout(() => {
        scannerBufferRef.current = '';
        scannerTimeoutRef.current = null;
      }, 250);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      scannerRequestId.current += 1;
      window.removeEventListener('keydown', handleKeyDown);
      resetScannerBuffer();
    };
  }, [user, isDashboardPage, isGenerateInvoicePage, router]);

  if (!isVerified && error) {
    return (
      <div className={styles.loading}>
        <p role="alert">{error}</p>
        <button type="button" onClick={() => void refreshSession()}>Reintentar conexion</button>
      </div>
    );
  }

  if (isLoading || !isVerified) {
    return (
      <div className={styles.loading}>
        <p>Cargando...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={styles.loading}>
        <p>{error || 'Redirigiendo al login...'}</p>
      </div>
    );
  }

  return (
    <div className={styles.adminContainer}>
      {imeiReport && <ImeiReportDialog result={imeiReport} onClose={() => { scannerRequestId.current += 1; setImeiReport(null); }} />}
      <button
        type="button"
        className={`${styles.sidebarBackdrop} ${sidebarOpen ? styles.sidebarBackdropVisible : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-label="Cerrar menu"
        tabIndex={sidebarOpen ? 0 : -1}
        disabled={!sidebarOpen}
      />
      <aside id="admin-sidebar" className={`${styles.sidebar} ${sidebarOpen ? styles.open : ''}`}>
        <div className={styles.sidebarHeader}>
          <Link href="/admin" prefetch={false} className={styles.brandBlock}>
            <div className={styles.brandLogoFrame}>
              <img src="/logo-small.jpeg" alt="USB Shop" className={styles.brandLogo} />
            </div>
            <div className={styles.brandCopy}>
              <strong>USB Shop</strong>
              <span>Panel Administrativo</span>
            </div>
          </Link>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar sidebar"
            aria-controls="admin-sidebar"
            aria-expanded={sidebarOpen}
          >
            ×
          </button>
        </div>

        <nav className={styles.sidebarNav}>
          <Link
            href="/admin"
            prefetch={false}
            className={`${styles.navItem} ${pathname === '/admin' ? styles.navItemActive : ''}`}
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth <= 768) {
                setSidebarOpen(false);
              }
            }}
          >
            Dashboard
          </Link>
          {visibleModules.map((module) => (
            <Link
              key={module.id}
              href={module.href}
              prefetch={false}
              className={`${styles.navItem} ${
                pathname === module.href || pathname?.startsWith(`${module.href}/`) ? styles.navItemActive : ''
              }`}
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth <= 768) {
                  setSidebarOpen(false);
                }
              }}
            >
              {module.navLabel}
            </Link>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userInfo}>
            <p className={styles.username}>{user?.username}</p>
            <p className={styles.role}>{user?.role}</p>
          </div>
          <button onClick={logout} className={styles.logoutBtn}>
            Cerrar sesion
          </button>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.navbar}>
          <button
            type="button"
            className={styles.hamburger}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Abrir menu"
            aria-controls="admin-sidebar"
            aria-expanded={sidebarOpen}
          >
            <span className={styles.hamburgerIcon} aria-hidden="true">|||</span>
            <span className={styles.hamburgerLabel}>Menu</span>
          </button>
          <div className={styles.navbarTitle}>
            <strong>USB Shop</strong>
            <span>Gestion central del negocio</span>
          </div>
          <div className={styles.navbarRight}>
            {error ? (
              <button type="button" className={styles.hamburger} onClick={() => void refreshSession()}>
                Reintentar sesion
              </button>
            ) : null}
            <div className={styles.userBadge}>
              <span className={styles.userLabel}>Sesion</span>
              <strong className={styles.user}>{user?.username}</strong>
            </div>
          </div>
        </header>

        <div className={styles.mobileAccessBar}>
          <div className={styles.mobileAccessHeader}>
            <div className={styles.mobileAccessCurrent}>
              <span>Panel actual</span>
              <strong>{currentModule?.title ?? 'Dashboard'}</strong>
            </div>
            <button
              type="button"
              className={styles.mobileMenuButton}
              onClick={() => setSidebarOpen(true)}
              aria-controls="admin-sidebar"
              aria-expanded={sidebarOpen}
            >
              Ver menu
            </button>
          </div>
          <div className={styles.mobileQuickNav} aria-label="Accesos rapidos del admin">
            {quickMobileModules.map((module) => (
              <Link
                key={module.id}
                href={module.href}
                prefetch={false}
                className={`${styles.mobileQuickLink} ${
                  pathname === module.href || pathname?.startsWith(`${module.href}/`) ? styles.mobileQuickLinkActive : ''
                }`}
              >
                {module.navLabel}
              </Link>
            ))}
          </div>
        </div>

        <main className={styles.content}>
          <div className={styles.contentInner}>
            {scannerPreviewError ? (
              <div className={styles.scannerToastError}>{scannerPreviewError}</div>
            ) : null}
            {isDashboardPage && scannerPreviewProduct ? (
              <section className={styles.scannerPreviewCard} aria-label="Vista previa del producto escaneado">
                <div className={styles.scannerPreviewMedia}>
                  {scannerPreviewImageUrl ? (
                    <img
                      src={scannerPreviewImageUrl}
                      alt={scannerPreviewProduct.name}
                    />
                  ) : (
                    <span>Sin imagen</span>
                  )}
                </div>
                <div className={styles.scannerPreviewBody}>
                  <span className={styles.scannerPreviewEyebrow}>Producto escaneado</span>
                  <strong>{scannerPreviewProduct.name}</strong>
                  <span className={styles.scannerPreviewMeta}>
                    #{scannerPreviewProduct.id} · {scannerPreviewProduct.sku || 'Sin SKU'} · Cod. {(scannerPreviewProduct.barcodes || [scannerPreviewProduct.barcode]).filter(Boolean).join(', ') || '-'}
                  </span>
                  <div className={styles.scannerPreviewStats}>
                    <div>
                      <span>Stock disponible</span>
                      <strong>{scannerPreviewProduct.stock}</strong>
                    </div>
                    <div>
                      <span>Precio de venta</span>
                      <strong>
                        {new Intl.NumberFormat('es-AR', {
                          style: 'currency',
                          currency: 'ARS',
                          maximumFractionDigits: 0,
                        }).format(Number(scannerPreviewProduct.price || 0))}
                      </strong>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.scannerPreviewClose}
                  onClick={() => setScannerPreviewProduct(null)}
                  aria-label="Ocultar vista previa"
                >
                  Ocultar
                </button>
              </section>
            ) : null}
            {error && <div role="status" className={styles.sessionConnectionNotice}>
              La conexión se interrumpió. Estamos intentando recuperarla; lo que estabas completando sigue en pantalla.
              <button type="button" onClick={() => void refreshSession()}>Reintentar conexión</button>
            </div>}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
