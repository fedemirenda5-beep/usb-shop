'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchApiResponse, getApiBaseUrl, loadRuntimeConfig } from '@/lib/api';
import { formatArgentinaDateTime } from '@/lib/datetime';
import styles from './gastos.module.css';

type Expense = {
  id: number;
  category: string;
  amount: number;
  description?: string | null;
  created_at?: string | null;
};

type ExpenseFormState = {
  category: string;
  amount: string;
  description: string;
};

type AnalyticsMonthCategory = {
  category: string;
  total: number;
};

type AnalyticsMonth = {
  month: string;
  label: string;
  total: number;
  count: number;
  categories: AnalyticsMonthCategory[];
};

type ExpenseAnalytics = {
  months: AnalyticsMonth[];
  total: number;
  count: number;
  range: { start_month: string; end_month: string };
};

const suggestedCategories = [
  'Arreglo de vehiculos',
  'Alquiler',
  'Pago de sueldos',
  'Servicios',
  'Combustible',
  'Impuestos',
  'Mantenimiento',
  'Envios',
  'Otros',
];

const emptyExpenseForm = (): ExpenseFormState => ({
  category: '',
  amount: '',
  description: '',
});

const money = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value || 0);

const compactMoney = (value: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value || 0);

export default function GastosPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<ExpenseFormState>(emptyExpenseForm);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [analytics, setAnalytics] = useState<ExpenseAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');
  const [analyticsMonths, setAnalyticsMonths] = useState(12);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [firstCompareMonth, setFirstCompareMonth] = useState('');
  const [secondCompareMonth, setSecondCompareMonth] = useState('');

  const loadExpenses = useCallback(async (filters?: { startDate?: string; endDate?: string }) => {
    try {
      setLoading(true);
      setError('');
      await loadRuntimeConfig();
      const params = new URLSearchParams({ limit: '200' });
      if (filters?.startDate) params.set('start_date', filters.startDate);
      if (filters?.endDate) params.set('end_date', filters.endDate);
      const res = await fetch(`${getApiBaseUrl()}/admin/expenses?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.detail || 'No se pudieron cargar los gastos');
      }
      const data = await res.json();
      setExpenses(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando gastos');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnalytics = useCallback(async (months: number) => {
    try {
      setAnalyticsLoading(true);
      setAnalyticsError('');
      const res = await fetchApiResponse(`/admin/expenses/analytics?months=${months}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.detail || 'No se pudo cargar el análisis de gastos');
      }
      const data = (await res.json()) as ExpenseAnalytics;
      setAnalytics(data);
      const latestMonth = data.months[data.months.length - 1]?.month || '';
      const previousMonth = data.months[data.months.length - 2]?.month || latestMonth;
      setSelectedMonth((current) => (
        data.months.some((month) => month.month === current) ? current : latestMonth
      ));
      setFirstCompareMonth((current) => (
        data.months.some((month) => month.month === current) ? current : previousMonth
      ));
      setSecondCompareMonth((current) => (
        data.months.some((month) => month.month === current) ? current : latestMonth
      ));
    } catch (err) {
      setAnalyticsError(err instanceof Error ? err.message : 'Error cargando análisis');
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    void loadAnalytics(analyticsMonths);
  }, [analyticsMonths, loadAnalytics]);

  const handleFormChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const amount = Number(form.amount.toString().replace(',', '.'));
      if (!form.category.trim()) {
        throw new Error('La categoria es obligatoria');
      }
      if (Number.isNaN(amount) || amount <= 0) {
        throw new Error('El monto debe ser un numero mayor a 0');
      }
      await loadRuntimeConfig();
      const res = await fetch(`${getApiBaseUrl()}/admin/expenses`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: form.category.trim(),
          amount,
          description: form.description.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.detail || 'No se pudo guardar el gasto');
      }
      setForm(emptyExpenseForm());
      await Promise.all([loadExpenses({ startDate, endDate }), loadAnalytics(analyticsMonths)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando gasto');
    } finally {
      setSaving(false);
    }
  };

  const handleFilterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadExpenses({ startDate, endDate });
  };

  const handleClearFilters = async () => {
    setStartDate('');
    setEndDate('');
    await loadExpenses();
  };

  const monthlyMax = useMemo(
    () => Math.max(1, ...(analytics?.months.map((item) => item.total) || [1])),
    [analytics]
  );

  const selectedMonthData = analytics?.months.find((month) => month.month === selectedMonth);
  const firstMonthData = analytics?.months.find((month) => month.month === firstCompareMonth);
  const secondMonthData = analytics?.months.find((month) => month.month === secondCompareMonth);
  const categoryComparison = useMemo(() => {
    const totals = new Map<string, { category: string; first: number; second: number }>();
    (firstMonthData?.categories || []).forEach((item) => {
      totals.set(item.category, { category: item.category, first: item.total, second: 0 });
    });
    (secondMonthData?.categories || []).forEach((item) => {
      const existing = totals.get(item.category);
      totals.set(item.category, {
        category: item.category,
        first: existing?.first || 0,
        second: item.total,
      });
    });
    return [...totals.values()]
      .map((item) => ({ ...item, difference: item.second - item.first }))
      .sort((a, b) => Math.max(b.first, b.second) - Math.max(a.first, a.second));
  }, [firstMonthData, secondMonthData]);
  const categoryCompareMax = Math.max(
    1,
    ...categoryComparison.flatMap((item) => [item.first, item.second])
  );

  return (
    <div className={styles.page}>
      <section className={styles.header}>
        <div>
          <h1>Gastos</h1>
          <p>Registra egresos y analiza su evolución mensual para detectar cambios importantes rápido.</p>
        </div>
      </section>

      {error ? <div className={styles.errorBox}>{error}</div> : null}
      {analyticsError ? <div className={styles.errorBox}>{analyticsError}</div> : null}

      <section className={styles.analyticsGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Gastos por mes</h2>
              <p>Seleccioná un mes en el gráfico o en el detalle.</p>
            </div>
            <label className={styles.inlineSelect}>
              Mostrar
              <select
                value={analyticsMonths}
                onChange={(e) => setAnalyticsMonths(Number(e.target.value))}
                disabled={analyticsLoading}
              >
                <option value={6}>Últimos 6 meses</option>
                <option value={12}>Últimos 12 meses</option>
              </select>
            </label>
          </div>

          {analyticsLoading ? (
            <div className={styles.empty}>Cargando análisis...</div>
          ) : !analytics || analytics.months.length === 0 ? (
            <div className={styles.empty}>No hay datos para mostrar.</div>
          ) : (
            <>
              <div className={styles.chartWrap} role="group" aria-label="Gastos por mes">
                {analytics.months.map((item) => (
                  <button
                    key={item.month}
                    type="button"
                    className={`${styles.chartColumn} ${item.month === selectedMonth ? styles.chartColumnSelected : ''}`}
                    aria-pressed={item.month === selectedMonth}
                    aria-label={`${item.label}: ${money(item.total)}`}
                    onClick={() => setSelectedMonth(item.month)}
                  >
                    <div className={styles.chartBarArea}>
                      <span className={styles.chartValue}>{item.total > 0 ? compactMoney(item.total) : ''}</span>
                      <div
                        className={styles.chartBar}
                        style={{ height: `${Math.max(item.total > 0 ? 6 : 2, (item.total / monthlyMax) * 100)}%` }}
                        title={`${item.label}: ${money(item.total)}`}
                      />
                    </div>
                    <span className={styles.chartLabel}>{item.label}</span>
                  </button>
                ))}
              </div>
              <div className={styles.chartLegend}>
                <span>Importe total de cada mes</span>
                <span>Mes seleccionado: {selectedMonthData ? money(selectedMonthData.total) : money(0)}</span>
              </div>
            </>
          )}
        </article>

        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Detalle del mes</h2>
              <p>Total distribuido por rubro.</p>
            </div>
            <label className={styles.inlineSelect}>
              Mes
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                disabled={analyticsLoading || !analytics?.months.length}
              >
                {(analytics?.months || []).map((month) => (
                  <option key={month.month} value={month.month}>{month.label}</option>
                ))}
              </select>
            </label>
          </div>

          {analyticsLoading ? (
            <div className={styles.empty}>Cargando detalle...</div>
          ) : !selectedMonthData || selectedMonthData.categories.length === 0 ? (
            <div className={styles.empty}>No hay gastos registrados en este mes.</div>
          ) : (
            <>
              <div className={styles.monthSummary}>
                <strong>{money(selectedMonthData.total)}</strong>
                <span>{selectedMonthData.count} gastos en total</span>
              </div>
              <div className={styles.monthCategoryList}>
                {selectedMonthData.categories.map((item) => (
                  <div className={styles.monthCategory} key={item.category}>
                    <div className={styles.monthCategoryHeading}>
                      <span>{item.category}</span>
                      <strong>{money(item.total)}</strong>
                    </div>
                    <div className={styles.monthCategoryTrack}>
                      <span style={{ width: `${selectedMonthData.total > 0 ? (item.total / selectedMonthData.total) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </article>

        <article className={`${styles.panel} ${styles.widePanel}`}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Comparar dos meses</h2>
              <p>Importes por rubro y diferencia entre ambos meses.</p>
            </div>
            <div className={styles.compareControls}>
              <label className={styles.inlineSelect}>
                Mes 1
                <select
                  value={firstCompareMonth}
                  onChange={(e) => setFirstCompareMonth(e.target.value)}
                  disabled={analyticsLoading || !analytics?.months.length}
                >
                  {(analytics?.months || []).map((month) => (
                    <option key={month.month} value={month.month} disabled={month.month === secondCompareMonth}>
                      {month.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.inlineSelect}>
                Mes 2
                <select
                  value={secondCompareMonth}
                  onChange={(e) => setSecondCompareMonth(e.target.value)}
                  disabled={analyticsLoading || !analytics?.months.length}
                >
                  {(analytics?.months || []).map((month) => (
                    <option key={month.month} value={month.month} disabled={month.month === firstCompareMonth}>
                      {month.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {analyticsLoading ? (
            <div className={styles.empty}>Cargando comparación...</div>
          ) : !firstMonthData || !secondMonthData || categoryComparison.length === 0 ? (
            <div className={styles.empty}>No hay gastos para comparar en estos meses.</div>
          ) : (
            <div className={styles.compareTableWrap}>
              <table className={styles.compareTable}>
                <thead>
                  <tr>
                    <th>Rubro</th>
                    <th>{firstMonthData.label}</th>
                    <th>{secondMonthData.label}</th>
                    <th>Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryComparison.map((item) => {
                    const deltaClass = item.difference > 0
                      ? styles.deltaUp
                      : item.difference < 0 ? styles.deltaDown : styles.deltaFlat;
                    return (
                      <tr key={item.category}>
                        <td>{item.category}</td>
                        <td>
                          <span>{money(item.first)}</span>
                          <span className={styles.compareTrack}>
                            <span style={{ width: `${(item.first / categoryCompareMax) * 100}%` }} />
                          </span>
                        </td>
                        <td>
                          <span>{money(item.second)}</span>
                          <span className={styles.compareTrack}>
                            <span className={styles.compareTrackSecond} style={{ width: `${(item.second / categoryCompareMax) * 100}%` }} />
                          </span>
                        </td>
                        <td className={deltaClass}>
                          {item.difference > 0 ? '+' : ''}{money(item.difference)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>

      <details className={styles.collapsibleSection}>
        <summary>Herramientas de gastos</summary>
        <section className={styles.contentGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Nuevo gasto</h2>
              <p>El registro impacta directamente en balances y reportes.</p>
            </div>
          </div>

          <form className={styles.formGrid} onSubmit={handleSaveExpense}>
            <label>
              Categoria
              <input
                name="category"
                list="expense-categories"
                value={form.category}
                onChange={handleFormChange}
                placeholder="Ej. Combustible"
                required
              />
              <datalist id="expense-categories">
                {suggestedCategories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </label>

            <label>
              Monto
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                value={form.amount}
                onChange={handleFormChange}
                placeholder="0.00"
                required
              />
            </label>

            <label className={styles.fullWidth}>
              Descripcion
              <textarea
                name="description"
                value={form.description}
                onChange={handleFormChange}
                rows={4}
                placeholder="Detalle opcional del gasto"
              />
            </label>

            <div className={styles.formActions}>
              <button type="submit" className={styles.primaryButton} disabled={saving}>
                {saving ? 'Guardando...' : 'Registrar gasto'}
              </button>
            </div>
          </form>
        </article>

        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Filtro de consulta</h2>
              <p>Filtrá el listado por fechas para revisar un período puntual.</p>
            </div>
          </div>

          <form className={styles.filterGrid} onSubmit={handleFilterSubmit}>
            <label>
              Desde
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
            <div className={styles.formActions}>
              <button type="submit" className={styles.primaryButton} disabled={loading}>
                Filtrar
              </button>
              <button type="button" className={styles.secondaryButton} onClick={handleClearFilters} disabled={loading}>
                Limpiar
              </button>
            </div>
          </form>
        </article>
        </section>
      </details>

      <details className={styles.collapsibleSection}>
        <summary>Ver movimientos individuales</summary>
        <section className={styles.tablePanel}>
        <div className={styles.panelHeader}>
          <div>
            <h2>Últimos gastos cargados</h2>
            <p>Listado ordenado del más reciente al más antiguo.</p>
          </div>
        </div>

        <div className={styles.tableWrap}>
          {loading ? (
            <div className={styles.empty}>Cargando gastos...</div>
          ) : expenses.length === 0 ? (
            <div className={styles.empty}>No hay gastos registrados para el filtro actual.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Descripción</th>
                  <th>Monto</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{formatArgentinaDateTime(expense.created_at)}</td>
                    <td>
                      <span className={styles.categoryBadge}>{expense.category}</span>
                    </td>
                    <td>{expense.description?.trim() || '-'}</td>
                    <td className={styles.amountCell}>{money(expense.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        </section>
      </details>
    </div>
  );
}
