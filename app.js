const STORAGE_KEY = 'life-blocks-planner-v1';
const VIEW_CONFIG = {
  3: { title: '3-hour blocks', size: 3 },
  6: { title: '6-hour blocks', size: 6 },
  12: { title: '12-hour blocks', size: 12 },
};

const state = {
  selectedDate: todayKey(),
  activeView: 3,
  planner: loadPlanner(),
};

const plannerDate = document.querySelector('#planner-date');
const plannerGrid = document.querySelector('#planner-grid');
const plannerTitle = document.querySelector('#planner-title');
const plannerSummary = document.querySelector('#planner-summary');
const notesInput = document.querySelector('#notes-input');
const priorityForm = document.querySelector('#priority-form');
const priorityInput = document.querySelector('#priority-input');
const priorityList = document.querySelector('#priority-list');
const reminderList = document.querySelector('#reminder-list');
const blockTemplate = document.querySelector('#block-template');
const viewButtons = document.querySelectorAll('.segment-btn');

init();

function init() {
  plannerDate.value = state.selectedDate;
  plannerDate.addEventListener('change', (event) => {
    state.selectedDate = event.target.value;
    ensureDay();
    render();
  });

  viewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.activeView = Number(button.dataset.view);
      render();
    });
  });

  priorityForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = priorityInput.value.trim();
    if (!value) return;
    getCurrentDay().priorities.unshift({ id: crypto.randomUUID(), text: value });
    priorityInput.value = '';
    persistAndRender();
  });

  notesInput.addEventListener('input', (event) => {
    getCurrentDay().notes = event.target.value;
    persist();
  });

  ensureDay();
  render();
}

function render() {
  ensureDay();
  const day = getCurrentDay();
  const blocks = createBlocks(state.activeView);
  plannerTitle.textContent = `${formatDate(state.selectedDate)} in ${VIEW_CONFIG[state.activeView].title}`;
  plannerSummary.textContent = `${day.priorities.length} priorities • ${countTasks(day)} tasks • ${countCompletedTasks(day)} completed`;
  notesInput.value = day.notes;
  viewButtons.forEach((button) => {
    const active = Number(button.dataset.view) === state.activeView;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });

  plannerGrid.innerHTML = '';
  blocks.forEach((block) => plannerGrid.appendChild(renderBlock(block, day)));
  renderPriorities(day);
  renderReminders(day, blocks);
}

function renderBlock(block, day) {
  const node = blockTemplate.content.firstElementChild.cloneNode(true);
  const tasks = day.tasks[block.key] || [];
  node.querySelector('.block-label').textContent = block.label;
  node.querySelector('.block-range').textContent = `${block.startLabel} – ${block.endLabel}`;
  node.querySelector('.task-count').textContent = `${tasks.length} task${tasks.length === 1 ? '' : 's'}`;

  const form = node.querySelector('.task-form');
  const input = node.querySelector('.task-input');
  const reminderSelect = node.querySelector('.reminder-select');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    tasks.unshift({
      id: crypto.randomUUID(),
      text,
      completed: false,
      reminder: reminderSelect.value,
      createdAt: new Date().toISOString(),
    });
    day.tasks[block.key] = tasks;
    input.value = '';
    reminderSelect.value = 'none';
    persistAndRender();
  });

  const taskList = node.querySelector('.task-list');
  if (!tasks.length) {
    taskList.innerHTML = '<li><p class="empty-state">No tasks yet. Add one to give this block a clear purpose.</p></li>';
  } else {
    tasks.forEach((task) => taskList.appendChild(renderTask(task, block.key)));
  }
  return node;
}

function renderTask(task, blockKey) {
  const item = document.createElement('li');
  item.className = `task-item${task.completed ? ' completed' : ''}`;
  item.innerHTML = `
    <div class="task-topline">
      <div class="task-main">
        <input class="task-checkbox" type="checkbox" ${task.completed ? 'checked' : ''} aria-label="Mark task complete" />
        <div>
          <div class="task-text"></div>
          <div class="task-meta">
            ${task.reminder !== 'none' ? `<span class="task-reminder">${reminderText(task.reminder)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="task-actions">
        <button class="ghost-btn" type="button">Edit</button>
        <button class="icon-btn" type="button" aria-label="Delete task">✕</button>
      </div>
    </div>
  `;
  item.querySelector('.task-text').textContent = task.text;

  item.querySelector('.task-checkbox').addEventListener('change', (event) => {
    task.completed = event.target.checked;
    persistAndRender();
  });

  item.querySelector('.ghost-btn').addEventListener('click', () => {
    const nextText = window.prompt('Edit task', task.text);
    if (nextText === null) return;
    const trimmed = nextText.trim();
    if (!trimmed) return;
    task.text = trimmed;
    persistAndRender();
  });

  item.querySelector('.icon-btn').addEventListener('click', () => {
    const nextTasks = (getCurrentDay().tasks[blockKey] || []).filter((entry) => entry.id !== task.id);
    getCurrentDay().tasks[blockKey] = nextTasks;
    persistAndRender();
  });

  return item;
}

function renderPriorities(day) {
  priorityList.innerHTML = '';
  if (!day.priorities.length) {
    priorityList.innerHTML = '<li><p class="empty-state">Add 1–3 priorities to anchor the day.</p></li>';
    return;
  }

  day.priorities.forEach((priority) => {
    const item = document.createElement('li');
    item.className = 'chip';
    item.innerHTML = `<span>${priority.text}</span><button class="icon-btn" type="button" aria-label="Delete priority">✕</button>`;
    item.querySelector('button').addEventListener('click', () => {
      day.priorities = day.priorities.filter((entry) => entry.id !== priority.id);
      persistAndRender();
    });
    priorityList.appendChild(item);
  });
}

function renderReminders(day, blocks) {
  reminderList.innerHTML = '';
  const reminders = [];
  blocks.forEach((block) => {
    (day.tasks[block.key] || []).forEach((task) => {
      if (task.reminder === 'none') return;
      reminders.push({
        task: task.text,
        reminder: reminderText(task.reminder),
        when: reminderTime(block.startHour, task.reminder),
        block: `${block.startLabel} – ${block.endLabel}`,
        completed: task.completed,
      });
    });
  });

  reminders.sort((a, b) => a.when.localeCompare(b.when));
  if (!reminders.length) {
    reminderList.innerHTML = '<p class="empty-state">No reminders yet. Add a reminder to any task for a lightweight schedule nudge.</p>';
    return;
  }

  reminders.forEach((entry) => {
    const card = document.createElement('article');
    card.className = 'reminder-card';
    card.innerHTML = `
      <span class="reminder-pill">${entry.when}</span>
      <strong>${entry.task}</strong>
      <div class="helper-text">${entry.reminder} • ${entry.block}${entry.completed ? ' • completed' : ''}</div>
    `;
    reminderList.appendChild(card);
  });
}

function createBlocks(size) {
  const blocks = [];
  for (let startHour = 0; startHour < 24; startHour += size) {
    const endHour = Math.min(startHour + size, 24);
    blocks.push({
      key: `${size}-${startHour}`,
      label: `${size} hr block`,
      startHour,
      endHour,
      startLabel: formatHour(startHour),
      endLabel: formatHour(endHour),
    });
  }
  return blocks;
}

function ensureDay() {
  if (!state.planner[state.selectedDate]) {
    state.planner[state.selectedDate] = { notes: '', priorities: [], tasks: {} };
    persist();
  }
}

function getCurrentDay() {
  return state.planner[state.selectedDate];
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.planner));
}

function persistAndRender() {
  persist();
  render();
}

function loadPlanner() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function countTasks(day) {
  return Object.values(day.tasks).reduce((sum, tasks) => sum + tasks.length, 0);
}

function countCompletedTasks(day) {
  return Object.values(day.tasks).reduce((sum, tasks) => sum + tasks.filter((task) => task.completed).length, 0);
}

function reminderText(value) {
  return {
    'at-start': 'Reminder at block start',
    '15-min': 'Reminder 15 minutes before',
    '1-hour': 'Reminder 1 hour before',
  }[value] || 'No reminder';
}

function reminderTime(startHour, value) {
  const totalMinutes = startHour * 60 - ({ 'at-start': 0, '15-min': 15, '1-hour': 60 }[value] || 0);
  const adjusted = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(adjusted / 60);
  const minutes = adjusted % 60;
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(2024, 0, 1, hours, minutes));
}

function formatHour(hour) {
  const normalized = hour === 24 ? 0 : hour;
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric' }).format(new Date(2024, 0, 1, normalized));
}

function formatDate(value) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date(`${value}T00:00:00`));
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}
