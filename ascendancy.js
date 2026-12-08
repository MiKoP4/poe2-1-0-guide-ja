const gallery = document.getElementById('Ascendancy');
const viewer = document.getElementById('ascendancy-viewer');
const picture = viewer.querySelector('img');
const pointers = new Map();
let scale = 1, x = 0, y = 0;
let dragged = false;
let sourceLink;

function paint() {
  const limitX = Math.max(0, (picture.offsetWidth * scale - viewer.clientWidth) / 2);
  const limitY = Math.max(0, (picture.offsetHeight * scale - viewer.clientHeight) / 2);
  x = Math.max(-limitX, Math.min(limitX, x));
  y = Math.max(-limitY, Math.min(limitY, y));
  picture.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}

function zoom(factor, clientX, clientY) {
  const next = Math.max(1, Math.min(16, scale * factor));
  const anchorX = clientX - viewer.clientWidth / 2;
  const anchorY = clientY - viewer.clientHeight / 2;
  x = anchorX - (anchorX - x) * next / scale;
  y = anchorY - (anchorY - y) * next / scale;
  scale = next;
}

gallery.addEventListener('click', event => {
  const link = event.target.closest('.asc-image');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  sourceLink = link;
  const thumb = link.querySelector('img');
  const ratio = Number(thumb.getAttribute('width')) / Number(thumb.getAttribute('height'));
  picture.style.setProperty('--image-ratio', ratio);
  picture.alt = thumb.alt;
  picture.src = thumb.currentSrc || thumb.src;
  scale = 1; x = 0; y = 0; dragged = false;
  viewer.showModal();
  paint();
  const full = new Image();
  full.src = link.href;
  full.decode().then(() => {
    if (viewer.open && sourceLink === link) picture.src = full.src;
  }).catch(() => {
    if (viewer.open && sourceLink === link) {
      viewer.close();
      location.assign(link.href);
    }
  });
});

viewer.addEventListener('wheel', event => {
  event.preventDefault();
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewer.clientHeight : 1);
  zoom(Math.exp(-pixels * .002), event.clientX, event.clientY);
  paint();
}, {passive:false});

viewer.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const point = {x:event.clientX, y:event.clientY, startX:event.clientX, startY:event.clientY};
  if (!pointers.size) dragged = false;
  pointers.set(event.pointerId, point);
  if (pointers.size > 1) dragged = true;
  viewer.setPointerCapture(event.pointerId);
});

viewer.addEventListener('pointermove', event => {
  const point = pointers.get(event.pointerId);
  if (!point) return;
  const dx = event.clientX - point.x, dy = event.clientY - point.y;
  const other = [...pointers.values()].find(candidate => candidate !== point);
  if (other && pointers.size === 2) {
    const before = Math.hypot(point.x - other.x, point.y - other.y);
    const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
    if (before && after) zoom(after / before, (other.x + point.x) / 2, (other.y + point.y) / 2);
    x += dx / 2; y += dy / 2;
  } else if (pointers.size === 1) {
    if (Math.hypot(event.clientX - point.startX, event.clientY - point.startY) > 4) dragged = true;
    x += dx; y += dy;
  }
  point.x = event.clientX; point.y = event.clientY;
  paint();
});

viewer.addEventListener('pointerup', event => {
  if (pointers.delete(event.pointerId) && event.pointerType === 'touch' && !dragged) viewer.close();
});
viewer.addEventListener('pointercancel', event => { pointers.delete(event.pointerId); dragged = true; });
viewer.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));
viewer.addEventListener('click', event => {
  if (!dragged || event.detail === 0) viewer.close();
});
viewer.addEventListener('keydown', event => {
  switch (event.key) {
    case '+': case '=': zoom(1.3, viewer.clientWidth/2, viewer.clientHeight/2); break;
    case '-': zoom(1/1.3, viewer.clientWidth/2, viewer.clientHeight/2); break;
    case 'ArrowLeft': x += 70; break;
    case 'ArrowRight': x -= 70; break;
    case 'ArrowUp': y += 70; break;
    case 'ArrowDown': y -= 70; break;
    default: return;
  }
  event.preventDefault();
  paint();
});
viewer.addEventListener('close', () => {
  pointers.clear();
  picture.removeAttribute('src');
  sourceLink = null;
});
window.addEventListener('resize', () => { if (viewer.open) paint(); });
window.addEventListener('hashchange', () => { if (viewer.open) viewer.close(); });
