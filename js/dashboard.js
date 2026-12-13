const API_URL = 'http://localhost:3000';

const token = localStorage.getItem('access_token');

if (!token) {
    window.location.href = 'login.html';
}

const headers = {
    'Authorization': 'Bearer ' + token
};

// GET API REQUEST
async function getData(url) {
    const response = await fetch(API_URL + url, {
        headers: headers
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || 'Request failed');
    }

    return result;
}

// HTML ELEMENTS
const transactionModal = document.getElementById('transactionModal');
const transactionForm = document.getElementById('transactionForm');
const transactionList = document.getElementById('transactionList');

const transactionType = document.getElementById('transactionType');
const transactionCategory = document.getElementById('transactionCategory');
const amount = document.getElementById('amount');
const transactionDate = document.getElementById('transactionDate');
const description = document.getElementById('description');
const receipt = document.getElementById('receipt');

const transactionId = document.getElementById('transactionId');
const modalTitle = document.getElementById('modalTitle');
const transactionMessage = document.getElementById('transactionMessage');

const currentReceiptSection = document.getElementById('currentReceiptSection');
const currentReceiptText = document.getElementById('currentReceiptText');
const removeReceipt = document.getElementById('removeReceipt');

const categoryNameInput = document.getElementById('categoryName');
const categoryTypeInput = document.getElementById('categoryType');
const categoryManagementList = document.getElementById('categoryManagementList');
const addCategoryBtn = document.getElementById('addCategoryBtn');

let transactions = [];
let editingReceiptPath = null;


// FORMAT MONEY
function formatMoney(value) {
    return '₦' + Number(value || 0).toLocaleString('en-NG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// SHOW TRANSACTION MESSAGE
function showMessage(message, color) {
    transactionMessage.textContent = message;
    transactionMessage.style.color = color;
}


// OPEN ADD TRANSACTION MODAL
document.getElementById('addTransactionBtn').addEventListener('click', function () {
    transactionForm.reset();

    transactionId.value = '';
    editingReceiptPath = null;

    modalTitle.textContent = 'Add Transaction';
    document.getElementById('saveTransactionBtn').textContent = 'Save Transaction';

    currentReceiptSection.style.display = 'none';
    removeReceipt.checked = false;
    transactionMessage.textContent = '';

    transactionCategory.innerHTML = '<option value="">Select Category</option>';

    transactionModal.style.display = 'flex';
});


// CLOSE MODAL
document.getElementById('closeModalBtn').addEventListener('click', function () {
    transactionModal.style.display = 'none';
});


// CLOSE MODAL WHEN CLICKING OUTSIDE
window.addEventListener('click', function (event) {
    if (event.target === transactionModal) {
        transactionModal.style.display = 'none';
    }
});


// LOAD CATEGORIES INTO TRANSACTION FORM
async function loadCategories(type, selectedCategory) {
    transactionCategory.innerHTML = '<option value="">Select Category</option>';

    if (!type) {
        return;
    }

    try {
        const result = await getData(
            '/api/categories?type=' + encodeURIComponent(type)
        );

        const categories = result.categories || result;

        categories.forEach(function (category) {
            const option = document.createElement('option');

            option.value = category.id;
            option.textContent = category.name;

            if (
                selectedCategory &&
                String(category.id) === String(selectedCategory)
            ) {
                option.selected = true;
            }

            transactionCategory.appendChild(option);
        });

    } catch (error) {
        console.error('Category loading error:', error);
        showMessage(error.message, 'red');
    }
}


// LOAD ALL CATEGORIES INTO CATEGORY MANAGEMENT
async function loadCategoriesForManagement() {
    if (!categoryManagementList) {
        return;
    }

    try {
        const result = await getData('/api/categories');
        const categories = result.categories || result;

        categoryManagementList.innerHTML = '';

        if (!categories.length) {
            const emptyMessage = document.createElement('p');
            emptyMessage.className = 'category-empty';
            emptyMessage.textContent = 'No categories created yet.';
            categoryManagementList.appendChild(emptyMessage);
            return;
        }

        categories.forEach(function (category) {
            const item = document.createElement('div');
            item.className = 'category-item';

            const details = document.createElement('div');
            details.className = 'category-details';

            const name = document.createElement('strong');
            name.textContent = category.name;

            const type = document.createElement('span');
            type.className = category.type === 'income'
                ? 'category-type income-label'
                : 'category-type expense-label';
            type.textContent = category.type === 'income' ? 'Income' : 'Expense';

            details.appendChild(name);
            details.appendChild(type);

            const actions = document.createElement('div');
            actions.className = 'category-actions';

            const renameButton = document.createElement('button');
            renameButton.type = 'button';
            renameButton.className = 'category-button rename-button';
            renameButton.textContent = 'Rename';
            renameButton.addEventListener('click', function () {
                renameCategory(category.id, category.name, category.type);
            });

            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'category-button delete-button';
            deleteButton.textContent = 'Delete';
            deleteButton.addEventListener('click', function () {
                deleteCategory(category.id, category.name);
            });

            actions.appendChild(renameButton);
            actions.appendChild(deleteButton);

            item.appendChild(details);
            item.appendChild(actions);

            categoryManagementList.appendChild(item);
        });

    } catch (error) {
        console.error('Category management loading error:', error);
        categoryManagementList.textContent = error.message;
    }
}


// LOAD CATEGORY FILTER
async function loadCategoryFilter() {
    try {
        const result = await getData('/api/categories');
        const categories = result.categories || result;
        const categoryFilter = document.getElementById('categoryFilter');

        categoryFilter.innerHTML = '<option value="">All Categories</option>';

        categories.forEach(function (category) {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name + ' (' + category.type + ')';
            categoryFilter.appendChild(option);
        });

    } catch (error) {
        console.error('Category filter error:', error);
    }
}


// REFRESH ALL CATEGORY LISTS AFTER ADD, RENAME OR DELETE
async function refreshCategoryViews(preferredCategoryId) {
    await Promise.all([
        loadCategoriesForManagement(),
        loadCategoryFilter()
    ]);

    if (transactionType.value) {
        await loadCategories(transactionType.value, preferredCategoryId);
    }
}


// CHANGE TRANSACTION CATEGORY OPTIONS WHEN TYPE CHANGES
transactionType.addEventListener('change', function () {
    loadCategories(transactionType.value);
});


// ADD CATEGORY
addCategoryBtn.addEventListener('click', async function () {
    const name = categoryNameInput.value.trim();
    const type = categoryTypeInput.value;

    if (!name) {
        alert('Please enter a category name.');
        categoryNameInput.focus();
        return;
    }

    addCategoryBtn.disabled = true;
    addCategoryBtn.textContent = 'Adding...';

    try {
        const response = await fetch(API_URL + '/api/categories', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({
                name: name,
                type: type
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Could not add category.');
        }

        categoryNameInput.value = '';

        const newCategoryId = result.category ? result.category.id : null;

        await refreshCategoryViews(
            transactionType.value === type ? newCategoryId : null
        );

        alert('Category added successfully.');

    } catch (error) {
        alert(error.message);

    } finally {
        addCategoryBtn.disabled = false;
        addCategoryBtn.textContent = 'Add Category';
    }
});


// RENAME CATEGORY
async function renameCategory(categoryId, currentName, type) {
    const enteredName = prompt('Enter the new category name:', currentName);

    if (enteredName === null) {
        return;
    }

    const newName = enteredName.trim();

    if (!newName) {
        alert('Category name cannot be empty.');
        return;
    }

    if (newName.toLowerCase() === currentName.toLowerCase()) {
        return;
    }

    try {
        const response = await fetch(API_URL + '/api/categories/' + encodeURIComponent(categoryId), {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({
                name: newName
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Could not rename category.');
        }

        await refreshCategoryViews();

        alert('Category renamed successfully.');

    } catch (error) {
        alert(error.message);
    }
}


// DELETE CATEGORY
async function deleteCategory(categoryId, categoryName) {
    const confirmed = confirm(
        'Delete the category "' + categoryName + '"?\n\nA category cannot be deleted if an income or expense transaction is using it.'
    );

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(API_URL + '/api/categories/' + encodeURIComponent(categoryId), {
            method: 'DELETE',
            headers: headers
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'This category could not be deleted.');
        }

        await refreshCategoryViews();

        alert('Category deleted successfully.');

    } catch (error) {
        alert(error.message);
    }
}


// ADD OR EDIT TRANSACTION
transactionForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    const isEditing = transactionId.value !== '';

    const formData = new FormData();

    formData.append('type', transactionType.value);
    formData.append('category_id', transactionCategory.value);
    formData.append('amount', amount.value);
    formData.append('transaction_date', transactionDate.value);
    formData.append('description', description.value);

    if (receipt.files.length > 0) {
        formData.append('receipt', receipt.files[0]);
    }

    if (isEditing && removeReceipt.checked) {
        formData.append('remove_receipt', 'true');
    }

    const saveButton = document.getElementById('saveTransactionBtn');

    saveButton.disabled = true;
    saveButton.textContent = isEditing ? 'Updating...' : 'Saving...';

    try {
        const url = isEditing
            ? '/api/transactions/' + encodeURIComponent(transactionId.value)
            : '/api/transactions';

        const response = await fetch(API_URL + url, {
            method: isEditing ? 'PATCH' : 'POST',
            headers: headers,
            body: formData
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Unable to save transaction.');
        }

        showMessage(
            isEditing
                ? 'Transaction updated successfully!'
                : 'Transaction added successfully!',
            'green'
        );

        await loadDashboard();

        setTimeout(function () {
            transactionModal.style.display = 'none';
            transactionForm.reset();
            transactionCategory.innerHTML = '<option value="">Select Category</option>';
        }, 700);

    } catch (error) {
        console.error('Save transaction error:', error);
        showMessage(error.message, 'red');

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = isEditing
            ? 'Update Transaction'
            : 'Save Transaction';
    }
});


// LOAD USER
async function loadUser() {
    try {
        const result = await getData('/api/auth/me');
        const user = result.user || result;
        const firstName = user.user_metadata
            ? user.user_metadata.firstname
            : (user.firstname || user.first_name || '');

        document.getElementById('userName').textContent =
            'Welcome ' + (firstName || '');

    } catch (error) {
        console.error('User loading error:', error);
    }
}


// LOAD DASHBOARD SUMMARY
async function loadSummary() {
    try {
        const result = await getData('/api/transactions/summary');

        document.getElementById('totalIncome').textContent =
            formatMoney(result.totalIncome);

        document.getElementById('totalExpenses').textContent =
            formatMoney(result.totalExpenses);

        document.getElementById('balance').textContent =
            formatMoney(result.balance);

        document.getElementById('transactionCount').textContent =
            result.transactionCount || 0;

        document.getElementById('biggestCategory').textContent =
            result.biggestCategory || 'None';

    } catch (error) {
        console.error('Summary error:', error);
    }
}


// LOAD TRANSACTIONS
async function loadTransactions() {
    try {
        const result = await getData('/api/transactions');
        transactions = result.transactions || result;
        displayTransactions(transactions);

    } catch (error) {
        console.error('Transaction loading error:', error);
        transactionList.innerHTML =
            '<tr><td colspan="7">Unable to load transactions.</td></tr>';
    }
}


// DISPLAY TRANSACTIONS
function displayTransactions(data) {
    transactionList.innerHTML = '';

    if (!data || data.length === 0) {
        transactionList.innerHTML =
            '<tr><td colspan="7">No transactions found.</td></tr>';
        return;
    }

    data.forEach(function (transaction) {
        const row = document.createElement('tr');

        // All expense row text is red; all income row text is green.
        row.style.color = transaction.type === 'income' ? 'green' : 'red';

        const categoryName = transaction.categories
            ? transaction.categories.name
            : 'Unknown';

        // DATE
        const dateCell = document.createElement('td');
        dateCell.textContent = transaction.transaction_date || '';
        row.appendChild(dateCell);

        // TYPE
        const typeCell = document.createElement('td');
        typeCell.textContent = transaction.type;
        row.appendChild(typeCell);

        // CATEGORY
        const categoryCell = document.createElement('td');
        categoryCell.textContent = categoryName;
        row.appendChild(categoryCell);

        // AMOUNT
        const amountCell = document.createElement('td');
        amountCell.textContent = formatMoney(transaction.amount);
        row.appendChild(amountCell);

        // DESCRIPTION
        const descriptionCell = document.createElement('td');
        descriptionCell.textContent = transaction.description || 'None';
        row.appendChild(descriptionCell);

        // RECEIPT
        const receiptCell = document.createElement('td');

        if (transaction.receipt_url) {
            const viewButton = document.createElement('button');
            viewButton.textContent = 'View';
            viewButton.type = 'button';
            viewButton.className = 'history-button view-button';

            viewButton.addEventListener('click', function () {
                viewReceipt(transaction.receipt_url);
            });

            receiptCell.appendChild(viewButton);
        } else {
            receiptCell.textContent = 'No receipt';
        }

        row.appendChild(receiptCell);

        // ACTION BUTTONS
        const actionCell = document.createElement('td');

        const editButton = document.createElement('button');
        editButton.textContent = 'Edit';
        editButton.type = 'button';
        editButton.className = 'history-button edit-button';

        editButton.addEventListener('click', function () {
            editTransaction(transaction);
        });

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete';
        deleteButton.type = 'button';
        deleteButton.className = 'history-button delete-button';

        deleteButton.addEventListener('click', function () {
            deleteTransaction(transaction.id);
        });

        actionCell.appendChild(editButton);
        actionCell.appendChild(deleteButton);
        row.appendChild(actionCell);

        transactionList.appendChild(row);
    });
}


// VIEW RECEIPT
async function viewReceipt(path) {
    try {
        const result = await getData(
            '/api/receipts?path=' + encodeURIComponent(path)
        );

        if (!result.url) {
            throw new Error('Receipt link could not be generated.');
        }

        window.open(result.url, '_blank', 'noopener');

    } catch (error) {
        alert(error.message);
        console.error('Receipt error:', error);
    }
}


// EDIT TRANSACTION
async function editTransaction(transaction) {
    transactionForm.reset();

    transactionId.value = transaction.id;
    modalTitle.textContent = 'Edit Transaction';

    document.getElementById('saveTransactionBtn').textContent =
        'Update Transaction';

    transactionType.value = transaction.type;
    amount.value = transaction.amount;
    transactionDate.value = transaction.transaction_date;
    description.value = transaction.description || '';

    editingReceiptPath = transaction.receipt_url || null;
    removeReceipt.checked = false;
    transactionMessage.textContent = '';

    if (editingReceiptPath) {
        currentReceiptSection.style.display = 'block';
        currentReceiptText.textContent = 'An existing receipt is attached.';
    } else {
        currentReceiptSection.style.display = 'none';
    }

    await loadCategories(transaction.type, transaction.category_id);

    transactionModal.style.display = 'flex';
}


// DELETE TRANSACTION
async function deleteTransaction(id) {
    const confirmed = confirm('Are you sure you want to delete this transaction?');

    if (!confirmed) {
        return;
    }

    try {
        const response = await fetch(
            API_URL + '/api/transactions/' + encodeURIComponent(id),
            {
                method: 'DELETE',
                headers: headers
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Unable to delete transaction.');
        }

        alert('Transaction deleted successfully.');
        await loadDashboard();

    } catch (error) {
        console.error('Delete transaction error:', error);
        alert(error.message);
    }
}


// APPLY FILTERS
document.getElementById('filterBtn').addEventListener('click', async function () {
    const month = document.getElementById('monthFilter').value;
    const type = document.getElementById('typeFilter').value;
    const category = document.getElementById('categoryFilter').value;
    const search = document.getElementById('searchInput').value.trim();

    const params = new URLSearchParams();

    if (month) {
        params.append('month', month);
    }

    if (type) {
        params.append('type', type);
    }

    if (category) {
        // Backend expects the query parameter named "category".
        params.append('category', category);
    }

    if (search) {
        params.append('search', search);
    }

    try {
        const queryString = params.toString();
        const result = await getData(
            '/api/transactions' + (queryString ? '?' + queryString : '')
        );

        transactions = result.transactions || result;
        displayTransactions(transactions);

    } catch (error) {
        console.error('Filter error:', error);
        alert(error.message);
    }
});


// CLEAR FILTERS
document.getElementById('clearFilterBtn').addEventListener('click', function () {
    document.getElementById('monthFilter').value = '';
    document.getElementById('typeFilter').value = '';
    document.getElementById('categoryFilter').value = '';
    document.getElementById('searchInput').value = '';

    loadTransactions();
});


// LOGOUT
document.getElementById('logoutBtn').addEventListener('click', function () {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
});


// LOAD COMPLETE DASHBOARD
async function loadDashboard() {
    await Promise.all([
        loadUser(),
        loadSummary(),
        loadTransactions()
    ]);
}


// INITIALIZE DASHBOARD
async function initializeDashboard() {
    await Promise.all([
        loadCategoryFilter(),
        loadCategoriesForManagement(),
        loadDashboard()
    ]);
}

initializeDashboard();
