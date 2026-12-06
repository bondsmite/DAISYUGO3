/* A serializable phase before any simultaneous spell/follower effect runs. */
let spellAnnouncementView = null;
let spellAnnouncementTimer = null;
let spellPacketTimer = null;
let spellDeferredPacket = null;
const spellAnnouncementSeen = new Set();
const SPELL_ANNOUNCEMENT_MS = 1500;

function clearSpellAnnouncement() {
  clearTimeout(spellAnnouncementTimer);
  clearTimeout(spellPacketTimer);
  spellAnnouncementTimer = spellPacketTimer = null;
  spellDeferredPacket = null;
  spellAnnouncementView = null;
  spellAnnouncementSeen.clear();
  document.getElementById('spellUseNotice')?.remove();
}

function hasSpellAnnouncementPermit(actor, card, spell) {
  const q = G?.spellAnnouncementPermit;
  return !!q && q.actor === actor && q.followerId === card?.id && q.spellId === spell?.id;
}

function queueSpellAnnouncement(actor, card, spell, route, effectPlay = false) {
  if (!spell || !card || hasSpellAnnouncementPermit(actor, card, spell)) return false;
  if (G.pendingSpellAnnouncement) return true;
  G.spellAnnouncementSerial = (G.spellAnnouncementSerial || 0) + 1;
  G.pendingSpellAnnouncement = {
    id: String(G.matchId) + ':spell:' + G.spellAnnouncementSerial,
    matchId: G.matchId, actor, driver: activeHumanSeat(), route, effectPlay,
    followerId: card.id, spellId: spell.id,
    card: {...card}, spell: {...spell}, playerName: G.players[actor].name,
  };
  locked = true;
  G.actionLocked = true;
  selected = selectedSpell = previewHandId = null;
  closeCardZoom();
  document.getElementById('localTurnNotice')?.remove();
  render();
  return true;
}

function showSpellAnnouncement(q) {
  if (spellAnnouncementView?.id === q.id || spellAnnouncementSeen.has(q.id)) return;
  document.getElementById('spellUseNotice')?.remove();
  spellAnnouncementSeen.add(q.id);
  spellAnnouncementView = {id: q.id, matchId: q.matchId, until: Date.now() + SPELL_ANNOUNCEMENT_MS};
  const overlay = document.createElement('div');
  overlay.id = 'spellUseNotice';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'assertive');
  overlay.innerHTML = '<section><p class="spell-announcement-player">' + escapeHtml(q.playerName) +
    '</p><h2>「' + escapeHtml(q.spell.name) + '」を同時使用</h2><div class="spell-announcement-cards">' +
    '<div><span>スペル</span>' + cardHtml(q.spell, false) + '</div>' +
    '<div><span>フォロワー</span>' + cardHtml(q.card, false) + '</div></div></section>';
  document.body.appendChild(overlay);
}

function renderSpellAnnouncement() {
  const q = G?.pendingSpellAnnouncement;
  if (!q) {
    if (!spellDeferredPacket) {
      clearTimeout(spellAnnouncementTimer);
      document.getElementById('spellUseNotice')?.remove();
      spellAnnouncementView = null;
    }
    return;
  }
  showSpellAnnouncement(q);
  clearTimeout(spellAnnouncementTimer);
  const finish = () => {
    if (G?.pendingSpellAnnouncement?.id !== q.id) return;
    if (onlineMode && q.driver !== activeHumanSeat()) {
      document.getElementById('spellUseNotice')?.remove();
      return; // Only the driver advances the authoritative match state.
    }
    const adapter = window.DAISHUGO_ONLINE_ADAPTER;
    if (onlineMode && adapter && !adapter.hasCommittedSpellAnnouncement(q.id)) {
      spellAnnouncementTimer = setTimeout(finish, 40);
      return;
    }
    resumeSpellAnnouncement(q.id);
  };
  spellAnnouncementTimer = setTimeout(finish, Math.max(0, (spellAnnouncementView?.until || 0) - Date.now()));
}

function resumeSpellAnnouncement(id) {
  const q = G?.pendingSpellAnnouncement;
  if (!q || q.id !== id) return;
  delete G.pendingSpellAnnouncement;
  G.lastSpellAnnouncement = {...q, completedAt: Date.now()};
  G.spellAnnouncementPermit = {actor: q.actor, followerId: q.followerId, spellId: q.spellId};
  locked = false;
  G.actionLocked = false;
  document.getElementById('spellUseNotice')?.remove();
  spellAnnouncementView = null;
  const p = G.players[q.actor], idx = p.hand.findIndex(c => c.id === q.followerId);
  const spell = p.hand.find(c => c.id === q.spellId);
  if (idx < 0 || !spell) {
    delete G.spellAnnouncementPermit;
    render();
    return;
  }
  if (q.route === 'human') {
    selected = q.followerId;
    selectedSpell = q.spellId;
    playCard();
  } else {
    if (q.route === 'doom') playDoomMove(q.actor, {i: idx, spell});
    else doPlay(q.actor, idx, q.spellId, q.effectPlay);
    afterAction(q.actor);
  }
  // Human spell choices may return before their regular next-turn call.
  render();
}

/* A slower receiving device still gets a full 1.5 s before applying effects.
   Keep the newest packet; never replay an old snapshot after a later revision. */
function deferPacketForSpellAnnouncement(packet, apply) {
  const next = JSON.parse(packet.state);
  if (G?.matchId !== next.matchId) {
    clearSpellAnnouncement();
    return false;
  }
  const completed = next.lastSpellAnnouncement;
  if (!next.pendingSpellAnnouncement && completed && !spellAnnouncementSeen.has(completed.id) &&
      Date.now() - completed.completedAt < 15000) showSpellAnnouncement(completed);
  const remaining = (spellAnnouncementView?.until || 0) - Date.now();
  if (remaining <= 0 || next.pendingSpellAnnouncement?.id === spellAnnouncementView?.id) return false;
  if (!spellDeferredPacket || packet.revision >= spellDeferredPacket.revision) spellDeferredPacket = packet;
  clearTimeout(spellPacketTimer);
  spellPacketTimer = setTimeout(() => {
    const latest = spellDeferredPacket;
    spellDeferredPacket = null;
    if (latest) apply(latest);
  }, remaining + 1);
  return true;
}
