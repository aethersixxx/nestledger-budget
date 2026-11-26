import {
  addGoal,
  addGoalContribution,
  addTransaction,
  deleteTransaction,
  getCategories,
  getTransaction,
  resetSeed,
  setBudget,
  setGoalSaved,
  updateTransaction,
} from './data.js';
import * as views from './views.js';

const app = document.getElementById('app');

const routes = {
  '#/dashboard': {
    title: 'Dashboard',
    suffix: ' | RumahKita Budget',
    render: views.dashboard,
  },
  '#/transactions': {
    title: 'Transactions',
    suffix: ' | RumahKita Budget',
    render: views.transactions,
  },
  '#/budget': {
    title: 'Budget',
    suffix: ' | RumahKita Budget',
    render: views.budget,
  },
  '#/reports': {
    title: 'Reports',
    suffix: ' | RumahKita Budget',
    render: views.reports,
  },
  '#/goals': {
    title: 'Goals',
    suffix: ' | RumahKita Budget',
    render: views.goals,
  },
  '#/insights': {
    title: 'Insights',
    suffix: ' | RumahKita Budget',
    render: views.insights,
  },
  '#/bills': {
    title: 'Bills',
    suffix: ' | RumahKita Budget',
    render: views.bills,
  },
};

const readRoute = () => {
  const raw = location.hash || '#/dashboard';
  const [hashPart, queryPart] = raw.split('?');
  const hash = hashPart === '#' || hashPart === '#/' ? '#/dashboard' : hashPart;
  const params = new URLSearchParams(queryPart || '');
  const route = routes[hash] || {
    title: 'Not found',
    suffix: ' | RumahKita Budget',
    render: views.notFound,
  };
  return {
    hash,
    route,
    params,
  };
};

const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
document.body.appendChild(toast);

let toastTimer;
const showToast = (message) => {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
};

const setActiveLink = (hash) => {
  const routeHash = hash.split('?')[0];
  document.querySelectorAll('.nav-link').forEach((link) => {
    const isActive = link.getAttribute('href') === routeHash;
    link.classList.toggle('active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
};

function render() {
  window.__shotReady = false;
  const { hash, route, params } = readRoute();
  document.title = `${route.title}${route.suffix}`;
  const renderContext = params.get('month') || undefined;
  app.innerHTML = route.render(renderContext);
  setActiveLink(hash);
  window.scrollTo(0, 0);
  window.__shotReady = true;
}

const valueFrom = (formData, key) => String(formData.get(key) || '').trim();

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const transactionCategoryOptions = (selected = '', type = '') => {
  return getCategories()
    .filter((category) => !type || category.type === type)
    .map(
      (category) =>
        `<option value="${escapeHtml(category.id)}" ${category.id === selected ? 'selected' : ''}>${escapeHtml(
          category.label,
        )}</option>`,
    )
    .join('');
};

function handleSubmit(event) {
  const form = event.target.closest('form');
  if (!form) return;

  if (form.dataset.form === 'transaction') {
    event.preventDefault();
    const data = new FormData(form);
    const transaction = addTransaction({
      type: data.get('type') || 'expense',
      amount: Number(data.get('amount')),
      category: data.get('category'),
      note: valueFrom(data, 'note'),
      date: data.get('date'),
    });

    if (!transaction) {
      form.classList.add('invalid');
      setTimeout(() => form.classList.remove('invalid'), 900);
      return;
    }

    render();
    showToast('Transaction added');
    return;
  }

  if (form.dataset.form === 'budget') {
    event.preventDefault();
    const category = form.dataset.category;
    const budget = Number(valueFrom(new FormData(form), 'budget'));
    setBudget(category, budget);
    render();
    showToast('Budget updated');
    return;
  }

  if (form.dataset.form === 'goal-saved') {
    event.preventDefault();
    const goal = setGoalSaved(form.dataset.goal, Number(valueFrom(new FormData(form), 'saved')));
    if (!goal) {
      form.classList.add('invalid');
      setTimeout(() => form.classList.remove('invalid'), 900);
      return;
    }
    render();
    showToast('Saved amount updated');
    return;
  }

  if (form.dataset.form === 'add-goal') {
    event.preventDefault();
    const data = new FormData(form);
    const goal = addGoal({
      name: data.get('name'),
      target: Number(data.get('target')),
      saved: Number(data.get('saved')),
    });
    if (!goal) {
      form.classList.add('invalid');
      setTimeout(() => form.classList.remove('invalid'), 900);
      return;
    }
    render();
    showToast('Goal added');
    return;
  }

  if (form.dataset.form === 'goal') {
    event.preventDefault();
    const data = new FormData(form);
    const goal = addGoalContribution(form.dataset.goal, Number(data.get('amount')));
    if (!goal) {
      form.classList.add('invalid');
      setTimeout(() => form.classList.remove('invalid'), 900);
      return;
    }
    render();
    showToast('Contribution added');
    return;
  }
}

function renderEditTransaction(transactionId) {
  const transaction = getTransaction(transactionId);
  const row = document.querySelector(`[data-transaction-id="${transactionId}"]`);
  if (!transaction || !row) return;

  const editor = document.createElement('tr');
  editor.className = 'transaction-edit-row';
  editor.dataset.editId = transaction.id;
  editor.innerHTML = `
    <td data-label="Date"><input class="edit-input" name="date" type="date" value="${escapeHtml(transaction.date)}" required></td>
    <td data-label="Category"><select class="edit-input" name="category" required>${transactionCategoryOptions(transaction.category, transaction.type)}</select></td>
    <td data-label="Note"><input class="edit-input" name="note" type="text" maxlength="80" value="${escapeHtml(transaction.note || '')}"></td>
    <td data-label="Type"><select class="edit-input" name="type">
      <option value="expense" ${transaction.type === 'expense' ? 'selected' : ''}>Expense</option>
      <option value="income" ${transaction.type === 'income' ? 'selected' : ''}>Income</option>
    </select></td>
    <td data-label="Amount"><input class="edit-input" name="amount" type="number" min="0.01" step="0.01" value="${escapeHtml(transaction.amount)}" required></td>
    <td data-label="Actions">
      <div class="row-actions">
        <button class="button button-ghost button-small" type="button" data-action="save-transaction-edit">Save</button>
        <button class="button button-ghost button-small" type="button" data-action="cancel-transaction-edit">Cancel</button>
      </div>
    </td>`;
  row.replaceWith(editor);
  editor.querySelector('[name="date"]').focus();
}

function saveTransactionEdit(actionTarget) {
  const row = actionTarget.closest('[data-edit-id]');
  if (!row) return;

  const date = row.querySelector('[name="date"]').value;
  const amount = Number(row.querySelector('[name="amount"]').value);
  const category = row.querySelector('[name="category"]').value;
  const type = row.querySelector('[name="type"]').value;
  const note = row.querySelector('[name="note"]').value.trim();
  const transaction = updateTransaction(row.dataset.editId, { date, amount, category, type, note });

  if (!transaction) {
    row.classList.add('invalid');
    showToast('Could not update transaction');
    setTimeout(() => row.classList.remove('invalid'), 900);
    return;
  }

  render();
  showToast('Transaction updated');
}

function handleClick(event) {
  const actionTarget = event.target.closest('[data-action]');
  if (!actionTarget) return;

  const action = actionTarget.dataset.action;
  if (action === 'edit-transaction') {
    renderEditTransaction(actionTarget.dataset.id);
    return;
  }

  if (action === 'save-transaction-edit') {
    saveTransactionEdit(actionTarget);
    return;
  }

  if (action === 'cancel-transaction-edit') {
    render();
    return;
  }

  if (action === 'delete-transaction') {
    if (window.confirm('Delete this transaction?')) {
      deleteTransaction(actionTarget.dataset.id);
      render();
      showToast('Transaction deleted');
    }
    return;
  }

  if (action === 'reset-demo') {
    if (window.confirm('Replace local data with the demo dataset?')) {
      resetSeed();
      render();
      showToast('Demo data restored');
    }
  }
}

function applyTransactionFilters() {
  const list = document.getElementById('transactions-list');
  const typeFilter = document.getElementById('tx-type-filter');
  const categoryFilter = document.getElementById('tx-category-filter');
  const searchFilter = document.getElementById('tx-search-filter');
  const sortFilter = document.getElementById('tx-sort-filter');
  if (!list) return;

  const type = typeFilter ? typeFilter.value : 'all';
  const category = categoryFilter ? categoryFilter.value : 'all';
  const search = (searchFilter ? searchFilter.value : '').trim().toLowerCase();
  const rows = [...list.querySelectorAll('tr[data-transaction-id]')];
  let visibleCount = 0;

  rows.forEach((row) => {
    const matchesType = type === 'all' || row.dataset.type === type;
    const matchesCategory = category === 'all' || row.dataset.category === category;
    const matchesSearch = !search || (row.dataset.search || '').includes(search);
    const visible = matchesType && matchesCategory && matchesSearch;
    row.hidden = !visible;
    if (visible) visibleCount += 1;
  });

  let emptyRow = list.querySelector('.empty-state');
  if (visibleCount === 0 && !emptyRow) {
    list.insertAdjacentHTML(
      'beforeend',
      '<tr class="empty-state"><td colspan="6">No transactions match these filters.</td></tr>',
    );
  } else if (visibleCount > 0 && emptyRow) {
    emptyRow.remove();
  }

  const sort = sortFilter ? sortFilter.value : 'date-desc';
  const visibleRows = rows
    .filter((row) => !row.hidden)
    .sort((a, b) => {
      if (sort === 'date-asc') return a.dataset.date.localeCompare(b.dataset.date);
      if (sort === 'amount-desc') return Number(b.dataset.amount) - Number(a.dataset.amount);
      if (sort === 'amount-asc') return Number(a.dataset.amount) - Number(b.dataset.amount);
      return b.dataset.date.localeCompare(a.dataset.date);
    });

  visibleRows.forEach((row) => list.appendChild(row));
}

app.addEventListener('submit', handleSubmit);
app.addEventListener('click', handleClick);
app.addEventListener('input', (event) => {
  if (event.target.matches('#tx-search-filter')) applyTransactionFilters();
});
app.addEventListener('change', (event) => {
  if (event.target.matches('form[data-form="transaction"] select[name="type"]')) {
    const form = event.target.closest('form');
    const categorySelect = form ? form.querySelector('select[name="category"]') : null;
    if (categorySelect) categorySelect.innerHTML = transactionCategoryOptions('', event.target.value);
    return;
  }

  if (event.target.matches('[data-edit-id] select[name="type"]')) {
    const row = event.target.closest('[data-edit-id]');
    const categorySelect = row ? row.querySelector('select[name="category"]') : null;
    if (categorySelect) categorySelect.innerHTML = transactionCategoryOptions('', event.target.value);
    return;
  }

  if (event.target.matches('#report-month-select')) {
    const month = event.target.value;
    location.hash = `#/reports?month=${encodeURIComponent(month)}`;
    return;
  }
  if (event.target.matches('select[data-filter]')) applyTransactionFilters();
});
window.addEventListener('hashchange', render);

if (!location.hash) {
  location.replace('#/dashboard');
}
render();
