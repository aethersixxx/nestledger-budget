import { getState, monthKey } from './data.js';

const CATEGORY_META = {
  groceries: { label: 'Groceries', color: '#2563eb' },
  'rent-mortgage': { label: 'Rent/Mortgage', color: '#7c3aed' },
  utilities: { label: 'Utilities', color: '#0d9488' },
  transport: { label: 'Transport', color: '#ea580c' },
  health: { label: 'Health', color: '#dc2626' },
  education: { label: 'Education', color: '#ca8a04' },
  entertainment: { label: 'Entertainment', color: '#db2777' },
  savings: { label: 'Savings', color: '#16a34a' },
  salary: { label: 'Salary', color: '#0f766e' },
  'side-income': { label: 'Side income', color: '#0891b2' },
};

const safeNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
};

const categoryMeta = (categoryId) =>
  CATEGORY_META[categoryId] || { label: categoryId || 'Other', color: '#64748b' };

const formatMoney = (amount) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(safeNumber(amount))));

const formatSignedMoney = (amount) => {
  const numericAmount = Number(amount);
  const absoluteAmount = Number.isFinite(numericAmount) ? Math.abs(numericAmount) : 0;
  const sign = numericAmount > 0 ? '+' : numericAmount < 0 ? '-' : '';
  return `${sign}${formatMoney(absoluteAmount)}`;
};

const formatPercent = (value) => `${Math.round(safeNumber(value) * 100)}%`;

const periodLabel = (month) => {
  const [year, monthNumber] = String(month).split('-').map(Number);
  if (!year || !monthNumber) return month;
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

const parseMonth = (month) => {
  const [year, monthNumber] = String(month).split('-').map(Number);
  return new Date(year, monthNumber - 1, 1);
};

const shiftMonth = (month, offset) => {
  const date = parseMonth(month);
  date.setMonth(date.getMonth() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const toDate = (dateString) => {
  if (!dateString) return null;
  const [year, monthNumber, day] = String(dateString).split('-').map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(monthNumber) || !Number.isInteger(day)) return null;
  return new Date(year, monthNumber - 1, day);
};

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return entities[character];
  });

const expenseOnly = (transactions) =>
  transactions.filter((transaction) => transaction && transaction.type === 'expense');

const sumByType = (transactions, type) =>
  transactions
    .filter((transaction) => transaction && transaction.type === type)
    .reduce((total, transaction) => total + safeNumber(transaction.amount), 0);

const summarizeExpenses = (transactions) => {
  const summary = {};
  expenseOnly(transactions).forEach((transaction) => {
    const category = transaction.category || 'other';
    summary[category] = (summary[category] || 0) + safeNumber(transaction.amount);
  });
  return summary;
};

const buildCategoryTotals = (transactions, currentMonth) => {
  const totals = {};
  expenseOnly(
    transactions.filter(
      (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
    ),
  ).forEach((transaction) => {
    const category = transaction.category || 'other';
    totals[category] = (totals[category] || 0) + safeNumber(transaction.amount);
  });

  return Object.entries(totals)
    .map(([categoryId, amount]) => ({
      categoryId,
      label: categoryMeta(categoryId).label,
      color: categoryMeta(categoryId).color,
      amount,
    }))
    .sort((a, b) => b.amount - a.amount);
};

const average = (values) => {
  if (!values.length) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
};

const standardDeviation = (values) => {
  if (values.length < 2) return 0;
  const mean = average(values);
  return Math.sqrt(
    values.reduce((total, value) => total + (value - mean) ** 2, 0) / values.length,
  );
};

const buildTopMovers = (transactions, currentMonth) => {
  const previousMonth = shiftMonth(currentMonth, -1);
  let currentTransactions = transactions.filter(
    (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
  );
  let previousTransactions = transactions.filter(
    (transaction) => transaction && transaction.date && transaction.date.startsWith(previousMonth),
  );
  let comparisonLabel = 'last month';

  if (!previousTransactions.length && currentTransactions.length > 1) {
    const sorted = currentTransactions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const midpoint = Math.ceil(sorted.length / 2);
    previousTransactions = sorted.slice(0, midpoint);
    currentTransactions = sorted.slice(midpoint);
    comparisonLabel = 'earlier this month';
  }

  const currentByCategory = summarizeExpenses(currentTransactions);
  const previousByCategory = summarizeExpenses(previousTransactions);
  const categoryIds = Array.from(
    new Set([...Object.keys(currentByCategory), ...Object.keys(previousByCategory)]),
  );

  return categoryIds
    .map((categoryId) => {
      const current = currentByCategory[categoryId] || 0;
      const previous = previousByCategory[categoryId] || 0;
      const delta = current - previous;
      const percent = previous > 0 ? (delta / previous) * 100 : current > 0 ? 100 : 0;
      return {
        categoryId,
        label: categoryMeta(categoryId).label,
        color: categoryMeta(categoryId).color,
        current,
        previous,
        delta,
        percent,
        direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
        comparisonLabel,
      };
    })
    .filter((item) => item.current > 0 || item.previous > 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4);
};

const buildUnusual = (transactions, currentMonth) => {
  const currentExpenses = expenseOnly(
    transactions.filter(
      (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
    ),
  );

  const amountsByCategory = currentExpenses.reduce((grouped, transaction) => {
    const category = transaction.category || 'other';
    if (!grouped[category]) grouped[category] = [];
    grouped[category].push(safeNumber(transaction.amount));
    return grouped;
  }, {});

  return currentExpenses
    .map((transaction) => {
      const amount = safeNumber(transaction.amount);
      const category = transaction.category || 'other';
      const categoryAmounts = amountsByCategory[category] || [];
      const label = categoryMeta(category).label;
      let score = 0;
      let reason = '';

      if (categoryAmounts.length >= 4) {
        const mean = average(categoryAmounts);
        const deviation = standardDeviation(categoryAmounts);
        if (deviation > 0) score = (amount - mean) / deviation;
        if (score >= 1.8) {
          reason = `${score.toFixed(1)}x above typical ${label.toLowerCase()} spending`;
        } else if (amount > mean * 1.7) {
          score = amount / mean;
          reason = `${formatMoney(amount)} is unusually large for ${label.toLowerCase()}`;
        }
      } else if (categoryAmounts.length >= 2) {
        const mean = average(categoryAmounts);
        if (amount > mean * 1.6) {
          score = amount / mean;
          reason = `${(amount / mean).toFixed(1)}x the average ${label.toLowerCase()} payment`;
        }
      } else if (amount >= 250) {
        score = amount / 250;
        reason = `Largest single ${label.toLowerCase()} payment this month`;
      }

      return {
        id: transaction.id,
        date: transaction.date,
        amount,
        category,
        label,
        score,
        reason,
      };
    })
    .filter((item) => item.score > 0 && item.reason)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
};

const buildWeekdayPattern = (transactions, currentMonth) => {
  const days = [
    { weekday: 'Sunday', shortLabel: 'Sun', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Monday', shortLabel: 'Mon', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Tuesday', shortLabel: 'Tue', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Wednesday', shortLabel: 'Wed', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Thursday', shortLabel: 'Thu', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Friday', shortLabel: 'Fri', income: 0, spent: 0, count: 0, net: 0 },
    { weekday: 'Saturday', shortLabel: 'Sat', income: 0, spent: 0, count: 0, net: 0 },
  ];

  transactions
    .filter(
      (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
    )
    .forEach((transaction) => {
      const date = toDate(transaction.date);
      if (!date) return;
      const day = days[date.getDay()];
      const amount = safeNumber(transaction.amount);
      day.count += 1;
      if (transaction.type === 'income') day.income += amount;
      if (transaction.type === 'expense') day.spent += amount;
      day.net = day.income - day.spent;
    });

  const activeDays = days.filter((day) => day.count > 0);
  const peakSpendingDay = activeDays.length
    ? activeDays.reduce((peak, day) => (day.spent > peak.spent ? day : peak), activeDays[0])
    : null;
  const quietestSpendingDay = activeDays.length
    ? activeDays.reduce((quiet, day) => (day.spent < quiet.spent ? day : quiet), activeDays[0])
    : null;

  return { days, peakSpendingDay, quietestSpendingDay };
};

const buildSavingsRate = (transactions, currentMonth) => {
  const currentTransactions = transactions.filter(
    (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
  );
  const income = sumByType(currentTransactions, 'income');
  const spent = sumByType(currentTransactions, 'expense');
  const savingsExpense = currentTransactions
    .filter(
      (transaction) =>
        transaction && transaction.type === 'expense' && transaction.category === 'savings',
    )
    .reduce((total, transaction) => total + safeNumber(transaction.amount), 0);
  const net = income - spent;
  const contributionRate = income > 0 ? savingsExpense / income : 0;
  const netRate = income > 0 ? Math.max(0, net) / income : 0;

  return {
    income,
    spent,
    net,
    savingsExpense,
    contributionRate,
    netRate,
    rate: contributionRate,
    monthLabel: periodLabel(currentMonth),
  };
};

const generateSentences = ({
  categoryTotals,
  topMovers,
  unusual,
  weekdayPattern,
  savingsRate,
  transactionCount,
}) => {
  const sentences = [];

  if (savingsRate.income === 0 && savingsRate.spent === 0) {
    sentences.push('No transactions were recorded for this month yet.');
  } else {
    sentences.push(
      `${formatMoney(savingsRate.income)} in income and ${formatMoney(
        savingsRate.spent,
      )} in spending were recorded across ${transactionCount} transaction${
        transactionCount === 1 ? '' : 's'
      }.`,
    );
  }

  const topExpense = categoryTotals[0];
  if (topExpense) {
    sentences.push(
      `Your largest spending category was ${topExpense.label} at ${formatMoney(topExpense.amount)}.`,
    );
  } else {
    sentences.push('There is not enough category data yet to identify a largest spending category.');
  }

  const mover = topMovers[0];
  if (mover) {
    const directionWord =
      mover.direction === 'up' ? 'rose' : mover.direction === 'down' ? 'fell' : 'held steady';
    sentences.push(
      `The biggest shift was ${mover.label}, which ${directionWord} by ${formatSignedMoney(
        mover.delta,
      )} compared with ${mover.comparisonLabel}.`,
    );
  } else {
    sentences.push('No meaningful category movement is available yet.');
  }

  if (weekdayPattern.peakSpendingDay) {
    sentences.push(
      `Spending peaked on ${weekdayPattern.peakSpendingDay.weekday}, when ${formatMoney(
        weekdayPattern.peakSpendingDay.spent,
      )} was recorded.`,
    );
  } else {
    sentences.push('Add at least one dated transaction to reveal a weekday spending pattern.');
  }

  if (unusual[0]) {
    sentences.push(
      `Watch ${unusual[0].label.toLowerCase()}: ${escapeHtml(
        unusual[0].reason,
      )} on ${unusual[0].date}.`,
    );
  } else {
    sentences.push('No unusual transactions stood out compared with typical spending.');
  }

  sentences.push(
    savingsRate.income > 0
      ? `Your savings contribution rate is ${formatPercent(
          savingsRate.contributionRate,
        )}, with ${formatMoney(savingsRate.savingsExpense)} moved to savings.`
      : 'Record income to estimate a savings contribution rate.',
  );

  return sentences;
};

export function computeInsights(state) {
  const transactions =
    state && Array.isArray(state.transactions) ? state.transactions : getState().transactions;
  const currentMonth =
    state && typeof state.month === 'string' && /^\d{4}-\d{2}$/.test(state.month)
      ? state.month
      : monthKey();

  const currentTransactions = transactions.filter(
    (transaction) => transaction && transaction.date && transaction.date.startsWith(currentMonth),
  );

  const topMovers = buildTopMovers(transactions, currentMonth);
  const unusual = buildUnusual(transactions, currentMonth);
  const weekdayPattern = buildWeekdayPattern(transactions, currentMonth);
  const savingsRate = buildSavingsRate(transactions, currentMonth);
  const categoryTotals = buildCategoryTotals(transactions, currentMonth);
  const sentences = generateSentences({
    categoryTotals,
    topMovers,
    unusual,
    weekdayPattern,
    savingsRate,
    transactionCount: currentTransactions.length,
  });

  return {
    topMovers,
    unusual,
    weekdayPattern,
    savingsRate,
    sentences,
  };
}

const svgLinearBar = (fraction, color) => {
  const safeFraction = Math.max(0, Math.min(1, safeNumber(fraction)));
  const width = safeFraction === 0 ? 0 : Math.max(2, Math.round(safeFraction * 100));
  return `<svg width="100%" height="14" viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-hidden="true"><rect x="0" y="6" width="100" height="2" rx="1" fill="#e2e8f0"></rect><rect x="0" y="4" width="${width}" height="6" rx="3" fill="${color}"></rect></svg>`;
};

const svgDeltaBar = (fraction, color) => {
  const numericFraction = Number.isFinite(Number(fraction)) ? Number(fraction) : 0;
  const safeFraction = Math.max(0, Math.min(1, Math.abs(numericFraction)));
  const width = safeFraction === 0 ? 0 : Math.max(4, Math.round(safeFraction * 48));
  const x = numericFraction < 0 ? 50 - width : 50;
  return `<svg width="100%" height="14" viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-hidden="true"><rect x="0" y="6" width="100" height="2" rx="1" fill="#e2e8f0"></rect><rect x="${x}" y="4" width="${width}" height="6" rx="3" fill="${color}"></rect></svg>`;
};

const svgVerticalBar = (value, max, color) => {
  const ratio = max > 0 ? safeNumber(value) / max : 0;
  const height = value > 0 ? Math.max(3, Math.round(ratio * 56)) : 1;
  const y = 60 - height;
  return `<svg width="30" height="62" viewBox="0 0 30 62" role="img" aria-label="bar"><rect x="4" y="${y}" width="22" height="${height}" rx="3" fill="${color}"></rect></svg>`;
};

const emptyCard = (message) => `<div class="empty-state">${escapeHtml(message)}</div>`;

export function renderInsights(state) {
  const source = state && Array.isArray(state.transactions) ? state : getState();
  const { topMovers, unusual, weekdayPattern, savingsRate, sentences } = computeInsights(source);

  const movingScale = topMovers.length
    ? Math.max(...topMovers.map((item) => Math.abs(item.delta)))
    : 0;
  const maxDaySpend = Math.max(...weekdayPattern.days.map((day) => day.spent), 0);

  const savingsCard = `
    <article class="insight-card savings-card">
      <div class="card-label">Savings rate</div>
      <div class="card-number">${formatPercent(savingsRate.rate)}</div>
      <div class="card-subtext">${formatMoney(savingsRate.savingsExpense)} moved to savings from ${formatMoney(
        savingsRate.income,
      )} income.</div>
      <div class="svg-bar">${svgLinearBar(savingsRate.rate, '#16a34a')}</div>
      <div class="card-foot">Net position ${formatSignedMoney(savingsRate.net)} · ${savingsRate.monthLabel}</div>
    </article>`;

  const moverItems = topMovers.length
    ? topMovers
        .map((mover) => {
          const color =
            mover.direction === 'up' ? '#dc2626' : mover.direction === 'down' ? '#16a34a' : '#64748b';
          const direction =
            mover.direction === 'up' ? 'Plus' : mover.direction === 'down' ? 'Down' : 'Flat';
          return `
            <li class="mover-row">
              <div class="mover-label">
                <span class="dot" style="--dot:${escapeHtml(mover.color)}"></span>
                <strong>${escapeHtml(mover.label)}</strong>
                <span class="direction ${mover.direction}">${direction}</span>
              </div>
              <div class="mover-value">${formatSignedMoney(mover.delta)}</div>
              <div class="svg-bar">${svgDeltaBar(movingScale ? mover.delta / movingScale : 0, color)}</div>
            </li>`;
        })
        .join('')
    : emptyCard('Add more transactions to compare category movement.');

  const topMoversCard = `
    <article class="insight-card">
      <div class="card-label">Top movers</div>
      <h2>Biggest spending shifts</h2>
      <ul class="insight-list">${moverItems}</ul>
    </article>`;

  const unusualItems = unusual.length
    ? unusual
        .map(
          (item) => `
            <li class="unusual-row">
              <div class="unusual-copy">
                <strong>${escapeHtml(item.label)}</strong>
                <p>${escapeHtml(item.reason)}</p>
              </div>
              <div class="unusual-value">
                <strong>${formatMoney(item.amount)}</strong>
                <span>${escapeHtml(item.date)}</span>
              </div>
            </li>`,
        )
        .join('')
    : emptyCard('No outlier-sized transactions found this month.');

  const unusualCard = `
    <article class="insight-card">
      <div class="card-label">Unusual activity</div>
      <h2>Transactions that stand out</h2>
      <ul class="insight-list">${unusualItems}</ul>
    </article>`;

  const weekdayBars = weekdayPattern.days
    .map((day) => {
      const isPeak =
        weekdayPattern.peakSpendingDay && day.weekday === weekdayPattern.peakSpendingDay.weekday;
      const color = isPeak ? '#dc2626' : '#2563eb';
      return `
        <div class="weekday-bar ${isPeak ? 'is-peak' : ''}">
          <span class="weekday-amount">${day.count ? formatMoney(day.spent) : '·'}</span>
          ${svgVerticalBar(day.spent, maxDaySpend, color)}
          <small>${day.shortLabel}</small>
        </div>`;
    })
    .join('');

  const patternSummary = weekdayPattern.peakSpendingDay
    ? `Peak day: ${weekdayPattern.peakSpendingDay.weekday} with ${formatMoney(
        weekdayPattern.peakSpendingDay.spent,
      )}.`
    : 'No dated transactions yet.';

  const weekdayCard = `
    <article class="insight-card wide">
      <div class="card-label">Weekday pattern</div>
      <h2>When money leaves your account</h2>
      <div class="weekday-bars">${weekdayBars}</div>
      <p class="pattern-note">${escapeHtml(patternSummary)}</p>
    </article>`;

  const sentenceItems = sentences.length
    ? sentences.map((sentence) => `<li>${sentence}</li>`).join('')
    : emptyCard('No insights available.');

  const sentenceCard = `
    <article class="insight-card wide">
      <div class="card-label">Plain-English insights</div>
      <h2>What your numbers say</h2>
      <ul class="sentence-list">${sentenceItems}</ul>
    </article>`;

  return `
    <section class="insights-page">
      <style>
        .insights-page{font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;max-width:1120px;margin:0 auto;padding:24px}
        .insights-page h2{margin:8px 0 16px;font-size:20px;line-height:1.2;color:#0f172a}
        .insight-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px}
        .insight-card{background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:20px;box-shadow:0 12px 30px rgba(15,23,42,.06)}
        .insight-card.wide{grid-column:1 / -1}
        .card-label{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#64748b}
        .card-number{font-size:40px;font-weight:800;letter-spacing:-.04em;color:#0f172a}
        .card-subtext,.card-foot{margin:8px 0 14px;color:#475569;font-size:14px}
        .card-foot{font-size:12px;color:#94a3b8}
        .svg-bar{width:100%}
        .insight-list{display:flex;flex-direction:column;gap:16px;margin:0;padding:0;list-style:none}
        .mover-row,.unusual-row{display:flex;align-items:center;gap:14px;border-bottom:1px solid #f1f5f9;padding-bottom:12px}
        .mover-label{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
        .dot{width:10px;height:10px;border-radius:999px;background:var(--dot,#2563eb);display:inline-block;flex:none}
        .direction{font-size:11px;font-weight:700;padding:3px 7px;border-radius:999px;text-transform:uppercase;letter-spacing:.04em}
        .direction.up{background:#fef2f2;color:#dc2626}
        .direction.down{background:#f0fdf4;color:#16a34a}
        .direction.flat{background:#f1f5f9;color:#64748b}
        .mover-value{font-weight:800;color:#0f172a;white-space:nowrap}
        .unusual-row{align-items:flex-start}
        .unusual-copy{flex:1}
        .unusual-copy p{margin:2px 0 0;color:#64748b;font-size:13px;line-height:1.35}
        .unusual-value{text-align:right}
        .unusual-value strong,.unusual-value span{display:block}
        .unusual-value strong{color:#0f172a}
        .unusual-value span{color:#94a3b8;font-size:12px}
        .weekday-bars{display:grid;grid-template-columns:repeat(7,1fr);gap:10px;align-items:end}
        .weekday-bar{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#0f172a}
        .weekday-amount{font-size:11px;color:#94a3b8}
        .weekday-bar small{color:#475569}
        .weekday-bar.is-peak svg rect{outline:2px solid #fee2e2;outline-offset:1px}
        .pattern-note{margin:14px 0 0;color:#475569;font-size:14px}
        .sentence-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin:0;padding:0;list-style:none}
        .sentence-list li{background:#f8fafc;border-left:4px solid #2563eb;border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.45;color:#334155}
        .empty-state{padding:18px;border:1px dashed #cbd5e1;border-radius:12px;color:#64748b;font-size:14px}
      </style>
      <header class="insights-header">
        <p class="card-label">Household budget insights</p>
        <h1>Money insights</h1>
      </header>
      <div class="insight-grid">
        ${savingsCard}
        ${topMoversCard}
        ${unusualCard}
        ${weekdayCard}
        ${sentenceCard}
      </div>
    </section>`;
}
