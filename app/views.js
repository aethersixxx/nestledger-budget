import {
  getBudgetOverview,
  getBudgetHealthScore,
  getCategories,
  getCategory,
  getCurrentTransactions,
  getGoals,
  getReportMonths,
  getReportsData,
  getState,
  getSummary,
  getUpcomingBills,
  periodLabel,
} from './data.js';

import { computeInsights, renderInsights } from './insights.js';
import { computeBills, renderBills } from './bills.js';
import {
  svgDonut,
  svgGroupedBars,
  svgLine,
  svgProgressRing,
} from './charts.js';

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const formatCurrency = (value) => currencyFormatter.format(Number(value) || 0);

const todayValue = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
};

const dateLabel = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
};

const fullDateLabel = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

const categoryName = (categoryId) => getCategory(categoryId)?.label || categoryId || 'Other';

const categoryColor = (categoryId) => getCategory(categoryId)?.color || '#64748b';

const expenseCategoryOptions = () => {
  return getCategories()
    .filter((category) => category.type === 'expense')
    .map((category) => `<option value="${category.id}">${escape(category.label)}</option>`)
    .join('');
};

const transactionCategoryOptions = (selected = '', type = '') => {
  return getCategories()
    .filter((category) => !type || category.type === type)
    .map(
      (category) =>
        `<option value="${category.id}" ${category.id === selected ? 'selected' : ''}>${escape(
          category.label,
        )}</option>`,
    )
    .join('');
};

const pageHeader = (eyebrow, title, subtitle) => `
  <header class="page-header">
    <p class="eyebrow">${escape(eyebrow)}</p>
    <h1>${escape(title)}</h1>
    ${subtitle ? `<p class="page-subtitle">${escape(subtitle)}</p>` : ''}
  </header>`;

const donutChart = (categories) => svgDonut(categories);

const statCard = (label, value, tone = '') => `
  <article class="stat-card ${tone}">
    <span class="stat-label">${escape(label)}</span>
    <strong class="stat-value">${escape(value)}</strong>
  </article>`;

const transactionAmount = (transaction) =>
  `${transaction.type === 'expense' ? '−' : '+'}${formatCurrency(transaction.amount)}`;

const monthToDate = (month) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(year, monthNumber - 1, 1);
};

const dateToMonth = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const shiftMonth = (month, offset) => {
  const date = monthToDate(month);
  date.setMonth(date.getMonth() + offset);
  return dateToMonth(date);
};

const setDocumentTitle = (title) => {
  if (typeof document !== 'undefined') {
    document.title = `${title} | RumahKita Budget`;
  }
};

export function dashboard() {
  const summary = getSummary();
  const health = getBudgetHealthScore();
  const upcomingBills = getUpcomingBills();
  const balanceTone = summary.balance >= 0 ? 'positive' : 'negative';
  const recentItems = summary.recent.length
    ? summary.recent
    .map(
      (transaction) => `
      <li class="transaction-item">
        <span class="category-dot" style="--dot:${escape(categoryColor(transaction.category))}"></span>
        <div class="transaction-main">
          <strong>${escape(categoryName(transaction.category))}</strong>
          <span>${escape(transaction.note || 'No note')} · ${escape(dateLabel(transaction.date))}</span>
        </div>
        <span class="transaction-amount ${transaction.type === 'expense' ? 'negative' : 'positive'}">
          ${escape(transactionAmount(transaction))}
        </span>
      </li>`,
    )
    .join('')
    : '<li class="empty-state transaction-empty">No recent transactions yet — add one below in “Quick add.”</li>';

  const legendItems = summary.byCategory.length
    ? summary.byCategory
    .map((category) => {
      const percent = summary.spent > 0 ? Math.round((category.amount / summary.spent) * 100) : 0;
      return `<li><span class="legend-dot" style="--dot:${escape(category.color)}"></span>
        <span>${escape(category.label)}</span><strong>${percent}%</strong></li>`;
    })
    .join('')
    : '<li class="empty-state legend-empty">No spending recorded yet.</li>';

  const billItems = upcomingBills.length
    ? upcomingBills
        .map(
          (bill) => `
      <li class="bill-item">
        <span class="category-dot" style="--dot:${escape(categoryColor(bill.category))}"></span>
        <div class="bill-main">
          <strong>${escape(bill.name)}</strong>
          <span>${escape(dateLabel(bill.date))} · ${bill.daysUntil === 0 ? 'Due today' : `In ${bill.daysUntil} days`}</span>
        </div>
        <span class="bill-amount">${escape(formatCurrency(bill.amount))}</span>
      </li>`,
        )
        .join('')
    : '<li class="empty-state bill-empty">No upcoming recurring bills.</li>';

  return `
    ${pageHeader(summary.month, 'Monthly dashboard', 'A live view of this month’s money.')}
    <section class="stats-grid" aria-label="Monthly summary">
      ${statCard('Available balance', formatCurrency(summary.balance), balanceTone)}
      ${statCard('Income', formatCurrency(summary.income), 'positive')}
      ${statCard('Spent', formatCurrency(summary.spent), 'negative')}
    </section>

    <section class="card health-score-card health-${health.tone}" aria-label="Budget health score">
      <div class="card-heading">
        <div><p class="eyebrow">Budget health</p><h2>${escape(health.status)}</h2></div>
        <strong class="health-score">${health.score}</strong>
      </div>
      <p class="health-detail">${escape(health.totalBudget > 0 ? `${health.usedPercentage}% of the household budget is used.` : 'No budget limits have been set yet.')} <a class="text-link" href="#/insights">See insights</a></p>
      <div class="health-score-ring">
        ${svgProgressRing(health.score, health.status)}
      </div>
    </section>

    <section class="dashboard-grid">
      <article class="card donut-card">
        <div class="card-heading">
          <div><p class="eyebrow">Where it went</p><h2>Spending by category</h2></div>
          <span class="muted">${summary.transactionCount} transactions</span>
        </div>
        <div class="donut-wrap">
          ${donutChart(summary.byCategory, summary.spent)}
        </div>
        <ul class="donut-legend">
          ${legendItems}
        </ul>
      </article>

      <article class="card recent-card">
        <div class="card-heading">
          <div><p class="eyebrow">Latest movement</p><h2>Recent transactions</h2></div>
          <a class="text-link" href="#/transactions">View all</a>
        </div>
        <ul class="transaction-list">${recentItems}</ul>
      </article>

      <article class="card quick-add-card">
        <div class="card-heading">
          <div><p class="eyebrow">Record it</p><h2>Quick add</h2></div>
        </div>
        <form id="quick-add-form" class="stack-form" data-form="transaction">
          <div class="form-grid two">
            <label class="field"><span>Amount</span><input name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required></label>
            <label class="field"><span>Date</span><input name="date" type="date" value="${todayValue()}" required></label>
          </div>
          <label class="field"><span>Category</span><select name="category" required>${expenseCategoryOptions()}</select></label>
          <label class="field"><span>Note</span><input name="note" type="text" maxlength="80" placeholder="What was this for?"></label>
          <button class="button button-primary" type="submit">Add transaction</button>
        </form>
      </article>
    </section>

    <section class="card upcoming-bills-card">
      <div class="card-heading">
        <div><p class="eyebrow">Next payments</p><h2>Upcoming recurring bills</h2></div>
        <a class="text-link" href="#/bills">Manage bills</a>
      </div>
      <ul class="bill-list">${billItems}</ul>
    </section>
  `;
}

export function transactions() {
  const transactionsList = getCurrentTransactions().sort((a, b) => b.date.localeCompare(a.date));
  const summary = getSummary();
  const rows = transactionsList
    .map(
      (transaction) => `
      <tr data-transaction-id="${escape(transaction.id)}" data-date="${escape(
        transaction.date,
      )}" data-amount="${escape(transaction.amount)}" data-type="${escape(
        transaction.type,
      )}" data-category="${escape(transaction.category)}" data-search="${escape(
        `${categoryName(transaction.category)} ${transaction.note || ''}`.toLowerCase(),
      )}">
        <td data-label="Date">${escape(fullDateLabel(transaction.date))}</td>
        <td data-label="Category">
          <span class="category-dot" style="--dot:${escape(categoryColor(transaction.category))}"></span>
          ${escape(categoryName(transaction.category))}
        </td>
        <td data-label="Note">${escape(transaction.note || '—')}</td>
        <td data-label="Type"><span class="badge ${transaction.type}">${escape(transaction.type)}</span></td>
        <td data-label="Amount" class="transaction-amount ${transaction.type === 'expense' ? 'negative' : 'positive'}">${escape(transactionAmount(transaction))}</td>
        <td data-label="Actions">
          <div class="row-actions">
            <button class="button button-ghost button-small" type="button" data-action="edit-transaction" data-id="${escape(transaction.id)}" aria-label="Edit transaction">Edit</button>
            <button class="icon-button" type="button" data-action="delete-transaction" data-id="${escape(transaction.id)}" aria-label="Delete transaction">×</button>
          </div>
        </td>
      </tr>`,
    )
    .join('');

  const emptyRow = `<tr class="empty-state"><td colspan="6">${
    transactionsList.length > 0
      ? 'No transactions match these filters.'
      : 'No transactions recorded this month.'
  }</td></tr>`;

  const categoryFilter = getCategories()
    .map((category) => `<option value="${category.id}">${escape(category.label)}</option>`)
    .join('');

  return `
    ${pageHeader(periodLabel(getSummary().monthKey), 'Transactions', 'Every income and expense recorded this month.')}
    <section class="stats-grid compact">
      ${statCard('Income', formatCurrency(summary.income), 'positive')}
      ${statCard('Spent', formatCurrency(summary.spent), 'negative')}
      ${statCard('Net', formatCurrency(summary.balance), summary.balance >= 0 ? 'positive' : 'negative')}
    </section>
    <section class="card add-transaction-card">
      <div class="card-heading">
        <div><p class="eyebrow">New entry</p><h2>Add transaction</h2></div>
      </div>
      <form id="transactions-add-form" class="stack-form" data-form="transaction">
        <div class="form-grid two">
          <label class="field"><span>Amount</span><input name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required></label>
          <label class="field"><span>Date</span><input name="date" type="date" value="${todayValue()}" required></label>
          <label class="field"><span>Type</span><select name="type">
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select></label>
          <label class="field"><span>Category</span><select name="category" required>${transactionCategoryOptions('', 'expense')}</select></label>
        </div>
        <label class="field"><span>Note</span><input name="note" type="text" maxlength="80" placeholder="What was this for?"></label>
        <button class="button button-primary" type="submit">Add transaction</button>
      </form>
    </section>
    <section class="card table-card">
      <div class="table-toolbar">
        <div>
          <p class="eyebrow">${summary.transactionCount} transactions</p>
          <h2>Monthly activity</h2>
        </div>
        <div class="filters">
          <input id="tx-search-filter" class="search-input" type="search" placeholder="Search note or category" aria-label="Search note or category">
          <label><span class="sr-only">Type</span><select id="tx-type-filter" data-filter="type">
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select></label>
          <label><span class="sr-only">Category</span><select id="tx-category-filter" data-filter="category">
            <option value="all">All categories</option>
            ${categoryFilter}
          </select></label>
          <label><span class="sr-only">Sort</span><select id="tx-sort-filter" data-filter="sort">
            <option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option>
            <option value="amount-desc">Amount high to low</option>
            <option value="amount-asc">Amount low to high</option>
          </select></label>
          <button class="button button-ghost" type="button" data-action="reset-demo">Reset demo data</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Type</th><th>Amount</th><th>Actions</th></tr></thead>
          <tbody id="transactions-list">${rows || emptyRow}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function budget() {
  const overview = getBudgetOverview();
  const totalPercentage =
    overview.totalBudget > 0 ? Math.round((overview.totalSpent / overview.totalBudget) * 100) : 0;
  const totalOver = overview.totalRemaining < 0;
  const rows = overview.categories
    .map(
      (category) => {
        const categoryPercentage =
          category.budget > 0 ? Math.round((category.spent / category.budget) * 100) : 0;
        const over = category.remaining < 0;

        return `
      <article class="budget-row ${over ? 'over-budget' : ''}" data-category-row="${escape(category.id)}">
        <div class="budget-topline">
          <div class="budget-name"><span class="category-dot" style="--dot:${escape(category.color)}"></span>
            <div><strong>${escape(category.label)}</strong><span>${escape(formatCurrency(category.spent))} spent of ${escape(formatCurrency(category.budget))} budget</span></div>
          </div>
          <div class="budget-status">
            <span class="budget-remaining ${over ? 'negative' : 'positive'}">${over ? 'Over' : 'Left'} ${escape(formatCurrency(Math.abs(category.remaining)))}</span>
            <span class="budget-percent ${over ? 'negative' : 'positive'}">${categoryPercentage}% used</span>
          </div>
        </div>
        <div class="progress ${over ? 'over-budget' : ''}" role="progressbar" aria-label="${escape(category.label)} budget" aria-valuenow="${Math.min(100, categoryPercentage)}" aria-valuemin="0" aria-valuemax="100">
          <span class="progress-bar ${over ? 'over-budget' : ''}" style="width:${Math.min(100, categoryPercentage)}%;${over ? '' : `background:${escape(category.color)}`}"></span>
        </div>
        <form class="inline-budget-form" data-form="budget" data-category="${escape(category.id)}">
          <label class="field"><span class="sr-only">Monthly limit</span>
            <div class="budget-input"><span>$</span><input name="budget" type="number" min="0" step="10" value="${escape(category.budget)}"></div>
          </label>
          <button class="button button-ghost" type="submit">Update</button>
        </form>
      </article>`;
      },
    )
    .join('');

  return `
    ${pageHeader(overview.month, 'Monthly budget', 'Compare planned limits with real spending.')}
    <section class="stats-grid compact">
      ${statCard('Total budget', formatCurrency(overview.totalBudget))}
      ${statCard('Spent', formatCurrency(overview.totalSpent), 'negative')}
      ${statCard('Remaining', formatCurrency(overview.totalRemaining), overview.totalRemaining >= 0 ? 'positive' : 'negative')}
    </section>
    <section class="card budget-summary-card ${totalOver ? 'over-budget' : ''}">
      <div class="card-heading">
        <div><p class="eyebrow">Total budget</p><h2>Monthly snapshot</h2></div>
        <span class="budget-remaining ${totalOver ? 'negative' : 'positive'}">${totalOver ? 'Over' : 'Left'} ${escape(formatCurrency(Math.abs(overview.totalRemaining)))}</span>
      </div>
      <div class="budget-overview-grid">
        <div><span>Budgeted</span><strong>${escape(formatCurrency(overview.totalBudget))}</strong></div>
        <div><span>Spent</span><strong class="negative">${escape(formatCurrency(overview.totalSpent))}</strong></div>
        <div><span>Used</span><strong class="${totalOver ? 'negative' : 'positive'}">${totalPercentage}%</strong></div>
      </div>
      <div class="progress large ${totalOver ? 'over-budget' : ''}" role="progressbar" aria-label="Total budget" aria-valuenow="${Math.min(100, totalPercentage)}" aria-valuemin="0" aria-valuemax="100">
        <span class="progress-bar ${totalOver ? 'over-budget' : ''}" style="width:${Math.min(100, totalPercentage)}%"></span>
      </div>
    </section>
    <section class="card">
      <div class="card-heading">
        <div><p class="eyebrow">Category limits</p><h2>Spending against budget</h2></div>
        <span class="muted">${overview.categories.length} categories</span>
      </div>
      <div class="budget-list">${rows || '<p class="empty-state">No budget categories available.</p>'}</div>
    </section>
  `;
}

const reportMonthShort = (month) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', { month: 'short' });
};

function groupedBarChart(monthSummaries) {
  return svgGroupedBars(
    monthSummaries.map((month) => ({
      label: reportMonthShort(month.month),
      income: month.income,
      expense: month.spent,
    })),
  );
}

function categoryBreakdownChart(categories) {
  return `<div class="report-chart category-chart">${svgDonut(categories)}</div>`;
}

function savingsTrendChart(monthSummaries) {
  return svgLine(
    monthSummaries.map((month) => ({
      label: reportMonthShort(month.month),
      value: month.savings,
    })),
  );
}

function goalRing(goal) {
  const percentage = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0;
  return `<div class="goal-ring">${svgProgressRing(Math.min(100, percentage), 'saved')}</div>`;
}

export function reports(selectedMonth) {
  const reportData = getReportsData(selectedMonth);
  const selected = reportData.selectedSummary;
  const availableMonths = getReportMonths(6);
  const monthOptions = availableMonths
    .map(
      (month) =>
        `<option value="${escape(month)}" ${month === selected.month ? 'selected' : ''}>${escape(
          periodLabel(month),
        )}</option>`,
    )
    .join('');
  const activeCategoryIds = new Set(
    reportData.monthSummaries.flatMap((month) =>
      month.byCategory.filter((category) => category.amount > 0).map((category) => category.id),
    ),
  );
  const categoryRows = getCategories()
    .filter((category) => category.type === 'expense' && activeCategoryIds.has(category.id))
    .map((category) => {
      const cells = reportData.monthSummaries
        .map((month) => {
          const amount = month.byCategory.find((item) => item.id === category.id)?.amount || 0;
          return `<td>${amount > 0 ? escape(formatCurrency(amount)) : '—'}</td>`;
        })
        .join('');
      const total = reportData.monthSummaries.reduce(
        (sum, month) =>
          sum + (month.byCategory.find((item) => item.id === category.id)?.amount || 0),
        0,
      );
      return `<tr>
        <td><span class="category-dot" style="--dot:${escape(category.color)}"></span>${escape(category.label)}</td>
        ${cells}
        <td class="summary-total">${escape(formatCurrency(total))}</td>
      </tr>`;
    })
    .join('');

  const emptySummaryRow = `<tr><td colspan="${
    reportData.monthSummaries.length + 2
  }" class="empty-state">No category activity in this range.</td></tr>`;

  return `
    ${pageHeader('Reports', 'Monthly reports', 'Income, spending, and savings across recent months.')}

    <section class="report-toolbar card">
      <div>
        <p class="eyebrow">Reporting month</p>
        <h2>${escape(periodLabel(selected.month))}</h2>
      </div>
      <label class="field report-month-field"><span>Month selector</span>
        <select id="report-month-select" class="report-month-select">
          ${monthOptions}
        </select>
      </label>
    </section>

    <section class="stats-grid compact">
      ${statCard('Income', formatCurrency(selected.income), 'positive')}
      ${statCard('Expenses', formatCurrency(selected.spent), 'negative')}
      ${statCard('Net', formatCurrency(selected.income - selected.spent), selected.income - selected.spent >= 0 ? 'positive' : 'negative')}
      ${statCard('Savings', formatCurrency(selected.savings), 'positive')}
    </section>

    <section class="report-chart-grid">
      <article class="card chart-card">
        <div class="card-heading">
          <div><p class="eyebrow">Last ${reportData.monthSummaries.length} months</p><h2>Income vs expenses</h2></div>
        </div>
        ${groupedBarChart(reportData.monthSummaries)}
      </article>

      <article class="card chart-card">
        <div class="card-heading">
          <div><p class="eyebrow">${escape(periodLabel(selected.month))}</p><h2>Spending by category</h2></div>
          <span class="muted">${selected.byCategory.filter((category) => category.amount > 0).length} active</span>
        </div>
        ${categoryBreakdownChart(selected.byCategory)}
      </article>

      <article class="card chart-card">
        <div class="card-heading">
          <div><p class="eyebrow">Savings trend</p><h2>Savings set aside per month</h2></div>
        </div>
        ${savingsTrendChart(reportData.monthSummaries)}
      </article>
    </section>

    <section class="card table-card">
      <div class="card-heading">
        <div><p class="eyebrow">Category totals</p><h2>Summary by month</h2></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Category</th>${reportData.monthSummaries.map((month) => `<th>${escape(reportMonthShort(month.month))}</th>`).join('')}<th>Total</th></tr></thead>
          <tbody>${categoryRows || emptySummaryRow}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function goals() {
  const summary = getSummary();
  const goals = getGoals();
  const monthlySavings = summary.byCategory.find((category) => category.id === 'savings')?.amount || 0;

  const cards = goals
    .map((goal) => {
      const percentage = goal.target > 0 ? Math.round((goal.saved / goal.target) * 100) : 0;
      const remaining = Math.max(0, goal.target - goal.saved);
      return `
      <article class="card goal-card">
        <div class="goal-card-top">
          ${goalRing(goal)}
          <div class="goal-card-heading">
            <p class="eyebrow">Savings goal</p>
            <h2>${escape(goal.name)}</h2>
            <p>${escape(formatCurrency(goal.saved))} saved of ${escape(formatCurrency(goal.target))}</p>
          </div>
        </div>
        <div class="goal-stats">
          <div><span>Target</span><strong>${escape(formatCurrency(goal.target))}</strong></div>
          <div><span>Saved</span><strong>${escape(formatCurrency(goal.saved))}</strong></div>
          <div><span>Remaining</span><strong>${escape(formatCurrency(remaining))}</strong></div>
        </div>
        <div class="goal-meta">
          <span><strong>${percentage}%</strong> complete</span>
        </div>
        <form class="inline-goal-form" data-form="goal-saved" data-goal="${escape(goal.id)}">
          <label class="field"><span>Saved amount</span>
            <input name="saved" type="number" min="0" step="1" value="${escape(goal.saved)}" required>
          </label>
          <button class="button button-ghost" type="submit">Update</button>
        </form>
        <form class="inline-goal-form" data-form="goal" data-goal="${escape(goal.id)}">
          <label class="field"><span>Deposit amount</span>
            <input name="amount" type="number" min="1" step="1" placeholder="0" required>
          </label>
          <button class="button button-primary" type="submit">Deposit</button>
        </form>
      </article>`;
    })
    .join('');

  return `
    ${pageHeader(summary.month, 'Savings goals', 'Track the goals your household is building toward.')}
    <section class="goal-hero">
      <div>
        <p class="eyebrow">This month’s savings</p>
        <strong>${escape(formatCurrency(monthlySavings))}</strong>
      </div>
      <p>${escape(summary.income > 0 ? `${Math.round((monthlySavings / summary.income) * 100)}% of monthly income is currently set aside.` : 'No income recorded this month.')}</p>
    </section>
    <section class="card add-goal-card">
      <div class="card-heading">
        <div><p class="eyebrow">New target</p><h2>Add savings goal</h2></div>
      </div>
      <form id="add-goal-form" class="stack-form" data-form="add-goal">
        <div class="form-grid two">
          <label class="field"><span>Goal name</span><input name="name" type="text" maxlength="80" placeholder="e.g. Dream vacation" required></label>
          <label class="field"><span>Starting amount</span><input name="saved" type="number" min="0" step="1" value="0" required></label>
          <label class="field goal-target-field"><span>Target amount</span><input name="target" type="number" min="1" step="1" placeholder="0.00" required></label>
        </div>
        <button class="button button-primary" type="submit">Add goal</button>
      </form>
    </section>
    <section class="goal-grid">${cards || '<p class="empty-state">No goals yet. Add one above.</p>'}</section>
  `;
}

export function insights() {
  setDocumentTitle('Insights');
  const state = getState();
  computeInsights(state);
  return renderInsights(state);
}

export function bills() {
  setDocumentTitle('Recurring bills');
  const state = getState();
  computeBills(state);
  return renderBills(state);
}

export function notFound() {
  const hash =
    typeof location !== 'undefined' && location.hash ? location.hash.split('?')[0] : '';

  if (hash === '#/insights') return insights();
  if (hash === '#/bills') return bills();

  return `${pageHeader('Not found', 'Page not available', 'This address does not match a budget page.')}
    <p><a class="text-link" href="#/dashboard">Return to the dashboard</a></p>
    <p><a class="text-link" href="#/insights">View spending insights</a></p>
    <p><a class="text-link" href="#/bills">Manage recurring bills</a></p>`;
}
