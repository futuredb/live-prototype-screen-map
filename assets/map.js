const nodes = window.MASCOT_MAP;
const groups = window.MASCOT_GROUPS;
const $ = id => document.getElementById(id);
const viewport = $('viewport');
const size = $('size');
const canvas = $('canvas');
const svg = $('links');
const byId = new Map(nodes.map(node => [node.id, node]));
const byGroup = new Map(groups.map(group => [group.id, group]));
const screenPlural = new Intl.PluralRules('ru');
const screenCount = count => `${count} ${{ one: 'экран', few: 'экрана', many: 'экранов' }[screenPlural.select(count)] || 'экранов'}`;
const world = {
  width: Math.max(...groups.map(group => group.x + group.width)) + 100,
  height: Math.max(...groups.map(group => group.y + group.height)) + 100
};
const cards = new Map();
let zoom = .6, padX = 0, padY = 0;

canvas.style.width = world.width + 'px';
canvas.style.height = world.height + 'px';
svg.setAttribute('viewBox', `0 0 ${world.width} ${world.height}`);
canvas.style.transform = `scale(${zoom})`;

function prototypeRoute(node) {
  const params = new URLSearchParams({ screen: node.screen });
  if (node.variant) params.set('variant', node.variant);
  if (node.detail) params.set('detail', node.detail);
  return 'index.html?' + params;
}

for (const group of groups) {
  const panel = document.createElement('section');
  panel.className = 'map-group';
  panel.dataset.group = group.id;
  panel.style.cssText = `left:${group.x}px;top:${group.y}px;width:${group.width}px;height:${group.height}px`;
  const title = document.createElement('h2');
  title.textContent = group.title;
  const summary = document.createElement('p');
  summary.textContent = `${group.subtitle} · ${screenCount(group.ids.length)}`;
  panel.append(title, summary);
  canvas.append(panel);
  const option = new Option(group.title, group.id);
  $('groupNav').append(option);
}

for (const node of nodes) {
  const card = document.createElement('article');
  card.id = 'screen-' + node.id;
  card.className = 'map-node' + (node.primary ? ' primary' : '');
  card.dataset.id = node.id;
  card.style.left = node.x + 'px';
  card.style.top = node.y + 'px';
  const title = document.createElement('h3');
  const number = document.createElement('span');
  number.className = 'number';
  number.textContent = String(node.id).padStart(2, '0');
  title.append(number, node.title);
  const source = document.createElement('span');
  source.className = 'source' + (node.kind === 'Figma' ? ' figma' : '');
  source.textContent = node.kind;
  const phone = document.createElement('div');
  phone.className = 'map-phone';
  const shot = document.createElement('img');
  shot.src = `map-shots/${String(node.id).padStart(2, '0')}.png`;
  shot.alt = `Экран ${node.id}. ${node.title}`;
  const open = document.createElement('a');
  open.href = prototypeRoute(node);
  open.target = '_blank';
  open.rel = 'noopener';
  open.setAttribute('aria-label', `Открыть экран ${node.id} в прототипе`);
  phone.append(shot, open);
  card.append(title, source, phone);
  cards.set(node.id, card);
  canvas.append(card);
}

function nodeRect(id) {
  const card = cards.get(id);
  return { x: card.offsetLeft, y: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight };
}

const transitions = nodes.flatMap(node => node.actions
  .filter(([, , actionArea]) => actionArea)
  .map(([action, target, actionArea]) => ({
    from: node.id,
    to: target,
    actionArea,
    label: `${node.id} → ${target} · ${action} · ${byId.get(target).title}`
  })));
const cardRects = new Map(nodes.map(node => [node.id, nodeRect(node.id)]));
window.drawScreenConnections(svg, transitions, cardRects);
$('mapStats').textContent = `${screenCount(nodes.length)} · ${groups.length} групп`;

const actionFrame = document.createElement('span');
actionFrame.className = 'map-action-frame';
actionFrame.setAttribute('aria-hidden', 'true');
let hoveredLink = null;
let focusedLink = null;
let highlightedLink = null;

function highlightAction() {
  const link = hoveredLink || focusedLink;
  if (link === highlightedLink) return;
  highlightedLink?.classList.remove('is-highlighted');
  highlightedLink = link;
  if (!link) {
    actionFrame.remove();
    return;
  }
  const { from, actionArea } = transitions[Number(link.dataset.index)];
  const [left, top, width, height] = actionArea.map(value => value * 100 + '%');
  Object.assign(actionFrame.style, { left, top, width, height });
  cards.get(from).querySelector('.map-phone').append(actionFrame);
  link.classList.add('is-highlighted');
}

svg.addEventListener('pointerover', event => {
  if (event.pointerType === 'touch') return;
  hoveredLink = event.target.closest('.map-link');
  highlightAction();
});
svg.addEventListener('pointerout', event => {
  hoveredLink = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.map-link') : null;
  highlightAction();
});
svg.addEventListener('focusin', event => {
  focusedLink = event.target.closest('.map-link:focus-visible');
  highlightAction();
});
svg.addEventListener('focusout', () => {
  focusedLink = null;
  highlightAction();
});

function updateSize() {
  padX = viewport.clientWidth;
  padY = viewport.clientHeight;
  canvas.style.left = padX + 'px';
  canvas.style.top = padY + 'px';
  size.style.width = world.width * zoom + padX * 2 + 'px';
  size.style.height = world.height * zoom + padY * 2 + 'px';
}

function setZoom(next) {
  const cx = (viewport.scrollLeft + viewport.clientWidth / 2 - padX) / zoom;
  const cy = (viewport.scrollTop + viewport.clientHeight / 2 - padY) / zoom;
  zoom = Math.min(2.5, Math.max(.025, next));
  canvas.style.transform = `scale(${zoom})`;
  updateSize();
  viewport.scrollLeft = padX + cx * zoom - viewport.clientWidth / 2;
  viewport.scrollTop = padY + cy * zoom - viewport.clientHeight / 2;
  $('scale').textContent = Math.round(zoom * 100) + '%';
}

function fitRect(rect) {
  const top = document.querySelector('.map-header').getBoundingClientRect().bottom + 18;
  const bottom = 24;
  setZoom(Math.min(.8, Math.max(40, viewport.clientWidth - 64) / rect.width,
    Math.max(40, viewport.clientHeight - top - bottom) / rect.height));
  viewport.scrollLeft = padX + (rect.x + rect.width / 2) * zoom - viewport.clientWidth / 2;
  viewport.scrollTop = padY + (rect.y + rect.height / 2) * zoom - (top + viewport.clientHeight - bottom) / 2;
}

function focusGroup(id) {
  canvas.querySelector('.map-node.selected')?.classList.remove('selected');
  if (id) fitRect(byGroup.get(id));
  else {
    $('groupNav').value = '';
    fitRect({ x: 15, y: 15, width: world.width - 30, height: world.height - 30 });
  }
}

function focusNode(id) {
  const rect = cardRects.get(id);
  if (!rect) return;
  canvas.querySelector('.map-node.selected')?.classList.remove('selected');
  cards.get(id).classList.add('selected');
  $('groupNav').value = byId.get(id).group;
  fitRect({ x: rect.x - 80, y: rect.y - 80, width: rect.width + 160, height: rect.height + 160 });
}

$('groupNav').onchange = event => focusGroup(event.target.value);
$('minus').onclick = () => setZoom(zoom / 1.2);
$('plus').onclick = () => setZoom(zoom * 1.2);
$('scale').onclick = () => setZoom(1);
$('fit').onclick = () => focusGroup('');
svg.addEventListener('click', event => {
  const link = event.target.closest('.map-link');
  if (!link) return;
  event.preventDefault();
  focusNode(Number(link.dataset.to));
});

let pan = null;
viewport.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('a,button,select')) return;
  pan = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add('dragging');
});
viewport.addEventListener('pointermove', event => {
  if (!pan) return;
  viewport.scrollLeft = pan.left - (event.clientX - pan.x);
  viewport.scrollTop = pan.top - (event.clientY - pan.y);
});
for (const event of ['pointerup', 'pointercancel']) {
  viewport.addEventListener(event, () => {
    pan = null;
    viewport.classList.remove('dragging');
  });
}
viewport.addEventListener('wheel', event => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  setZoom(zoom * Math.exp(-event.deltaY * .006));
}, { passive: false });
window.addEventListener('resize', () => focusGroup($('groupNav').value));

updateSize();
focusGroup('');
