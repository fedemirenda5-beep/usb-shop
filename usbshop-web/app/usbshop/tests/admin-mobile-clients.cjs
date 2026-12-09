// Verify customer management remains readable and operable on narrow touch screens.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TEST_WEB_URL || 'http://127.0.0.1:3012';
const customer = {
  id: 17,
  name: 'Distribuidora de accesorios y tecnología del centro',
  is_active: true,
  email: 'cliente@example.com',
  phone: '2361234567',
  sale_mode: 'CONTADO',
  locality: 'Junín',
  address: 'Av. Principal 123',
  tax_condition: 'CONSUMIDOR_FINAL',
  cuit: '20301234567',
  seller_id: 1,
  zone: 'Centro',
  balance: 45000,
  invoice_count: 4,
  monthly_sales_total: 123000,
  monthly_purchase_count: 3,
  days_without_purchase: 2,
  accountHistory: false,
  documents: [],
  movements: [],
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      const reply = json => route.fulfill({
        json,
        headers: {
          'access-control-allow-origin': base,
          'access-control-allow-credentials': 'true',
        },
      });
      if (url.pathname === '/usbshop-config.json') {
        return reply({ apiBaseUrl: 'http://127.0.0.1:8000' });
      }
      if (url.pathname === '/auth/me') {
        return reply({ id: 1, username: 'mobile-test', role: 'admin' });
      }
      if (url.origin === 'http://127.0.0.1:8000') {
        if (url.pathname === '/admin/backoffice-customers') return reply([customer]);
        if (url.pathname === '/admin/backoffice-customers/17') return reply(customer);
        if (url.pathname === '/admin/backoffice-customer-zones') return reply(['Centro']);
        if (url.pathname === '/admin/sellers') return reply([{ id: 1, name: 'Vendedor de prueba', is_active: true }]);
        if (url.pathname === '/admin/buyer-accounts') return reply([]);
        return reply({});
      }
      return route.continue();
    });

    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/admin/clientes/`, { waitUntil: 'domcontentloaded' });
    const card = page.locator('[class*="mobileCustomerCard"]').first();
    await card.waitFor();

    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(100);
      const layout = await page.evaluate(() => {
        const cardElement = document.querySelector('[class*="mobileCustomerCard"]');
        const name = cardElement?.querySelector('button');
        return {
          viewport: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          cardWidth: cardElement?.getBoundingClientRect().width || 0,
          nameWidth: name?.getBoundingClientRect().width || 0,
          actions: [...(cardElement?.querySelectorAll('[class*="mobileCustomerActions"] button') || [])]
            .map(button => button.getBoundingClientRect().height),
          tableVisible: Boolean(document.querySelector('[class*="tableWrap"]')?.getClientRects().length),
        };
      });
      assert.equal(layout.documentWidth, width, `${width}px has no page-level horizontal overflow`);
      assert(layout.cardWidth > 0 && layout.cardWidth <= width, `${width}px customer card fits the viewport`);
      assert(layout.nameWidth > 0, `${width}px customer name remains visible`);
      assert(layout.actions.every(height => height >= 44), `${width}px customer actions have touch-sized targets`);
      assert.equal(layout.tableVisible, false, `${width}px uses the mobile customer cards`);
    }

    await page.setViewportSize({ width: 1366, height: 900 });
    assert.equal(await card.isVisible(), false, 'desktop keeps the existing customer table');
    assert.equal(await page.locator('[class*="tableWrap"]').isVisible(), true, 'desktop customer table remains visible');

    await page.setViewportSize({ width: 390, height: 844 });
    await card.getByRole('button', { name: 'Ver ficha', exact: true }).tap();
    await page.getByText('Cliente activo', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cambiar cliente', exact: true }).tap();
    await card.getByRole('button', { name: 'Editar', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Editar cliente' }).waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).tap();
    await page.getByRole('dialog', { name: 'Editar cliente' }).waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
    console.log('PASS mobile customer cards, touch actions, customer detail and edit modal');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
