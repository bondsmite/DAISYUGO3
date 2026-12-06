/* Match layout only. Card rules and all existing dialogs remain in the engine. */
let lastBattleFieldKey = '';

function renderBattleLayout() {
  if (!G) return;
  document.getElementById('players').style.setProperty('--player-count', G.players.length);
  document.querySelectorAll('#players .player').forEach((el, i) => {
    el.classList.toggle('local-player', i === activeHumanSeat());
  });
  const current = G.players[G.current];
  if (!G.winner && !G.initialLeadPending) {
    document.getElementById('turnTag').textContent =
      (isLocalTurn() ? 'あなた' : current.name) + 'の番です（' + (current.turnVisits || 1) + '週目）';
  }
  const p = G.players[activeHumanSeat()];
  const spell = !G.pendingSpellAnnouncement && isLocalTurn() && !hasPendingEffect() && !G.winner
    ? p.hand.find(c => c.id === selectedSpell && c.kind === 'spell') : null;
  const notice = document.getElementById('selectedSpellNotice');
  notice.hidden = !spell;
  notice.textContent = spell ? '「' + spell.name + '」を使用　／　もう一度クリックでキャンセル' : '';
  document.querySelectorAll('#hand .card').forEach(el => {
    el.classList.toggle('spell-selected', !!spell && el.dataset.id === spell.id);
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-pressed', String(el.classList.contains('selected')));
    el.setAttribute('aria-label', p.hand.find(c => c.id === el.dataset.id)?.name || '手札のカード');
  });
  document.getElementById('handPreviewEmpty').hidden = document.getElementById('handPreview').classList.contains('visible');
  updateBattleFieldLayout();
}

function updateBattleFieldLayout() {
  const field = document.getElementById('field');
  if (!field) return;
  const cards = [...field.querySelectorAll(':scope > .card')];
  const count = cards.length;
  const width = cards[0]?.getBoundingClientRect().width || 126;
  const available = Math.max(width, field.clientWidth - 32);
  // Keep a clickable strip on every card; very large fields can scroll sideways.
  const step = count > 1 ? Math.min(width + 12, Math.max(26, (available - width) / (count - 1))) : width;
  cards.forEach((el, i) => {
    el.style.marginLeft = i ? (step - width) + 'px' : '';
    el.style.zIndex = String(i + 1);
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', (el.querySelector('.name')?.textContent || '場のカード') + 'の詳細');
  });
  const key = cards.map(el => el.dataset.id).join(':');
  if (key !== lastBattleFieldKey) {
    field.scrollLeft = field.scrollWidth;
    lastBattleFieldKey = key;
  }
}

function initBattleLayout() {
  document.getElementById('battleOptionsBtn').onclick = () => document.getElementById('menuOptionsBtn').click();
  window.addEventListener('resize', updateBattleFieldLayout);
  if (window.ResizeObserver) new ResizeObserver(updateBattleFieldLayout).observe(document.getElementById('field'));
  document.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key) || !event.target.matches('#hand > .card,#field > .card')) return;
    event.preventDefault();
    event.target.click();
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBattleLayout);
else initBattleLayout();
