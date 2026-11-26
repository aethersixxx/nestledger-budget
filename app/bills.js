const DAY_MS = 24 * 60 * 60 * 1000;

function parseISODateOnly(value) {
  if (value instanceof Date) return value;
  if (!value) return null;

  const text = String(value).trim();
  if (!text) return null;

  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  if (!Number.isInteger(year) || month < 0 || month > 11 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function asDate(value, fallback = new Date()) {
  const parsed = parseISODateOnly(value);
  if (parsed) return parsed;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  const attempt = value ? new Date(value) : fallback;
  if (!(attempt instanceof Date) || Number.isNaN(attempt.getTime())) {
    return fallback instanceof Date ? fallback : new Date();
  }

  return attempt;
}

function startOfDay(value = new Date()) {
  const date = asDate(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampDay(day) {
  const value = Number(day);
  const safe = Number.isFinite(value) ? Math.round(value) : 1;
  return Math.max(1, Math.min(31, safe));
}

function dateFromDay(year, monthIndex, day) {
  const safeDay = clampDay(day);
  return new Date(year, monthIndex, Math.min(safeDay, daysInMonth(year, monthIndex)));
}

function isoMonthKey(value = new Date()) {
  const date = asDate(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

function isoDate(value = new Date()) {
  const date = asDate(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function roundMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

function parseDayFromDueDate(value) {
  const date = parseISODateOnly(value);
  return date ? date.getDate() : 1;
}

function normalizeBill(bill, index = 0) {
  const source = bill && typeof bill === 'object' ? bill : {};
  const rawAmount = Number(source.amount ?? source.amountValue ?? 0);
  const rawDueDay =
    source.dueDay ??
    source.due_day ??
    source.day ??
    parseDayFromDueDate(source.dueDate ?? source.startDate ?? source.date);

  return {
    ...source,
    id: String(source.id ?? source.billId ?? `bill-${index}`),
    name: String(source.name ?? source.title ?? `Bill ${index + 1}`),
    amount: roundMoney(Number.isFinite(rawAmount) ? rawAmount : 0),
    category: String(source.category ?? source.categoryId ?? ''),
    dueDay: clampDay(rawDueDay),
    autopay: Boolean(source.autopay ?? source.autoPay ?? source.isAutopay),
    paused: Boolean(source.paused ?? source.isPaused ?? source.inactive),
    icon: String(source.icon ?? '🧾'),
    color: String(source.color ?? source.colour ?? '#38bdf8'),
    description: String(source.description ?? source.note ?? ''),
  };
}

function isPaidForMonth(bill, date = new Date()) {
  const month = isoMonthKey(date);
  const paidMonths = bill?.paidMonths;

  if (Array.isArray(paidMonths)) {
    return paidMonths.includes(month);
  }

  if (paidMonths && typeof paidMonths === 'object') {
    return Boolean(paidMonths[month]);
  }

  return Boolean(bill?.paidThisMonth);
}

function withPaidMonth(bill, month) {
  const existing = bill?.paidMonths;

  if (Array.isArray(existing)) {
    return Array.from(new Set([...existing, month]));
  }

  return {
    ...(existing && typeof existing === 'object' ? existing : {}),
    [month]: true,
  };
}

function dueDateInMonth(bill, date = new Date()) {
  const base = startOfDay(asDate(date || new Date()));
  const normalized = normalizeBill(bill);
  return dateFromDay(base.getFullYear(), base.getMonth(), normalized.dueDay);
}

export function nextDueDate(bill, from = new Date()) {
  const normalized = normalizeBill(bill);
  const fromDate = startOfDay(asDate(from || new Date()));
  const day = normalized.dueDay || 1;

  const thisMonth = dateFromDay(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    day,
  );

  if (thisMonth >= fromDate) {
    return thisMonth;
  }

  const nextMonth = new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 1);
  return dateFromDay(nextMonth.getFullYear(), nextMonth.getMonth(), day);
}

export function markPaid(bill, date = new Date()) {
  if (!bill || typeof bill !== 'object') return bill;

  const paidDate = asDate(date || new Date());
  const month = isoMonthKey(paidDate);

  return {
    ...bill,
    paidMonths: withPaidMonth(bill, month),
    paidThisMonth: true,
    lastPaidDate: isoDate(paidDate),
  };
}

function billStatus(bill) {
  if (bill.paused) return 'paused';
  if (bill.isOverdue) return 'overdue';
  if (bill.paidThisMonth) return 'paid';
  return 'upcoming';
}

export function computeBills(state = {}) {
  const sourceBills = Array.isArray(state.bills) ? state.bills : [];
  const today = startOfDay(asDate(state.today || new Date()));

  const bills = sourceBills.map((bill, index) => {
    const normalized = normalizeBill(bill, index);
    const dueDate = dueDateInMonth(normalized, today);
    const nextDue = nextDueDate(normalized, today);
    const paidThisMonth = isPaidForMonth(normalized, today);
    const isOverdue = !normalized.paused && !paidThisMonth && dueDate < today;

    return {
      ...normalized,
      dueDate: isoDate(dueDate),
      nextDueDate: isoDate(nextDue),
      paidThisMonth,
      isOverdue,
      status: normalized.paused
        ? 'paused'
        : isOverdue
          ? 'overdue'
          : paidThisMonth
            ? 'paid'
            : 'upcoming',
    };
  });

  const activeBills = bills.filter((bill) => !bill.paused);

  const sum = (items) =>
    roundMoney(items.reduce((total, bill) => total + bill.amount, 0));

  const paidItems = activeBills.filter((bill) => bill.paidThisMonth);
  const overdueItems = activeBills.filter((bill) => bill.isOverdue);
  const unpaidItems = activeBills.filter((bill) => !bill.paidThisMonth);
  const upcomingItems = activeBills.filter(
    (bill) => !bill.paidThisMonth && !bill.isOverdue,
  );

  return {
    bills,
    monthlyCommittedTotal: sum(activeBills),
    paidTotal: sum(paidItems),
    overdueTotal: sum(overdueItems),
    unpaidTotal: sum(unpaidItems),
    upcomingTotal: sum(upcomingItems),
    paidCount: paidItems.length,
    overdueCount: overdueItems.length,
    unpaidCount: unpaidItems.length,
    activeCount: activeBills.length,
    totalCount: bills.length,
  };
}

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );
}

function formatCurrency(amount, state = {}) {
  const value = Number(amount);
  const safeAmount = Number.isFinite(value) ? value : 0;
  const currency = String(state.currency || 'USD').toUpperCase();
  const locale = state.locale || undefined;

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toFixed(2)}`;
  }
}

function formatDate(value, state = {}) {
  const date = parseISODateOnly(value);
  if (!date) return '—';

  try {
    return date.toLocaleDateString(state.locale || undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return date.toDateString();
  }
}

function getCategories(state = {}) {
  const input = state.categories ?? state.categoryList ?? [];

  if (Array.isArray(input)) {
    return input
      .map((category, index) => {
        if (typeof category === 'string') {
          return { id: category, name: category };
        }

        if (category && typeof category === 'object') {
          return {
            id: String(
              category.id ?? category.categoryId ?? category.value ?? index,
            ),
            name: String(
              category.name ?? category.label ?? category.id ?? category.categoryId ?? '',
            ),
          };
        }

        return null;
      })
      .filter(Boolean);
  }

  if (input && typeof input === 'object') {
    return Object.entries(input).map(([id, name]) => ({
      id: String(id),
      name: String(typeof name === 'object' ? name.name ?? name.label ?? id : name),
    }));
  }

  return [];
}

function renderCategoryOptions(state = {}, selected = '') {
  const options = getCategories(state)
    .map(({ id, name }) => {
      const isSelected = String(id) === String(selected) ? ' selected' : '';
      return `<option value="${escapeHtml(id)}"${isSelected}>${escapeHtml(name)}</option>`;
    })
    .join('');

  return `<option value="">Choose category</option>${options}`;
}

function renderSummary(billData, state = {}) {
  return `
  <div class="bills-summary" aria-label="Monthly bill summary">
    <div class="summary-item">
      <span class="summary-label">Monthly committed</span>
      <strong>${formatCurrency(billData.monthlyCommittedTotal, state)}</strong>
    </div>
    <div class="summary-item">
      <span class="summary-label">Paid this month</span>
      <strong>${formatCurrency(billData.paidTotal, state)}</strong>
      <small>${billData.paidCount}/${billData.activeCount}</small>
    </div>
    <div class="summary-item">
      <span class="summary-label">Unpaid</span>
      <strong>${formatCurrency(billData.unpaidTotal, state)}</strong>
      <small>${billData.unpaidCount} remaining</small>
    </div>
    <div class="summary-item ${billData.overdueCount ? 'has-overdue' : ''}">
      <span class="summary-label">Overdue</span>
      <strong>${formatCurrency(billData.overdueTotal, state)}</strong>
      <small>${billData.overdueCount} overdue</small>
    </div>
  </div>`;
}

function renderBillCard(bill, state = {}) {
  const status = billStatus(bill);
  const statusLabels = {
    paid: 'Paid',
    overdue: 'Overdue',
    upcoming: 'Upcoming',
    paused: 'Paused',
  };
  const statusLabel = statusLabels[status] || statusLabels.upcoming;
  const dueClass = bill.isOverdue ? 'is-overdue' : bill.paidThisMonth ? 'is-paid' : '';
  const paidDisabled = bill.paidThisMonth ? ' disabled' : '';

  return `
  <article class="bill-card bill-card--${status}" data-bill-id="${escapeHtml(bill.id)}" role="listitem">
    <div class="bill-card__main">
      <span class="bill-icon" aria-hidden="true">${escapeHtml(bill.icon)}</span>
      <div class="bill-info">
        <h3>${escapeHtml(bill.name)}</h3>
        <p>${escapeHtml(bill.category || 'Uncategorized')} · Monthly on day ${bill.dueDay}</p>
      </div>
      <span class="bill-amount">${formatCurrency(bill.amount, state)}</span>
    </div>
    <div class="bill-card__meta">
      <span class="bill-date ${dueClass}">Due ${formatDate(bill.dueDate, state)}</span>
      <span class="status-badge status-badge--${status}">${statusLabel}</span>
    </div>
    <div class="bill-actions">
      <button type="button" class="button button--small" data-action="mark-paid" data-bill-id="${escapeHtml(bill.id)}"${paidDisabled}>
        ${bill.paidThisMonth ? 'Paid ✓' : 'Mark paid'}
      </button>
      <button type="button" class="button button--ghost button--small" data-action="edit-bill" data-bill-id="${escapeHtml(bill.id)}">Edit</button>
      <button type="button" class="button button--danger button--small" data-action="delete-bill" data-bill-id="${escapeHtml(bill.id)}">Delete</button>
    </div>
  </article>`;
}

function renderBillForm(state = {}) {
  const categoryOptions = renderCategoryOptions(state);
  const dayOptions = Array.from({ length: 31 }, (_, index) => {
    const day = index + 1;
    return `<option value="${day}">${day}</option>`;
  }).join('');

  return `
  <form class="bill-form" id="bill-form" data-bill-id="">
    <div class="bill-form__header">
      <h3 id="bill-form-title">Add bill</h3>
      <p>Enter a recurring monthly bill. Use Edit on a card to change it.</p>
    </div>
    <div class="bill-form__grid">
      <input type="hidden" name="id" id="bill-id" value="">
      <label class="field">
        <span>Name</span>
        <input type="text" name="name" id="bill-name" required placeholder="e.g. Rent">
      </label>
      <label class="field">
        <span>Amount</span>
        <input type="number" name="amount" id="bill-amount" min="0" step="0.01" required placeholder="0.00">
      </label>
      <label class="field">
        <span>Category</span>
        <select name="category" id="bill-category">${categoryOptions}</select>
      </label>
      <label class="field">
        <span>Due day</span>
        <select name="dueDay" id="bill-due-day">${dayOptions}</select>
      </label>
    </div>
    <div class="bill-form__options">
      <label class="checkbox-field">
        <input type="checkbox" name="autopay" id="bill-autopay"> Autopay
      </label>
      <label class="checkbox-field">
        <input type="checkbox" name="paused" id="bill-paused"> Paused
      </label>
    </div>
    <div class="bill-form__actions">
      <button type="submit" class="button button--primary" data-action="save-bill">Save bill</button>
      <button type="button" class="button button--ghost" data-action="cancel-bill">Cancel</button>
      <button type="button" class="button button--danger" data-action="delete-bill">Delete</button>
    </div>
  </form>`;
}

export function renderBills(state = {}) {
  const result = computeBills(state);
  const cards = result.bills.length
    ? result.bills.map((bill) => renderBillCard(bill, state)).join('')
    : '<div class="empty-state">No recurring bills yet.</div>';

  return `
  <section class="bills-section" id="bills" aria-labelledby="bills-heading">
    <header class="bills-header">
      <div>
        <h2 id="bills-heading">Recurring Bills</h2>
        <p>Track monthly commitments, mark them paid, and catch overdue bills.</p>
      </div>
      <button type="button" class="button button--primary" data-action="show-add-bill">Add bill</button>
    </header>
    ${renderSummary(result, state)}
    ${renderBillForm(state)}
    <div class="bills-list" role="list">
      ${cards}
    </div>
  </section>`;
}
