/* Browser-viewport companion. Reuses the live chat, canvas and settings nodes. */
const RECEIPT = '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M13 5h22v36l-4-3-4 3-4-3-4 3-6-3V5Z" fill="currentColor" opacity=".12"/><path d="M13 5h22v36l-4-3-4 3-4-3-4 3-6-3V5Z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M19 15h10M19 20h10M19 29q5 5 10 0" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const GRIP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="8" cy="6" r="1.5"/><circle cx="16" cy="6" r="1.5"/><circle cx="8" cy="12" r="1.5"/><circle cx="16" cy="12" r="1.5"/><circle cx="8" cy="18" r="1.5"/><circle cx="16" cy="18" r="1.5"/></svg>';
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
const instances = new WeakMap();

/**
 * Call after MascotViewer initialization; include companion-window.css after app CSS.
 * onOpen is invoked when returning inline (parent should navigate('ai')).
 * onLayout is invoked after geometry/reparenting changes (parent may resize/redraw).
 */
export function initCompanionWindow({ onOpen = () => {}, onLayout = () => {} } = {}) {
  const companion = document.getElementById('companion');
  const settings = document.getElementById('settings-panel');
  if (!companion || !settings) throw new Error('Companion window requires #companion and #settings-panel.');
  if (instances.has(companion)) return instances.get(companion);
  const events = new AbortController();
  const signal = events.signal;
  let disposed = false;
  let mode = 'inline';
  let previousMode = 'float';
  let route = companion.hidden ? '' : 'ai';
  let frame = 0;
  let floatPosition = null;
  let launcherPosition = null;
  let launcherPlaced = false;
  let drag = null;
  let lastFocus = null;
  let avatarVersion = 0;
  let customAvatar = false, lastMeshFrame = 0;
  const meshPreview = document.createElement('canvas');
  meshPreview.className = 'cw-mesh-preview'; meshPreview.width = 240; meshPreview.height = 360; meshPreview.setAttribute('aria-hidden', 'true');
  const markers = [companion, settings].map(node => {
    const marker = document.createComment(`companion-window:${node.id}`);
    node.before(marker);
    return { node, marker };
  });
  const root = document.createElement('div');
  root.className = 'cw-root';
  root.innerHTML = `
    <div class="cw-safe-probe" aria-hidden="true"></div>
    <div class="cw-launcher">
      <button type="button" class="cw-launch cw-launch-grip" aria-label="打开小票灵浮窗；拖动人物移动，方向键微调，Home复位" aria-controls="companion-window" aria-expanded="false" title="拖动人物移动 · 点击打开对话 · Home复位">${RECEIPT}</button>
    </div>
    <div id="companion-window" class="cw-window" role="region" aria-label="小票灵助手工作区" tabindex="-1" hidden>
      <header class="cw-header">
        <div class="cw-title-row"><button type="button" class="cw-grip cw-window-grip" aria-label="移动助手浮窗；方向键移动，Home复位" title="拖动浮窗 · 方向键移动 · Home复位">${GRIP}</button><strong>小票灵</strong><span class="cw-scope">当前浏览器内</span></div>
        <div class="cw-controls" role="group" aria-label="助手窗口布局">
          <button type="button" data-cw-mode="float">浮窗</button><button type="button" data-cw-mode="left">靠左</button><button type="button" data-cw-mode="right">靠右</button><button type="button" data-cw-mode="full">铺满</button><button type="button" data-cw-action="minimize">收起</button><button type="button" data-cw-action="inline">回到助手页</button>
        </div>
      </header>
      <div class="cw-content"></div>
    </div>`;
  document.body.append(root);
  const launcher = root.querySelector('.cw-launcher');
  const launchButton = root.querySelector('.cw-launch');
  const shell = root.querySelector('.cw-window');
  const content = root.querySelector('.cw-content');
  const windowGrip = root.querySelector('.cw-window-grip');
  const probe = root.querySelector('.cw-safe-probe');
  const isOpen = () => !['inline', 'minimized'].includes(mode);
  const listen = (target, name, fn, options = {}) => target.addEventListener(name, fn, { ...options, signal });

  function bounds(avoidNavigation = true) {
    const vv = window.visualViewport;
    const x = vv?.offsetLeft || 0;
    const y = vv?.offsetTop || 0;
    const width = vv?.width || document.documentElement.clientWidth;
    const height = vv?.height || window.innerHeight;
    const safe = getComputedStyle(probe);
    const inset = edge => parseFloat(safe.getPropertyValue(`padding-${edge}`)) || 0;
    const left = x + inset('left');
    const top = y + inset('top');
    const right = x + width - inset('right');
    let bottom = y + height - inset('bottom');
    const nav = document.getElementById('mobile-nav');
    if (avoidNavigation && nav && !nav.hidden && getComputedStyle(nav).display !== 'none') {
      const rect = nav.getBoundingClientRect();
      if (rect.height && rect.top < bottom && rect.bottom > top && rect.right > left && rect.left < right) {
        bottom = Math.max(top, rect.top - 8);
      }
    }
    return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  }

  function place(element, point, width, height, b, margin = 12) {
    const x = clamp(point.x, b.left + margin, b.right - width - margin);
    const y = clamp(point.y, b.top + margin, b.bottom - height - margin);
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    return { x, y };
  }

  function layout() {
    frame = 0;
    if (disposed) return;
    const b = bounds();
    const launcherWidth = launcher.offsetWidth || 64;
    const launcherHeight = launcher.offsetHeight || 108;
    const preferred = launcherPosition || { x: b.right - launcherWidth - 16, y: b.bottom - launcherHeight - 16 };
    launcherPosition = place(launcher, preferred, launcherWidth, launcherHeight, launcherPlaced ? bounds(false) : b, launcherPlaced ? 0 : 12);
    root.classList.toggle('cw-user-placed', launcherPlaced);
    root.classList.remove('cw-crowded');
    if (!launcherPlaced && !drag && !isOpen() && route !== 'ai') {
      // 只避让可操作元素；拖动中尊重用户位置，滚动/视口变化后重新寻找空位。
      const obstacles = [...document.querySelectorAll('#workspace button,#workspace input,#workspace textarea,#workspace select,#workspace h1,#workspace h2,#workspace p,#workspace label,#workspace .notice')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
      const score = point => obstacles.reduce((n,r)=>n+Math.max(0,Math.min(point.x+launcherWidth+6,r.right)-Math.max(point.x-6,r.left))*Math.max(0,Math.min(point.y+launcherHeight+6,r.bottom)-Math.max(point.y-6,r.top)),0);
      if (score(launcherPosition)>0) {
        const candidates=[launcherPosition];
        for(let y=b.top+24;y<=b.bottom-launcherHeight-12;y+=56)for(const x of [b.right-launcherWidth-12,b.left+12])candidates.push({x,y});
        candidates.sort((a,c)=>score(a)-score(c)||Math.abs(a.y-preferred.y)-Math.abs(c.y-preferred.y));
        launcherPosition=place(launcher,candidates[0],launcherWidth,launcherHeight,b);
        root.classList.toggle('cw-crowded',score(launcherPosition)>0);
      }
    }
    if (isOpen()) {
      const full = mode === 'full';
      const margin = full ? 0 : 12;
      const width = full ? b.width : Math.min(420, Math.max(0, b.width - 24));
      const height = full ? b.height : Math.min(720, Math.max(0, b.height - 24));
      shell.style.width = `${width}px`;
      shell.style.height = `${height}px`;
      const home = { x: b.right - width - 12, y: b.top + 12 };
      const point = full ? { x: b.left, y: b.top } : mode === 'left' ? { x: b.left + 12, y: b.top + 12 } : mode === 'right' ? home : floatPosition || home;
      const positioned = place(shell, point, width, height, b, margin);
      if (mode === 'float') floatPosition = positioned;
    }
    onLayout();
  }

  function requestLayout() {
    if (!disposed && !frame) frame = requestAnimationFrame(layout);
  }

  function updateControls() {
    root.dataset.mode = mode;
    shell.dataset.mode = mode;
    shell.hidden = !isOpen();
    shell.inert = !isOpen();
    // The bubble is available on every route whenever the window is not open.
    // 测试台例外：浮球会压住任务行，真人测试时只留测试台本身。
    launcher.hidden = isOpen() || route === 'testkit';
    launchButton.setAttribute('aria-expanded', String(isOpen()));
    windowGrip.disabled = mode === 'full';
    root.querySelectorAll('[data-cw-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cwMode === mode)));
  }

  function moveIntoWindow() {
    if (companion.parentNode !== content) content.append(companion, settings);
    companion.hidden = false;
    companion.classList.add('cw-attached');
  }

  function restoreNodes() {
    markers.forEach(({ node, marker }) => marker.after(node));
    companion.classList.remove('cw-attached');
    companion.hidden = route !== 'ai';
    if (route !== 'ai') settings.hidden = true;
  }

  function endDrag() {
    if (!drag) return;
    const { handle, pointerId } = drag;
    drag = null;
    handle.classList.remove('cw-dragging');
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
  }

  function open(nextMode = 'float') {
    if (disposed) return;
    const aliases = { fullscreen: 'full', 'dock-left': 'left', 'dock-right': 'right' };
    nextMode = aliases[nextMode] || nextMode;
    if (!['float', 'left', 'right', 'full'].includes(nextMode)) nextMode = 'float';
    if (!isOpen()) lastFocus = document.activeElement;
    endDrag();
    mode = previousMode = nextMode;
    moveIntoWindow();
    updateControls();
    layout();
    shell.focus({ preventScroll: true });
  }

  function minimize() {
    if (disposed) return;
    const returnFocus = shell.contains(document.activeElement) || companion.contains(document.activeElement) || settings.contains(document.activeElement);
    endDrag();
    if (mode === 'inline') moveIntoWindow();
    mode = 'minimized';
    updateControls();
    layout();
    if (returnFocus) launchButton.focus({ preventScroll: true });
  }

  function inline() {
    if (disposed) return;
    endDrag();
    route = 'ai';
    mode = 'inline';
    restoreNodes();
    updateControls();
    onOpen();
    requestLayout();
    (companion.querySelector('h1') || companion.querySelector('textarea'))?.focus({ preventScroll: true });
  }

  function syncRoute(nextRoute) {
    if (disposed) return;
    route = nextRoute;
    root.dataset.currentRoute = route;
    if (mode === 'inline') {
      companion.hidden = route !== 'ai';
      if (route !== 'ai') settings.hidden = true;
    } else {
      // Parent route rendering may set hidden=true; the detached host owns visibility.
      companion.hidden = false;
    }
    launcher.hidden = isOpen() || route === 'testkit';
    requestLayout();
  }

  function setAvatar(url, label = '小票灵') {
    if (disposed) return false;
    const version = ++avatarVersion;
    const name = String(label || '小票灵').slice(0, 80);
    launchButton.setAttribute('aria-label', `打开${name}浮窗；拖动人物移动，方向键微调，Home复位`);
    launchButton.title = `拖动${name}移动 · 点击打开对话 · Home复位`;
    root.querySelector('.cw-title-row strong').textContent = name;
    shell.setAttribute('aria-label', `${name}助手工作区`);
    customAvatar = !!url;
    const reset = () => { customAvatar = false; launchButton.replaceChildren(meshPreview); };
    if (!url) { reset(); return true; }
    let parsed;
    try { parsed = new URL(url, document.baseURI); } catch { reset(); return false; }
    const rasterData = /^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i.test(String(url));
    if (!['http:', 'https:', 'blob:'].includes(parsed.protocol) && !rasterData) { reset(); return false; }
    if (parsed.username || parsed.password) { reset(); return false; }
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('load', () => { if (!disposed && version === avatarVersion) launchButton.replaceChildren(image); }, { once: true });
    image.addEventListener('error', () => { if (!disposed && version === avatarVersion) reset(); }, { once: true });
    image.src = parsed.href;
    return true;
  }

  function bindDrag(handle, target, kind) {
    let suppressClick = false;
    listen(handle, 'pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary || handle.disabled) return;
      const rect = target.getBoundingClientRect();
      suppressClick = false;
      drag = { handle, kind, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: rect.left, y: rect.top, moved: false };
      handle.setPointerCapture(event.pointerId);
    });
    listen(handle, 'pointermove', event => {
      if (!drag || drag.handle !== handle || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      suppressClick = true;
      handle.classList.add('cw-dragging');
      if (kind === 'window') {
        mode = previousMode = 'float';
        floatPosition = { x: drag.x + dx, y: drag.y + dy };
        updateControls();
      } else {
        launcherPlaced = true;
        launcherPosition = { x: drag.x + dx, y: drag.y + dy };
      }
      requestLayout();
    });
    const finish = event => {
      if (drag?.handle === handle && drag.pointerId === event.pointerId) endDrag();
    };
    listen(handle, 'pointerup', finish);
    listen(handle, 'pointercancel', finish);
    listen(handle, 'lostpointercapture', finish);
    listen(handle, 'click', event => {
      // Handles never open/close the assistant; dragging cannot activate an action.
      if (suppressClick) { event.preventDefault(); event.stopImmediatePropagation(); suppressClick = false; }
    }, { capture: true });
    listen(handle, 'keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return;
      event.preventDefault();
      if (handle.disabled) return;
      const rect = target.getBoundingClientRect();
      const step = event.shiftKey ? 32 : 12;
      const point = { x: rect.left, y: rect.top };
      if (event.key === 'ArrowLeft') point.x -= step;
      if (event.key === 'ArrowRight') point.x += step;
      if (event.key === 'ArrowUp') point.y -= step;
      if (event.key === 'ArrowDown') point.y += step;
      if (kind === 'window') {
        mode = previousMode = 'float';
        floatPosition = event.key === 'Home' ? null : point;
        updateControls();
      } else {
        launcherPlaced = event.key !== 'Home';
        launcherPosition = event.key === 'Home' ? null : point;
      }
      layout();
    });
  }

  listen(document, 'click', event => {
    if (!event.target.closest('[data-character-place]')) return;
    minimize();
    launchButton.focus({ preventScroll: true });
  });
  listen(launchButton, 'click', () => open(previousMode));
  listen(root, 'click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.cwMode) open(button.dataset.cwMode);
    if (button?.dataset.cwAction === 'minimize') minimize();
    if (button?.dataset.cwAction === 'inline') inline();
  });
  listen(document, 'keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || !isOpen()) return;
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])')) return;
    event.preventDefault();
    minimize();
  });
  bindDrag(root.querySelector('.cw-launch-grip'), launcher, 'launcher');
  bindDrag(windowGrip, shell, 'window');
  listen(window, 'resize', requestLayout);
  listen(window, 'scroll', requestLayout, {passive:true});
  listen(document, 'focusin', event => { root.classList.toggle('cw-editing', !!event.target.closest('#workspace input,#workspace textarea,#workspace select')); });
  listen(document, 'focusout', () => queueMicrotask(()=>root.classList.toggle('cw-editing', !!document.activeElement?.closest('#workspace input,#workspace textarea,#workspace select'))));
  if (window.visualViewport) {
    listen(window.visualViewport, 'resize', requestLayout);
    listen(window.visualViewport, 'scroll', requestLayout);
  }
  const visibilityObserver = new MutationObserver(() => {
    if (mode !== 'inline' && companion.hidden) companion.hidden = false;
    requestLayout();
  });
  visibilityObserver.observe(companion, { attributes: true, attributeFilter: ['hidden'] });
  visibilityObserver.observe(settings, { attributes: true, attributeFilter: ['hidden'] });
  const navObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(requestLayout) : null;
  const nav = document.getElementById('mobile-nav');
  if (nav) navObserver?.observe(nav);

  function dispose() {
    if (disposed) return;
    const heldFocus = root.contains(document.activeElement);
    endDrag();
    disposed = true;
    avatarVersion++;
    events.abort();
    visibilityObserver.disconnect();
    navObserver?.disconnect();
    cancelAnimationFrame(frame);
    restoreNodes();
    markers.forEach(({ marker }) => marker.remove());
    root.remove();
    instances.delete(companion);
    if (heldFocus) {
      const destination = route === 'ai' ? companion.querySelector('h1, textarea') : lastFocus;
      if (destination?.isConnected && !destination.closest('[hidden], [inert]')) destination.focus({ preventScroll: true });
    }
    onLayout();
  }

  function updateMesh(canvas) {
    if (disposed || customAvatar || !canvas.width || !canvas.height) return;
    const now = performance.now();
    if (now - lastMeshFrame < 65 && !matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    lastMeshFrame = now;
    const ctx = meshPreview.getContext('2d');
    const width = meshPreview.width, height = meshPreview.height;
    ctx.clearRect(0, 0, width, height);
    // 保留纵向全身；裁掉源画布两侧空白，不拉伸人物。
    const cropWidth = Math.min(canvas.width, canvas.height * width / height);
    const ratio = Math.min(width / cropWidth, height / canvas.height);
    const w = cropWidth * ratio, h = canvas.height * ratio;
    ctx.drawImage(canvas, (canvas.width - cropWidth) / 2, 0, cropWidth, canvas.height,
      (width - w) / 2, (height - h) / 2, w, h);
    if (meshPreview.parentNode !== launchButton) launchButton.replaceChildren(meshPreview);
  }
  const api = { open, minimize, inline, syncRoute, setAvatar, updateMesh, dispose };
  instances.set(companion, api);
  root.dataset.currentRoute = route;
  updateControls();
  layout();
  return api;
}
