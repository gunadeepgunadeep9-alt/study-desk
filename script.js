'use strict';

(function () {
  const STORAGE_KEY = 'studydesk_tasks_v1';
  const VIEW_KEY = 'studydesk_view_v1';

  const STANDARD_SUBJECTS = [
    'Computer Science',
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'Economics',
    'Engineering',
    'History',
    'Literature',
    'Psychology'
  ];

  const PRIORITY_WEIGHT = {
    High: 3,
    Medium: 2,
    Low: 1
  };

  // Application State
  let tasks = [];
  let currentFilter = 'all'; // 'all' | 'pending' | 'completed'
  let currentSubjectFilter = 'all';
  let currentSearch = '';
  let currentSort = 'deadline-asc';
  let currentView = 'cards'; // 'cards' | 'table'
  let editingTaskId = null;
  let pendingDeleteId = null;
  let pendingBulkClear = false;
  let toastTimeout = null;

  // DOM Elements
  const todayDateEl = document.getElementById('today-date');
  const statTotalEl = document.getElementById('stat-total');
  const statCompletedEl = document.getElementById('stat-completed');
  const statPendingEl = document.getElementById('stat-pending');
  const statRateEl = document.getElementById('stat-rate');
  const progressFillEl = document.getElementById('progress-fill');

  const formPanel = document.getElementById('task-form-section');
  const formHeading = document.getElementById('form-heading');
  const formSubtitle = document.getElementById('form-subtitle');
  const taskForm = document.getElementById('task-form');
  const taskIdInput = document.getElementById('task-id');
  const titleInput = document.getElementById('task-title');
  const descriptionInput = document.getElementById('task-description');
  const subjectSelect = document.getElementById('task-subject');
  const customSubjectField = document.getElementById('custom-subject-field');
  const customSubjectInput = document.getElementById('task-custom-subject');
  const deadlineInput = document.getElementById('task-deadline');
  const prioritySelect = document.getElementById('task-priority');
  const submitBtn = document.getElementById('submit-btn');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');

  const errorTitleEl = document.getElementById('error-title');
  const errorSubjectEl = document.getElementById('error-subject');
  const errorCustomSubjectEl = document.getElementById('error-custom-subject');
  const errorDeadlineEl = document.getElementById('error-deadline');
  const errorPriorityEl = document.getElementById('error-priority');

  const headerNewTaskBtn = document.getElementById('header-new-task-btn');
  const navFilterLinks = document.querySelectorAll('[data-nav-filter]');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const countAllEl = document.getElementById('count-all');
  const countPendingEl = document.getElementById('count-pending');
  const countCompletedEl = document.getElementById('count-completed');
  const visibleCountEl = document.getElementById('visible-count');

  const viewButtons = document.querySelectorAll('.view-btn');
  const searchInput = document.getElementById('search-input');
  const subjectFilterSelect = document.getElementById('subject-filter');
  const sortSelect = document.getElementById('sort-select');

  const tasksContainer = document.getElementById('tasks-container');
  const emptyStateEl = document.getElementById('empty-state');
  const emptyTitleEl = document.getElementById('empty-title');
  const emptyMessageEl = document.getElementById('empty-message');
  const emptyPrimaryBtn = document.getElementById('empty-primary-btn');
  const emptyResetBtn = document.getElementById('empty-reset-btn');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');

  const deleteModal = document.getElementById('delete-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalDescription = document.getElementById('modal-description');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const modalConfirmBtn = document.getElementById('modal-confirm-btn');
  const toastEl = document.getElementById('toast');

  // Helper: Format YYYY-MM-DD for date offset relative to today
  function getRelativeDateString(offsetDays) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + offsetDays);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Helper: Safe ID generator
  function createId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  // Helper: Escape HTML for safe rendering
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  // Starter sample tasks shown only on very first visit (before user modifies storage)
  function createStarterTasks() {
    const now = Date.now();
    return [
      {
        id: createId(),
        title: 'Complete Data Structures Lab 5: Binary Search Trees',
        description: 'Implement insert, delete, and balanced traversal methods with unit tests.',
        subject: 'Computer Science',
        deadline: getRelativeDateString(1),
        priority: 'High',
        completed: false,
        createdAt: now - 30000
      },
      {
        id: createId(),
        title: 'Practice Midterm Problem Set: Eigenvalues & Eigenvectors',
        description: 'Work through chapters 5.1 to 5.4 and review lecture proofs.',
        subject: 'Mathematics',
        deadline: getRelativeDateString(3),
        priority: 'High',
        completed: false,
        createdAt: now - 20000
      },
      {
        id: createId(),
        title: 'Draft Macroeconomics Policy Brief Outline',
        description: 'Summarize central bank interest rate mechanisms and cite two empirical papers.',
        subject: 'Economics',
        deadline: getRelativeDateString(6),
        priority: 'Medium',
        completed: false,
        createdAt: now - 10000
      },
      {
        id: createId(),
        title: 'Submit Organic Chemistry Pre-Lab Safety Worksheet',
        description: 'Review distillation apparatus checklist and reagent handling notes.',
        subject: 'Chemistry',
        deadline: getRelativeDateString(-1),
        priority: 'Low',
        completed: true,
        createdAt: now - 40000
      }
    ];
  }

  // Storage: Load & Save
  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        tasks = createStarterTasks();
        saveTasks();
        return;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        tasks = parsed.filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            typeof item.subject === 'string' &&
            typeof item.deadline === 'string'
        );
      } else {
        tasks = [];
      }
    } catch (err) {
      tasks = [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (err) {
      showToast('Unable to save changes to browser storage.');
    }
  }

  function loadViewPreference() {
    try {
      const savedView = localStorage.getItem(VIEW_KEY);
      if (savedView === 'table' || savedView === 'cards') {
        currentView = savedView;
      }
    } catch (err) {
      currentView = 'cards';
    }
  }

  function saveViewPreference(view) {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch (err) {
      // Ignore storage write failure for view preference
    }
  }

  // Formatting Dates & Deadlines
  function renderTodayDate() {
    const formatted = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date());
    todayDateEl.textContent = formatted;
  }

  function formatDeadline(dateStr, isCompleted) {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
      return { label: dateStr, stateClass: '' };
    }

    const dueDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diffDays = Math.round((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const formattedDate = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric'
    }).format(dueDate);

    if (isCompleted) {
      return { label: formattedDate, stateClass: '' };
    }

    if (diffDays < 0) {
      const overdueDays = Math.abs(diffDays);
      return {
        label: `${formattedDate} (${overdueDays}d overdue)`,
        stateClass: 'is-overdue'
      };
    }

    if (diffDays === 0) {
      return { label: `${formattedDate} (Due today)`, stateClass: 'is-soon' };
    }

    if (diffDays === 1) {
      return { label: `${formattedDate} (Tomorrow)`, stateClass: 'is-soon' };
    }

    if (diffDays <= 3) {
      return { label: `${formattedDate} (In ${diffDays} days)`, stateClass: 'is-soon' };
    }

    return { label: formattedDate, stateClass: '' };
  }

  // Toast Notification
  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('is-hidden');
    if (toastTimeout) {
      clearTimeout(toastTimeout);
    }
    toastTimeout = setTimeout(() => {
      toastEl.classList.add('is-hidden');
    }, 2600);
  }

  // Form Validation Helpers
  function clearValidationErrors() {
    [titleInput, subjectSelect, customSubjectInput, deadlineInput, prioritySelect].forEach((el) => {
      el.classList.remove('is-invalid');
      el.removeAttribute('aria-invalid');
    });
    errorTitleEl.textContent = '';
    errorSubjectEl.textContent = '';
    errorCustomSubjectEl.textContent = '';
    errorDeadlineEl.textContent = '';
    errorPriorityEl.textContent = '';
  }

  function setFieldError(inputEl, errorEl, message) {
    inputEl.classList.add('is-invalid');
    inputEl.setAttribute('aria-invalid', 'true');
    errorEl.textContent = message;
  }

  function validateForm() {
    clearValidationErrors();
    let firstInvalid = null;

    const title = titleInput.value.trim();
    const subjectChoice = subjectSelect.value;
    const customSubject = customSubjectInput.value.trim();
    const deadline = deadlineInput.value;
    const priority = prioritySelect.value;

    if (!title) {
      setFieldError(titleInput, errorTitleEl, 'Please enter a task title.');
      firstInvalid = firstInvalid || titleInput;
    }

    if (!subjectChoice) {
      setFieldError(subjectSelect, errorSubjectEl, 'Please select a subject.');
      firstInvalid = firstInvalid || subjectSelect;
    } else if (subjectChoice === 'Other' && !customSubject) {
      setFieldError(
        customSubjectInput,
        errorCustomSubjectEl,
        'Please enter your custom subject name.'
      );
      firstInvalid = firstInvalid || customSubjectInput;
    }

    if (!deadline) {
      setFieldError(deadlineInput, errorDeadlineEl, 'Please select a deadline.');
      firstInvalid = firstInvalid || deadlineInput;
    }

    if (!['High', 'Medium', 'Low'].includes(priority)) {
      setFieldError(prioritySelect, errorPriorityEl, 'Please choose a priority level.');
      firstInvalid = firstInvalid || prioritySelect;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }

    return {
      title,
      description: descriptionInput.value.trim(),
      subject: subjectChoice === 'Other' ? customSubject : subjectChoice,
      deadline,
      priority
    };
  }

  function toggleCustomSubjectField() {
    if (subjectSelect.value === 'Other') {
      customSubjectField.classList.remove('is-hidden');
    } else {
      customSubjectField.classList.add('is-hidden');
      customSubjectInput.value = '';
      customSubjectInput.classList.remove('is-invalid');
      errorCustomSubjectEl.textContent = '';
    }
  }

  // Form Mode: Create vs Edit
  function resetFormToCreateMode() {
    editingTaskId = null;
    taskIdInput.value = '';
    taskForm.reset();
    prioritySelect.value = 'Medium';
    deadlineInput.value = getRelativeDateString(2);
    toggleCustomSubjectField();
    clearValidationErrors();

    formPanel.classList.remove('is-editing');
    formHeading.textContent = 'Create Study Task';
    formSubtitle.textContent = 'Add an assignment, reading, or exam prep item.';
    submitBtn.textContent = 'Add Task';
    cancelEditBtn.classList.add('is-hidden');

    renderTasks();
  }

  function startEditingTask(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    editingTaskId = task.id;
    taskIdInput.value = task.id;
    titleInput.value = task.title;
    descriptionInput.value = task.description || '';
    deadlineInput.value = task.deadline;
    prioritySelect.value = task.priority;

    if (STANDARD_SUBJECTS.includes(task.subject)) {
      subjectSelect.value = task.subject;
      toggleCustomSubjectField();
    } else {
      subjectSelect.value = 'Other';
      toggleCustomSubjectField();
      customSubjectInput.value = task.subject;
    }

    clearValidationErrors();
    formPanel.classList.add('is-editing');
    formHeading.textContent = 'Edit Study Task';
    formSubtitle.textContent = 'Update details and save your changes.';
    submitBtn.textContent = 'Save Changes';
    cancelEditBtn.classList.remove('is-hidden');

    renderTasks();
    formPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    titleInput.focus();
  }

  // CRUD Operations
  function handleFormSubmit(event) {
    event.preventDefault();
    const formData = validateForm();
    if (!formData) return;

    if (editingTaskId) {
      tasks = tasks.map((task) => {
        if (task.id === editingTaskId) {
          return {
            ...task,
            title: formData.title,
            description: formData.description,
            subject: formData.subject,
            deadline: formData.deadline,
            priority: formData.priority
          };
        }
        return task;
      });
      saveTasks();
      resetFormToCreateMode();
      renderAll();
      showToast('Task updated.');
    } else {
      const newTask = {
        id: createId(),
        title: formData.title,
        description: formData.description,
        subject: formData.subject,
        deadline: formData.deadline,
        priority: formData.priority,
        completed: false,
        createdAt: Date.now()
      };
      tasks.unshift(newTask);
      saveTasks();
      resetFormToCreateMode();
      renderAll();
      showToast('Study task added.');
    }
  }

  function toggleTaskCompletion(id) {
    let nextCompletedState = false;
    tasks = tasks.map((task) => {
      if (task.id === id) {
        nextCompletedState = !task.completed;
        return { ...task, completed: nextCompletedState };
      }
      return task;
    });
    saveTasks();
    renderAll();
    showToast(nextCompletedState ? 'Task marked as completed.' : 'Task marked as pending.');
  }

  function openDeleteModal(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    pendingBulkClear = false;
    pendingDeleteId = id;
    modalTitle.textContent = 'Delete Study Task';
    modalDescription.textContent = `Are you sure you want to delete "${task.title}"? This action cannot be undone.`;
    modalConfirmBtn.textContent = 'Delete Task';

    deleteModal.classList.remove('is-hidden');
    modalCancelBtn.focus();
  }

  function openClearCompletedModal() {
    const completedCount = tasks.filter((task) => task.completed).length;
    if (completedCount === 0) return;

    pendingDeleteId = null;
    pendingBulkClear = true;
    modalTitle.textContent = 'Clear Completed Tasks';
    modalDescription.textContent = `Remove ${completedCount} completed ${
      completedCount === 1 ? 'task' : 'tasks'
    } from your planner? This action cannot be undone.`;
    modalConfirmBtn.textContent = 'Clear Completed';

    deleteModal.classList.remove('is-hidden');
    modalCancelBtn.focus();
  }

  function closeDeleteModal() {
    pendingDeleteId = null;
    pendingBulkClear = false;
    deleteModal.classList.add('is-hidden');
  }

  function confirmDeleteAction() {
    if (pendingBulkClear) {
      const editingTask = tasks.find((t) => t.id === editingTaskId);
      tasks = tasks.filter((task) => !task.completed);
      if (editingTask && editingTask.completed) {
        resetFormToCreateMode();
      }
      saveTasks();
      closeDeleteModal();
      renderAll();
      showToast('Completed tasks cleared.');
      return;
    }

    if (!pendingDeleteId) return;

    const deletedId = pendingDeleteId;
    tasks = tasks.filter((task) => task.id !== deletedId);
    if (editingTaskId === deletedId) {
      resetFormToCreateMode();
    }
    saveTasks();
    closeDeleteModal();
    renderAll();
    showToast('Task deleted.');
  }

  // Filtering & Sorting
  function getFilteredAndSortedTasks() {
    const searchLower = currentSearch.trim().toLowerCase();

    const filtered = tasks.filter((task) => {
      if (currentFilter === 'pending' && task.completed) return false;
      if (currentFilter === 'completed' && !task.completed) return false;

      if (currentSubjectFilter !== 'all' && task.subject !== currentSubjectFilter) {
        return false;
      }

      if (searchLower) {
        const matchesTitle = task.title.toLowerCase().includes(searchLower);
        const matchesDesc = (task.description || '').toLowerCase().includes(searchLower);
        const matchesSubject = task.subject.toLowerCase().includes(searchLower);
        if (!matchesTitle && !matchesDesc && !matchesSubject) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (currentSort === 'deadline-asc') {
        if (a.completed !== b.completed) {
          return a.completed ? 1 : -1;
        }
        const dateDiff = a.deadline.localeCompare(b.deadline);
        if (dateDiff !== 0) return dateDiff;
        return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      }

      if (currentSort === 'priority-desc') {
        const prioDiff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        if (prioDiff !== 0) return prioDiff;
        return a.deadline.localeCompare(b.deadline);
      }

      // newest
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    return filtered;
  }

  // UI Rendering
  function renderStats() {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    const pending = total - completed;
    const rate = total === 0 ? 0 : Math.round((completed / total) * 100);

    statTotalEl.textContent = String(total);
    statCompletedEl.textContent = String(completed);
    statPendingEl.textContent = String(pending);
    statRateEl.textContent = `${rate}%`;
    progressFillEl.style.width = `${rate}%`;

    countAllEl.textContent = String(total);
    countPendingEl.textContent = String(pending);
    countCompletedEl.textContent = String(completed);

    clearCompletedBtn.disabled = completed === 0;
  }

  function renderSubjectFilterOptions() {
    const uniqueSubjects = Array.from(new Set(tasks.map((task) => task.subject))).sort((a, b) =>
      a.localeCompare(b)
    );

    if (currentSubjectFilter !== 'all' && !uniqueSubjects.includes(currentSubjectFilter)) {
      currentSubjectFilter = 'all';
    }

    const optionsHtml = ['<option value="all">All Subjects</option>']
      .concat(
        uniqueSubjects.map(
          (subject) =>
            `<option value="${escapeHtml(subject)}">${escapeHtml(subject)}</option>`
        )
      )
      .join('');

    subjectFilterSelect.innerHTML = optionsHtml;
    subjectFilterSelect.value = currentSubjectFilter;
  }

  function syncFilterUI() {
    filterTabs.forEach((tab) => {
      const isActive = tab.dataset.filter === currentFilter;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    navFilterLinks.forEach((link) => {
      const isActive = link.dataset.navFilter === currentFilter;
      link.classList.toggle('is-active', isActive);
    });
  }

  function syncViewUI() {
    viewButtons.forEach((btn) => {
      const isActive = btn.dataset.view === currentView;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  function getPriorityClass(priority) {
    if (priority === 'High') return 'priority-high';
    if (priority === 'Medium') return 'priority-medium';
    return 'priority-low';
  }

  function renderCardsView(list) {
    const rowsHtml = list
      .map((task) => {
        const deadlineInfo = formatDeadline(task.deadline, task.completed);
        const priorityClass = getPriorityClass(task.priority);
        const statusClass = task.completed ? 'status-completed' : 'status-pending';
        const statusLabel = task.completed ? 'Completed' : 'Pending';
        const isEditingRow = task.id === editingTaskId;
        const completeBtnLabel = task.completed ? 'Mark Pending' : 'Complete';

        return `
          <article class="task-row ${task.completed ? 'is-completed' : ''} ${
          isEditingRow ? 'is-editing-row' : ''
        }" data-task-id="${escapeHtml(task.id)}">
            <div class="task-main">
              <button
                type="button"
                class="task-check-btn ${task.completed ? 'is-checked' : ''}"
                data-action="toggle"
                data-id="${escapeHtml(task.id)}"
                aria-label="${
                  task.completed ? 'Mark task as pending' : 'Mark task as completed'
                }"
                aria-pressed="${String(task.completed)}"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>

              <div class="task-body">
                <h3 class="task-title">${escapeHtml(task.title)}</h3>
                ${
                  task.description
                    ? `<p class="task-description">${escapeHtml(task.description)}</p>`
                    : ''
                }
                <div class="task-meta">
                  <span class="meta-subject">${escapeHtml(task.subject)}</span>
                  <span class="meta-sep" aria-hidden="true">&middot;</span>
                  <span class="${priorityClass}">${escapeHtml(task.priority)} priority</span>
                  <span class="meta-sep" aria-hidden="true">&middot;</span>
                  <span class="meta-deadline ${deadlineInfo.stateClass}">Due ${escapeHtml(
          deadlineInfo.label
        )}</span>
                  <span class="meta-sep" aria-hidden="true">&middot;</span>
                  <span class="${statusClass}">${statusLabel}</span>
                </div>
              </div>
            </div>

            <div class="task-actions">
              <button
                type="button"
                class="action-btn ${task.completed ? '' : 'action-btn-complete'}"
                data-action="toggle"
                data-id="${escapeHtml(task.id)}"
              >
                ${completeBtnLabel}
              </button>
              <button
                type="button"
                class="action-btn"
                data-action="edit"
                data-id="${escapeHtml(task.id)}"
              >
                Edit
              </button>
              <button
                type="button"
                class="action-btn action-btn-delete"
                data-action="delete"
                data-id="${escapeHtml(task.id)}"
              >
                Delete
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    tasksContainer.innerHTML = `<div class="task-list">${rowsHtml}</div>`;
  }

  function renderTableView(list) {
    const bodyRows = list
      .map((task) => {
        const deadlineInfo = formatDeadline(task.deadline, task.completed);
        const priorityClass = getPriorityClass(task.priority);
        const statusClass = task.completed ? 'status-completed' : 'status-pending';
        const statusLabel = task.completed ? 'Completed' : 'Pending';
        const isEditingRow = task.id === editingTaskId;
        const completeBtnLabel = task.completed ? 'Mark Pending' : 'Complete';

        return `
          <tr class="${task.completed ? 'is-completed' : ''} ${
          isEditingRow ? 'is-editing-row' : ''
        }" data-task-id="${escapeHtml(task.id)}">
            <td class="table-title-cell">
              <span class="table-task-title">${escapeHtml(task.title)}</span>
              ${
                task.description
                  ? `<span class="table-task-desc">${escapeHtml(task.description)}</span>`
                  : ''
              }
            </td>
            <td>${escapeHtml(task.subject)}</td>
            <td class="table-deadline ${deadlineInfo.stateClass}">${escapeHtml(
          deadlineInfo.label
        )}</td>
            <td><span class="${priorityClass}">${escapeHtml(task.priority)}</span></td>
            <td><span class="${statusClass}">${statusLabel}</span></td>
            <td class="table-actions-cell">
              <div class="task-actions">
                <button
                  type="button"
                  class="action-btn ${task.completed ? '' : 'action-btn-complete'}"
                  data-action="toggle"
                  data-id="${escapeHtml(task.id)}"
                >
                  ${completeBtnLabel}
                </button>
                <button
                  type="button"
                  class="action-btn"
                  data-action="edit"
                  data-id="${escapeHtml(task.id)}"
                >
                  Edit
                </button>
                <button
                  type="button"
                  class="action-btn action-btn-delete"
                  data-action="delete"
                  data-id="${escapeHtml(task.id)}"
                >
                  Delete
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tasksContainer.innerHTML = `
      <div class="table-scroll">
        <table class="tasks-table">
          <thead>
            <tr>
              <th>Task</th>
              <th>Subject</th>
              <th>Deadline</th>
              <th>Priority</th>
              <th>Status</th>
              <th class="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderTasks() {
    const visibleTasks = getFilteredAndSortedTasks();
    visibleCountEl.textContent = `${visibleTasks.length} ${
      visibleTasks.length === 1 ? 'task' : 'tasks'
    } shown`;

    if (visibleTasks.length === 0) {
      tasksContainer.innerHTML = '';
      emptyStateEl.classList.remove('is-hidden');

      const hasAnyTasks = tasks.length > 0;
      const hasActiveFilters =
        currentFilter !== 'all' ||
        currentSubjectFilter !== 'all' ||
        currentSearch.trim() !== '';

      if (!hasAnyTasks) {
        emptyTitleEl.textContent = 'No study tasks yet';
        emptyMessageEl.textContent =
          'Create your first assignment, reading, or exam review task using the form to start tracking your semester.';
        emptyPrimaryBtn.classList.remove('is-hidden');
        emptyResetBtn.classList.add('is-hidden');
      } else if (hasActiveFilters) {
        emptyTitleEl.textContent = 'No matching tasks';
        emptyMessageEl.textContent =
          'Try switching the status tab, clearing the search query, or choosing another subject filter.';
        emptyPrimaryBtn.classList.add('is-hidden');
        emptyResetBtn.classList.remove('is-hidden');
      }
      return;
    }

    emptyStateEl.classList.add('is-hidden');

    if (currentView === 'table') {
      renderTableView(visibleTasks);
    } else {
      renderCardsView(visibleTasks);
    }
  }

  function renderAll() {
    renderStats();
    renderSubjectFilterOptions();
    syncFilterUI();
    syncViewUI();
    renderTasks();
  }

  // Event Listeners
  function bindEvents() {
    taskForm.addEventListener('submit', handleFormSubmit);
    cancelEditBtn.addEventListener('click', resetFormToCreateMode);
    subjectSelect.addEventListener('change', toggleCustomSubjectField);

    // Clear individual field errors as the user types or changes selections
    titleInput.addEventListener('input', () => {
      if (titleInput.value.trim()) {
        titleInput.classList.remove('is-invalid');
        errorTitleEl.textContent = '';
      }
    });

    subjectSelect.addEventListener('change', () => {
      if (subjectSelect.value) {
        subjectSelect.classList.remove('is-invalid');
        errorSubjectEl.textContent = '';
      }
    });

    customSubjectInput.addEventListener('input', () => {
      if (customSubjectInput.value.trim()) {
        customSubjectInput.classList.remove('is-invalid');
        errorCustomSubjectEl.textContent = '';
      }
    });

    deadlineInput.addEventListener('change', () => {
      if (deadlineInput.value) {
        deadlineInput.classList.remove('is-invalid');
        errorDeadlineEl.textContent = '';
      }
    });

    headerNewTaskBtn.addEventListener('click', () => {
      if (editingTaskId) {
        resetFormToCreateMode();
      }
      formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      titleInput.focus();
    });

    navFilterLinks.forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        currentFilter = link.dataset.navFilter || 'all';
        syncFilterUI();
        renderTasks();
        document.getElementById('tasks-section').scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      });
    });

    filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        currentFilter = tab.dataset.filter || 'all';
        syncFilterUI();
        renderTasks();
      });
    });

    viewButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.view;
        if (nextView === 'cards' || nextView === 'table') {
          currentView = nextView;
          saveViewPreference(nextView);
          syncViewUI();
          renderTasks();
        }
      });
    });

    searchInput.addEventListener('input', (event) => {
      currentSearch = event.target.value;
      renderTasks();
    });

    subjectFilterSelect.addEventListener('change', (event) => {
      currentSubjectFilter = event.target.value;
      renderTasks();
    });

    sortSelect.addEventListener('change', (event) => {
      currentSort = event.target.value;
      renderTasks();
    });

    // Event delegation for task actions (Complete, Edit, Delete)
    tasksContainer.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;

      const action = target.dataset.action;
      const id = target.dataset.id;
      if (!id) return;

      if (action === 'toggle') {
        toggleTaskCompletion(id);
      } else if (action === 'edit') {
        startEditingTask(id);
      } else if (action === 'delete') {
        openDeleteModal(id);
      }
    });

    emptyPrimaryBtn.addEventListener('click', () => {
      formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      titleInput.focus();
    });

    emptyResetBtn.addEventListener('click', () => {
      currentFilter = 'all';
      currentSubjectFilter = 'all';
      currentSearch = '';
      searchInput.value = '';
      subjectFilterSelect.value = 'all';
      syncFilterUI();
      renderTasks();
    });

    clearCompletedBtn.addEventListener('click', openClearCompletedModal);

    // Delete Confirmation Modal
    modalCancelBtn.addEventListener('click', closeDeleteModal);
    modalConfirmBtn.addEventListener('click', confirmDeleteAction);

    deleteModal.addEventListener('click', (event) => {
      if (event.target === deleteModal) {
        closeDeleteModal();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !deleteModal.classList.contains('is-hidden')) {
        closeDeleteModal();
      }
    });
  }

  // Initialize Application
  function init() {
    renderTodayDate();
    deadlineInput.value = getRelativeDateString(2);
    loadViewPreference();
    loadTasks();
    bindEvents();
    renderAll();
  }

  init();
})();
