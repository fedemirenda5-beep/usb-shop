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

type AnalyticsCategoryTotal = {
  category: string;
  total: number;
  count: number;
};

type ExpenseAnalytics = {
  months: AnalyticsMonth[];
  categories: string[];
  category_totals: AnalyticsCategoryTotal[];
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

const percentChange = (current: number, previous: number) => {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
};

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
  const [selectedCategory, setSelectedCategory] = useState('');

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
      setSelectedCategory((current) => {
        if (current && data.categories.includes(current)) return current;
        return data.categories[0] || '';
      });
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

  const visibleTotal = useMemo(
    () => expenses.reduce((acc, item) => acc + Number(item.amount || 0), 0),
    [expenses]
  );

  const averageExpense = useMemo(
    () => (expenses.length > 0 ? visibleTotal / expenses.length : 0),
    [expenses, visibleTotal]
  );

  const topCategory = useMemo(() => {
    if (expenses.length === 0) return 'Sin registros';
    const totals = new Map<string, number>();
    expenses.forEach((item) => {
      const key = item.category?.trim() || 'Sin categoria';
      totals.set(key, (totals.get(key) || 0) + Number(item.amount || 0));
    });
    return [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Sin registros';
  }, [expenses]);

  const monthlyMax = useMemo(
    () => Math.max(1, ...(analytics?.months.map((item) => item.total) || [1])),
    [analytics]
  );

  const selectedCategorySeries = useMemo(() => {
    const months = analytics?.months || [];
    return months.map((month, index) => {
      const total = month.categories.find((item) => item.category === selectedCategory)?.total || 0;
      const previous = index > 0
        ? (months[index - 1].categories.find((item) => item.category === selectedCategory)?.total || 0)
        : 0;
      return {
        month: month.month,
        label: month.label,
        total,
        previous,
        delta: total - previous,
        deltaPct: percentChange(total, previous),
      };
    });
  }, [analytics, selectedCategory]);

  const selectedCategoryMax = useMemo(
    () => Math.max(1, ...selectedCategorySeries.map((item) => item.total)),
    [selectedCategorySeries]
  );

  const selectedCategoryTotal = useMemo(
    () => selectedCategorySeries.reduce((acc, item) => acc + item.total, 0),
    [selectedCategorySeries]
  );

  const selectedCategoryAverage = useMemo(
    () => (selectedCategorySeries.length > 0 ? selectedCategoryTotal / selectedCategorySeries.length : 0),
    [selectedCategorySeries.length, selectedCategoryTotal]
  );

  const selectedCategoryPeak = useMemo(() => {
    if (selectedCategorySeries.length === 0) return null;
    return [...selectedCategorySeries].sort((a, b) => b.total - a.total)[0] || null;
  }, [selectedCategorySeries]);

  const latestMonth = analytics?.months[analytics.months.length - 1];
  const previousMonth = analytics && analytics.months.length > 1 ? analytics.months[analytics.months.length - 2] : null;
  const monthDelta = latestMonth && previousMonth ? latestMonth.total - previousMonth.total : 0;
  const monthDeltaPct = latestMonth && previousMonth ? percentChange(latestMonth.total, previousMonth.total) : 0;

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

      <section className={styles.metricsGrid}>
        <article className={styles.metricCard}>
          <span>Total visible</span>
          <strong>{money(visibleTotal)}</strong>
          <p>Suma de los gastos filtrados en el listado.</p>
        </article>
        <article className={styles.metricCard}>
          <span>Gasto del período</span>
          <strong>{money(analytics?.total || 0)}</strong>
          <p>{analytics ? `${analytics.count} registros en los últimos ${analyticsMonths} meses.` : 'Cargando análisis...'}</p>
        </article>
        <article className={styles.metricCard}>
          <span>Último mes vs anterior</span>
          <strong>{latestMonth ? money(latestMonth.total) : money(0)}</strong>
          <p>
            {latestMonth && previousMonth
              ? `${monthDelta >= 0 ? '+' : ''}${money(monthDelta)} (${monthDeltaPct >= 0 ? '+' : ''}${monthDeltaPct.toFixed(1)}%)`
              : 'Sin comparación disponible.'}
          </p>
        </article>
        <article className={styles.metricCard}>
          <span>Categoría principal</span>
          <strong>{analytics?.category_totals[0]?.category || topCategory}</strong>
          <p>
            {analytics?.category_totals[0]
              ? `${money(analytics.category_totals[0].total)} en el período analizado.`
              : 'Sin datos en el período analizado.'}
          </p>
        </article>
      </section>

      <section className={styles.analyticsGrid}>
        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Evolución mensual</h2>
              <p>Total de gastos por mes para ver tendencia y picos.</p>
            </div>
            <label className={styles.inlineSelect}>
              Período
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
              <div className={styles.chartWrap} role="img" aria-label="Gráfico de gastos mensuales">
                {analytics.months.map((item) => (
                  <div key={item.month} className={styles.chartColumn}>
                    <div className={styles.chartBarArea}>
                      <span className={styles.chartValue}>{item.total > 0 ? compactMoney(item.total) : ''}</span>
                      <div
                        className={styles.chartBar}
                        style={{ height: `${Math.max(item.total > 0 ? 6 : 2, (item.total / monthlyMax) * 100)}%` }}
                        title={`${item.label}: ${money(item.total)}`}
                      />
                    </div>
                    <span className={styles.chartLabel}>{item.label}</span>
                  </div>
                ))}
              </div>
              <div className={styles.chartLegend}>
                <span>Total mensual</span>
                <span>Máximo: {money(monthlyMax)}</span>
              </div>
            </>
          )}
        </article>

        <article className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Comparar por categoría</h2>
              <p>Elegí una categoría y compará cuánto se gastó mes a mes.</p>
            </div>
            <label className={styles.inlineSelect}>
              Categoría
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                disabled={analyticsLoading || (analytics?.categories.length || 0) === 0}
              >
                {(analytics?.categories.length ? analytics.categories : ['Sin datos']).map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>
          </div>

          {analyticsLoading ? (
            <div className={styles.empty}>Cargando comparación...</div>
          ) : !selectedCategory || selectedCategorySeries.length === 0 ? (
            <div className={styles.empty}>No hay categorías para comparar en este período.</div>
          ) : (
            <>
              <div className={styles.compareMetrics}>
                <div className={styles.compareMetric}>
                  <span>Total categoría</span>
                  <strong>{money(selectedCategoryTotal)}</strong>
                </div>
                <div className={styles.compareMetric}>
                  <span>Promedio mensual</span>
                  <strong>{money(selectedCategoryAverage)}</strong>
                </div>
                <div className={styles.compareMetric}>
                  <span>Mes más alto</span>
                  <strong>{selectedCategoryPeak?.label || '-'}</strong>
                  <small>{selectedCategoryPeak ? money(selectedCategoryPeak.total) : ''}</small>
                </div>
              </div>

              <div className={styles.chartWrap} role="img" aria-label={`Gráfico mensual de ${selectedCategory}`}>
                {selectedCategorySeries.map((item) => (
                  <div key={item.month} className={styles.chartColumn}>
                    <div className={styles.chartBarArea}>
                      <span className={styles.chartValue}>{item.total > 0 ? compactMoney(item.total) : ''}</span>
                      <div
                        className={`${styles.chartBar} ${styles.chartBarCompare}`}
                        style={{ height: `${Math.max(item.total > 0 ? 6 : 2, (item.total / selectedCategoryMax) * 100)}%` }}
                        title={`${item.label}: ${money(item.total)}`}
                      />
                    </div>
                    <span className={styles.chartLabel}>{item.label}</span>
                  </div>
                ))}
              </div>

              <div className={styles.compareTableWrap}>
                <table className={styles.compareTable}>
                  <thead>
                    <tr>
                      <th>Mes</th>
                      <th>Gasto</th>
                      <th>Variación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedCategorySeries.map((item, index) => {
                      const deltaClass = item.delta > 0 ? styles.deltaUp : item.delta < 0 ? styles.deltaDown : styles.deltaFlat;
                      return (
                        <tr key={item.month}>
                          <td>{item.label}</td>
                          <td>{money(item.total)}</td>
                          <td className={deltaClass}>
                            {index === 0
                              ? '—'
                              : `${item.delta > 0 ? '+' : ''}${money(item.delta)} (${item.deltaPct > 0 ? '+' : ''}${item.deltaPct.toFixed(1)}%)`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </article>
      </section>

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
    </div>
  );
}
