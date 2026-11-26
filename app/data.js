const STORAGE_KEY = 'rk-budget-v1';

const monthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const isoDate = (month, day) => `${month}-${String(day).padStart(2, '0')}`;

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

const canStore = typeof localStorage !== 'undefined';

const makeId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const validMonth = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) return false;
  const [year, monthNumber] = value.split('-').map(Number);
  return Number.isInteger(year) && year >= 0 && monthNumber >= 1 && monthNumber <= 12;
};

const validDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, monthNumber, day] = value.split('-').map(Number);
  const date = new Date(year, monthNumber - 1, day);
  return (
    Number.isInteger(year) &&
    year >= 0 &&
    date.getFullYear() === year &&
    date.getMonth() === monthNumber - 1 &&
    date.getDate() === day
  );
};

const nonNegativeNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
};

const sanitizeTransaction = (transaction) => {
  if (!transaction || typeof transaction !== 'object') return null;

  const amount = nonNegativeNumber(transaction.amount);
  if (amount <= 0 || !validDate(transaction.date)) return null;

  const type = transaction.type === 'income' ? 'income' : 'expense';
  const fallbackCategory = type === 'income' ? 'salary' : 'groceries';
  const category = CATEGORIES.some((item) => item.id === transaction.category && item.type === type)
    ? transaction.category
    : fallbackCategory;

  return {
    id: typeof transaction.id === 'string' && transaction.id ? transaction.id : makeId('tx'),
    date: transaction.date,
    type,
    category,
    amount,
    note: typeof transaction.note === 'string' ? transaction.note.trim() : '',
  };
};

const sanitizeGoal = (goal) => {
  if (!goal || typeof goal !== 'object') return null;

  const name = typeof goal.name === 'string' ? goal.name.trim() : '';
  const target = nonNegativeNumber(goal.target);
  if (!name || target <= 0) return null;

  return {
    id: typeof goal.id === 'string' && goal.id ? goal.id : makeId('goal'),
    name,
    target,
    saved: nonNegativeNumber(goal.saved),
    color:
      typeof goal.color === 'string' && /^#[0-9a-f]{6}$/i.test(goal.color)
        ? goal.color
        : '#0ea5e9',
  };
};

const normalizeStoredState = (stored) => {
  const budgets = Object.entries(DEFAULT_BUDGETS).reduce((normalized, [category, fallback]) => {
    normalized[category] =
      stored.budgets && typeof stored.budgets === 'object'
        ? nonNegativeNumber(stored.budgets[category], fallback)
        : fallback;
    return normalized;
  }, {});

  const goals = Array.isArray(stored.goals)
    ? stored.goals.map(sanitizeGoal).filter(Boolean)
    : DEFAULT_GOALS.map((goal) => ({ ...goal }));

  const transactions = (Array.isArray(stored.transactions) ? stored.transactions : [])
    .map(sanitizeTransaction)
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return {
    version: 1,
    month: validMonth(stored.month) ? stored.month : monthKey(),
    budgets,
    goals,
    transactions,
  };
};

export const CATEGORIES = [
  { id: 'groceries', label: 'Groceries', type: 'expense', color: '#2563eb' },
  { id: 'rent-mortgage', label: 'Rent/Mortgage', type: 'expense', color: '#7c3aed' },
  { id: 'utilities', label: 'Utilities', type: 'expense', color: '#0d9488' },
  { id: 'transport', label: 'Transport', type: 'expense', color: '#ea580c' },
  { id: 'health', label: 'Health', type: 'expense', color: '#dc2626' },
  { id: 'education', label: 'Education', type: 'expense', color: '#ca8a04' },
  { id: 'entertainment', label: 'Entertainment', type: 'expense', color: '#db2777' },
  { id: 'savings', label: 'Savings', type: 'expense', color: '#16a34a' },
  { id: 'salary', label: 'Salary', type: 'income', color: '#0f766e' },
  { id: 'side-income', label: 'Side income', type: 'income', color: '#0891b2' },
];

const DEFAULT_BUDGETS = {
  groceries: 800,
  'rent-mortgage': 2750,
  utilities: 450,
  transport: 220,
  health: 400,
  education: 600,
  entertainment: 400,
  savings: 1600,
};

const DEFAULT_GOALS = [
  { id: 'emergency-fund', name: 'Emergency fund', target: 15000, saved: 9200, color: '#0ea5e9' },
  { id: 'family-holiday', name: 'Family holiday', target: 6000, saved: 2450, color: '#f97316' },
  { id: 'new-laptop', name: 'New laptop', target: 1800, saved: 1300, color: '#8b5cf6' },
];

const RECURRING_BILLS = [
  { id: 'rent-mortgage', name: 'Rent/Mortgage', category: 'rent-mortgage', amount: 2750, day: 1 },
  { id: 'electricity', name: 'Electricity', category: 'utilities', amount: 145, day: 3 },
  { id: 'home-internet', name: 'Home internet', category: 'utilities', amount: 89, day: 10 },
  { id: 'health-insurance', name: 'Health insurance', category: 'health', amount: 220, day: 12 },
  { id: 'mobile-plans', name: 'Mobile plans', category: 'utilities', amount: 122, day: 18 },
  { id: 'streaming', name: 'Streaming subscriptions', category: 'entertainment', amount: 34, day: 28 },
];

const seedPlan = () => {
  const month = monthKey();
  const today = new Date();
  const todayDay = today.getDate();
  const day = (planned) => Math.min(planned, todayDay);
  const date = (planned) => isoDate(month, day(planned));
  const tx = (plannedDay, type, category, amount, note) => ({
    id: makeId('tx'),
    date: date(plannedDay),
    type,
    category,
    amount,
    note,
  });

  return {
    version: 1,
    month,
    budgets: { ...DEFAULT_BUDGETS },
    goals: DEFAULT_GOALS.map((goal) => ({ ...goal })),
    transactions: [
      tx(1, 'income', 'salary', 9500, 'Monthly salary'),
      tx(1, 'expense', 'rent-mortgage', 2750, 'Monthly rent'),
      tx(2, 'expense', 'savings', 800, 'Emergency fund transfer'),
      tx(2, 'expense', 'transport', 60, 'Fuel top-up'),
      tx(3, 'expense', 'utilities', 145, 'Electricity bill'),
      tx(4, 'expense', 'groceries', 168, 'Weekly supermarket'),
      tx(5, 'expense', 'utilities', 68, 'Water bill'),
      tx(5, 'expense', 'education', 180, 'School supplies'),
      tx(6, 'expense', 'transport', 18, 'Bus pass reload'),
      tx(6, 'expense', 'entertainment', 45, 'Cinema night'),
      tx(7, 'expense', 'health', 85, 'Pharmacy'),
      tx(8, 'income', 'side-income', 1250, 'Freelance article'),
      tx(9, 'expense', 'transport', 42, 'Toll and parking'),
      tx(10, 'expense', 'utilities', 89, 'Home internet'),
      tx(11, 'expense', 'groceries', 203, 'Groceries and household'),
      tx(12, 'expense', 'entertainment', 82, 'Family dinner'),
      tx(13, 'expense', 'education', 260, 'Children tutoring'),
      tx(14, 'expense', 'transport', 55, 'Fuel top-up'),
      tx(14, 'expense', 'savings', 500, 'Retirement savings'),
      tx(15, 'expense', 'groceries', 96, 'Vegetable market'),
      tx(16, 'expense', 'entertainment', 34, 'Streaming subscriptions'),
      tx(17, 'expense', 'health', 220, 'Dental checkup'),
      tx(18, 'expense', 'utilities', 122, 'Mobile plans'),
      tx(19, 'expense', 'transport', 28, 'Train fare'),
      tx(20, 'expense', 'entertainment', 120, 'Concert ticket'),
      tx(21, 'expense', 'groceries', 186, 'Weekly supermarket'),
      tx(22, 'income', 'side-income', 750, 'Weekend workshop'),
      tx(23, 'expense', 'entertainment', 65, 'Game night'),
      tx(24, 'expense', 'education', 149, 'Online course'),
      tx(25, 'expense', 'transport', 16, 'Taxi ride'),
      tx(25, 'expense', 'savings', 300, 'Education savings'),
      tx(26, 'expense', 'groceries', 112, 'Pantry restock'),
    ],
  };
};

const createSeed = () => {
  const seed = seedPlan();
  seed.transactions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return seed;
};

const readState = () => {
  if (!canStore) return null;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const persist = (nextState) => {
  if (!canStore) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    return;
  }
};

let state = readState();

if (!state) {
  state = createSeed();
  persist(state);
} else {
  state = normalizeStoredState(state);
  persist(state);
}

export function getState() {
  return state;
}

export function getMonthKey() {
  return monthKey();
}

export { monthKey };

export function getCategories() {
  return CATEGORIES;
}

export function getCategory(categoryId) {
  return CATEGORIES.find((category) => category.id === categoryId);
}

export function getTransactions() {
  return state.transactions;
}

export function getCurrentTransactions() {
  return state.transactions.filter((transaction) => transaction.date.startsWith(monthKey()));
}

export function addTransaction({ type, amount, category, note, date }) {
  const normalizedType = type === 'income' ? 'income' : 'expense';
  const numericAmount = Math.abs(Number(amount));
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return null;
  if (!CATEGORIES.some((item) => item.id === category && item.type === normalizedType)) return null;

  const now = new Date();
  const fallbackDate = `${monthKey()}-${String(now.getDate()).padStart(2, '0')}`;
  const transactionDate = date || fallbackDate;
  if (!validDate(transactionDate)) return null;

  const transaction = {
    id: makeId('tx'),
    date: transactionDate,
    type: normalizedType,
    category,
    amount: numericAmount,
    note: note || '',
  };

  state.transactions.push(transaction);
  state.transactions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  persist(state);
  return transaction;
}

export function deleteTransaction(transactionId) {
  state.transactions = state.transactions.filter((transaction) => transaction.id !== transactionId);
  persist(state);
}

export function getTransaction(transactionId) {
  return state.transactions.find((transaction) => transaction.id === transactionId);
}

export function updateTransaction(transactionId, { type, amount, category, note, date }) {
  const transaction = state.transactions.find((item) => item.id === transactionId);
  if (!transaction) return null;

  const normalizedType = type === 'income' ? 'income' : 'expense';
  const numericAmount = Math.abs(Number(amount));
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return null;
  if (!validDate(date)) return null;
  if (!CATEGORIES.some((item) => item.id === category && item.type === normalizedType)) return null;

  transaction.type = normalizedType;
  transaction.amount = numericAmount;
  transaction.category = category;
  transaction.note = note || '';
  transaction.date = date;

  state.transactions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  persist(state);
  return transaction;
}

export function resetSeed() {
  state = createSeed();
  persist(state);
  return state;
}

export function getSummary() {
  const transactions = getCurrentTransactions();
  const income = transactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((total, transaction) => total + transaction.amount, 0);
  const spent = transactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((total, transaction) => total + transaction.amount, 0);
  const byCategory = CATEGORIES.filter((category) => category.type === 'expense')
    .map((category) => {
      const amount = transactions
        .filter((transaction) => transaction.category === category.id && transaction.type === 'expense')
        .reduce((total, transaction) => total + transaction.amount, 0);
      return { ...category, amount, budget: state.budgets[category.id] || 0 };
    })
    .filter((category) => category.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    month: periodLabel(monthKey()),
    monthKey: monthKey(),
    transactionCount: transactions.length,
    income,
    spent,
    balance: income - spent,
    byCategory,
    recent: [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
  };
}

export function getBudgetOverview() {
  const summary = getSummary();
  const categories = CATEGORIES.filter((category) => category.type === 'expense').map((category) => {
    const budget = state.budgets[category.id] || 0;
    const spent = summary.byCategory.find((item) => item.id === category.id)?.amount || 0;
    return {
      ...category,
      budget,
      spent,
      remaining: budget - spent,
      percentage: budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0,
    };
  });

  return {
    month: summary.month,
    monthKey: summary.monthKey,
    totalBudget: categories.reduce((total, category) => total + category.budget, 0),
    totalSpent: categories.reduce((total, category) => total + category.spent, 0),
    totalRemaining: categories.reduce((total, category) => total + category.remaining, 0),
    categories,
    overSpent: categories.filter((category) => category.remaining < 0),
  };
}

export function getBudgetHealthScore() {
  const overview = getBudgetOverview();
  const usedPercentage =
    overview.totalBudget > 0
      ? Math.min(100, Math.round((overview.totalSpent / overview.totalBudget) * 100))
      : 0;
  const unusedPercentage = Math.max(0, 100 - usedPercentage);
  const score = Math.max(
    0,
    Math.min(100, unusedPercentage - Math.min(25, overview.overSpent.length * 5)),
  );

  let status = 'On track';
  let tone = 'positive';
  if (score < 55) {
    status = 'Needs attention';
    tone = 'negative';
  } else if (score < 80) {
    status = 'Watchful';
    tone = 'warning';
  }

  return {
    score,
    status,
    tone,
    usedPercentage,
    totalBudget: overview.totalBudget,
    totalSpent: overview.totalSpent,
    totalRemaining: overview.totalRemaining,
    overSpentCount: overview.overSpent.length,
  };
}

export function getUpcomingBills(limit = 6) {
  const today = new Date();
  const currentMonth = monthKey();
  const currentDay = today.getDate();

  const bills = RECURRING_BILLS.flatMap((bill) => {
    const occurrences = [];

    for (let offset = 0; occurrences.length < 2; offset += 1) {
      const month = shiftMonth(currentMonth, offset);
      const date = isoDate(month, bill.day);
      const [year, monthNumber, day] = date.split('-').map(Number);
      const due = new Date(year, monthNumber - 1, day);
      const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const daysUntil = Math.round((due - startOfToday) / 86400000);

      if ((offset === 0 && bill.day >= currentDay) || offset > 0) {
        occurrences.push({
          ...bill,
          date,
          daysUntil: Math.max(0, daysUntil),
        });
      }
    }

    return occurrences;
  });

  return bills
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export function setBudget(categoryId, amount) {
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_BUDGETS, categoryId)) return;
  const numericAmount = Number(amount);
  state.budgets[categoryId] = Number.isFinite(numericAmount) ? Math.max(0, numericAmount) : 0;
  persist(state);
}

export function getGoals() {
  return state.goals;
}

const GOAL_COLORS = ['#0ea5e9', '#f97316', '#8b5cf6', '#10b981', '#ef4444', '#eab308', '#14b8a6'];

export function addGoal({ name, target, saved = 0 }) {
  const trimmedName = String(name || '').trim();
  const numericTarget = Number(target);
  const numericSaved = Number(saved);
  if (!trimmedName || !Number.isFinite(numericTarget) || numericTarget <= 0) return null;

  const goal = {
    id: makeId('goal'),
    name: trimmedName,
    target: numericTarget,
    saved: Math.max(0, Number.isFinite(numericSaved) ? numericSaved : 0),
    color: GOAL_COLORS[state.goals.length % GOAL_COLORS.length],
  };

  state.goals.push(goal);
  persist(state);
  return goal;
}

export function setGoalSaved(goalId, savedAmount) {
  const goal = state.goals.find((item) => item.id === goalId);
  const numericSaved = Number(savedAmount);
  if (!goal || !Number.isFinite(numericSaved) || numericSaved < 0) return null;
  goal.saved = numericSaved;
  persist(state);
  return goal;
}

export function addGoalContribution(goalId, amount) {
  const goal = state.goals.find((item) => item.id === goalId);
  const numericAmount = Number(amount);
  if (!goal || !Number.isFinite(numericAmount) || numericAmount <= 0) return null;
  goal.saved += numericAmount;
  persist(state);
  return goal;
}

export function getReportMonths(limit = 6) {
  const anchor = monthKey();
  const months = [];

  for (let offset = 0; months.length < limit; offset += 1) {
    months.push(shiftMonth(anchor, -offset));
  }

  return months;
}

export function getReportsData(selectedMonth = monthKey()) {
  const months = getReportMonths(6).sort();
  const safeSelectedMonth = months.includes(selectedMonth) ? selectedMonth : months[months.length - 1];

  const monthSummaries = months.map((month) => {
    const monthTransactions = state.transactions.filter((transaction) =>
      transaction.date.startsWith(month),
    );
    const income = monthTransactions
      .filter((transaction) => transaction.type === 'income')
      .reduce((total, transaction) => total + transaction.amount, 0);
    const spent = monthTransactions
      .filter((transaction) => transaction.type === 'expense')
      .reduce((total, transaction) => total + transaction.amount, 0);
    const byCategory = CATEGORIES.filter((category) => category.type === 'expense').map(
      (category) => ({
        ...category,
        amount: monthTransactions
          .filter(
            (transaction) =>
              transaction.type === 'expense' && transaction.category === category.id,
          )
          .reduce((total, transaction) => total + transaction.amount, 0),
      }),
    );
    const savings =
      byCategory.find((category) => category.id === 'savings')?.amount || 0;

    return {
      month,
      label: periodLabel(month),
      income,
      spent,
      savings,
      byCategory,
    };
  });

  const selectedSummary =
    monthSummaries.find((item) => item.month === safeSelectedMonth) ||
    monthSummaries[monthSummaries.length - 1];

  return {
    months,
    selectedMonth: safeSelectedMonth,
    monthSummaries,
    selectedSummary,
  };
}

export function periodLabel(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function getDailyCashflow() {
  const transactions = getCurrentTransactions();
  const [year, monthNumber] = monthKey().split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1);
  const last = new Date(year, monthNumber, 0);
  const days = [];

  for (let dayNumber = 1; dayNumber <= last.getDate(); dayNumber += 1) {
    const date = isoDate(monthKey(), dayNumber);
    const dayTransactions = transactions.filter((transaction) => transaction.date === date);
    const income = dayTransactions
      .filter((transaction) => transaction.type === 'income')
      .reduce((total, transaction) => total + transaction.amount, 0);
    const spent = dayTransactions
      .filter((transaction) => transaction.type === 'expense')
      .reduce((total, transaction) => total + transaction.amount, 0);
    days.push({ day: dayNumber, weekday: new Date(year, monthNumber - 1, dayNumber).toLocaleDateString('en-US', { weekday: 'short' }), income, spent, net: income - spent, date });
  }

  return { days, firstWeekday: first.toLocaleDateString('en-US', { weekday: 'short' }) };
}
