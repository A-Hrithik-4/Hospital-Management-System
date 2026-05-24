(function () {
  const stage = document.getElementById('holo-stage');
  const fab = document.getElementById('pulse-chat-fab');
  const bot = document.getElementById('sylvie-bot'); /* .sylvie-bot-wrap */
  const panel = document.getElementById('pulse-chat-panel');
  const messages = document.getElementById('pulse-chat-messages');
  const form = document.getElementById('pulse-chat-form');
  const input = document.getElementById('pulse-chat-input');
  const closeBtn = document.getElementById('pulse-chat-close');
  const hint = document.getElementById('sylvie-hint');
  const chips = document.getElementById('pulse-chat-chips');
  const holoCards = document.getElementById('holo-cards');
  const panelInsights = document.getElementById('holo-panel-insights');

  if (!fab || !panel || !messages || !form || !input) return;

  // ── Minimize / restore toggle ──────────────────
  const MINIMIZED_KEY = 'sylvie_minimized';

  // Build the collapsed pill
  const pill = document.createElement('div');
  pill.className = 'holo-sylvie-pill';
  pill.innerHTML = `
    <div class="holo-pill-dot"></div>
    <div class="holo-pill-text">Sylvie &mdash; <span>AI Engine</span></div>
  `;
  if (stage) stage.appendChild(pill);

  // Build the minimize button (tiny tab above widget)
  const minBtn = document.createElement('button');
  minBtn.className = 'holo-minimize-btn';
  minBtn.setAttribute('aria-label', 'Minimize Sylvie widget');
  if (stage) stage.appendChild(minBtn);

  function applyMinimized(minimized) {
    if (minimized) {
      stage?.classList.add('minimized');
      minBtn.textContent = '▲';
    } else {
      stage?.classList.remove('minimized');
      minBtn.textContent = '▼';
    }
  }

  // Default: start minimized unless user has explicitly expanded before
  applyMinimized(localStorage.getItem(MINIMIZED_KEY) !== '0');

  // Minimize button click
  minBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nowMinimized = !stage?.classList.contains('minimized');
    applyMinimized(nowMinimized);
    localStorage.setItem(MINIMIZED_KEY, nowMinimized ? '1' : '0');
  });

  // Clicking the pill restores the full widget
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    applyMinimized(false);
    localStorage.setItem(MINIMIZED_KEY, '0');
  });

  function sylvieJump() {
    if (!bot) return;
    bot.classList.remove('sylvie-jump');
    void bot.offsetWidth;
    bot.classList.add('sylvie-jump');
    setTimeout(() => bot.classList.remove('sylvie-jump'), 600);
  }

  setInterval(sylvieJump, 5000);
  setTimeout(sylvieJump, 1500);

  function openChat() {
    panel.classList.add('open');
    stage?.classList.add('panel-open');
    if (hint) hint.classList.remove('show');
    sylvieJump();
    input.focus();
  }

  function closeChat() {
    panel.classList.remove('open');
    stage?.classList.remove('panel-open');
  }

  function toggleChat() {
    if (panel.classList.contains('open')) closeChat();
    else openChat();
  }

  fab.addEventListener('click', toggleChat);
  closeBtn?.addEventListener('click', closeChat);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeChat();
  });

  if (hint && !localStorage.getItem('sylvie_hint_seen')) {
    setTimeout(() => hint.classList.add('show'), 1200);
    setTimeout(() => {
      hint.classList.remove('show');
      localStorage.setItem('sylvie_hint_seen', '1');
    }, 8000);
  }

  function fillCards(cards) {
    if (!cards?.length) return;

    holoCards?.querySelectorAll('.holo-card').forEach((el, i) => {
      const c = cards[i];
      if (!c) return;
      el.querySelector('.holo-card-icon').textContent = c.icon || '✦';
      el.querySelector('.holo-card-label').textContent = c.label || '';
      el.querySelector('.holo-card-value').textContent = c.value || '—';
      el.querySelector('.holo-card-sub').textContent = c.sub || '';
    });

    if (panelInsights) {
      panelInsights.innerHTML = cards
        .map(
          (c) =>
            `<div class="holo-mini"><strong>${escapeHtml(c.value)}</strong><span>${escapeHtml(c.label)}</span></div>`
        )
        .join('');
    }
  }

  function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  if (window.SYLIVIE_INSIGHTS?.cards?.length) {
    fillCards(window.SYLIVIE_INSIGHTS.cards);
  } else {
    fetch('/api/sylvie/insights')
      .then((r) => r.json())
      .then((data) => fillCards(data.cards))
      .catch(() => {});
  }

  function addMessage(text, role) {
    const el = document.createElement('div');
    el.className = `pulse-chat-msg ${role}`;
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  }

  function addTyping() {
    const el = document.createElement('div');
    el.className = 'pulse-chat-msg bot typing';
    el.innerHTML = '<span></span><span></span><span></span>';
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  }

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    input.disabled = true;
    form.querySelector('button').disabled = true;

    addMessage(trimmed, 'user');
    const typing = addTyping();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      typing.remove();
      addMessage(data.reply || 'No response.', 'bot');
    } catch {
      typing.remove();
      addMessage('Network error. Please try again.', 'bot');
    } finally {
      input.disabled = false;
      form.querySelector('button').disabled = false;
      input.focus();
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await sendMessage(text);
  });

  chips?.querySelectorAll('.pulse-chat-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const msg = chip.getAttribute('data-msg');
      if (msg) {
        openChat();
        sendMessage(msg);
      }
    });
  });
})();