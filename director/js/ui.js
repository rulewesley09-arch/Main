// Panels around the stage: library, inspector, timeline, dialogs.
import { CATALOG, GROUPS, byId, ACTIONS, HOLD, STYLES, MOODS, TIMES, GROUNDS } from './catalog.js';
import { SETS, SHOTS, SCENES, dressSet, stageScene, blank, uid, grip } from './staging.js';
import { clamp } from './motion.js';
import { exportDialog, saves, saveProject, openFile, importModel, importSound } from './files.js';
import { SND, GROUPS as SOUNDS, takes, nameOf, from, setAmbience, fitSounds, peaks, SUGGEST, load } from './audio.js';

const $ = s => document.querySelector(s);
// h('button.x', {onclick}, children...)
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
const svg = (d, s = 18) => { const t = document.createElement('template'); t.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const IC = { undo: '<path d="M7 3 3 7l4 4M3 7h7.5a4 4 0 0 1 0 8H7"/>', redo: '<path d="m11 3 4 4-4 4M15 7H7.500a4 4 0 0 0 0 8H11"/>', play: '<path d="M5 3v12l10-6z" fill="currentColor"/>', pause: '<path d="M6 3v12M12 3v12" stroke-width="3"/>', start: '<path d="M4 3v12M14 3 7 9l7 6z" fill="currentColor"/>', loop: '<path d="M3 8a4 4 0 0 1 4-4h8m-3-3 3 3-3 3M15 10a4 4 0 0 1-4 4H3m3 3-3-3 3-3"/>', plus: '<path d="M9 4v10M4 9h10"/>', minus: '<path d="M4 9h10"/>', ear: '<path d="M3 7v4h3l4 3V4L6 7z" fill="currentColor"/><path d="M12.500 6.500a4 4 0 0 1 0 5M14.500 4.500a7 7 0 0 1 0 9"/>', mute: '<path d="M3 7v4h3l4 3V4L6 7z" fill="currentColor"/><path d="m12.500 7 4 4m0-4-4 4"/>', cam: '<rect x="2" y="6" width="9" height="8" rx="1"/><path d="m11 9 5-3v8l-5-3"/>', light: '<circle cx="9" cy="7" r="4"/><path d="M7 14h4M8 16.500h2"/>', cube: '<path d="M9 2 3 5v8l6 3 6-3V5zM3 5l6 3 6-3M9 8v8"/>' };
const thumb = d => d.kind === 'light' || d.shape || d.mine || d.kind === 'camera' ? h('span.g', {}, svg(IC[d.kind === 'light' ? 'light' : d.kind === 'camera' ? 'cam' : 'cube'], 30)) : h('img', { src: window.THUMBS?.[d.id] || `assets/thumbs/${d.id}.webp`, alt: '', loading: 'lazy', draggable: false });
const pretty = c => c.replace(/ \(.*\)$/, '').replace(/^.*?[_|]/, m => m.length > 14 ? '' : m).replace(/_/g, ' ');

export function buildUI(app) {
  const E = id => app.doc.ents.find(e => e.id === id), sel = () => E(app.sel), V = id => app.stage().views.get(id), kind = e => byId[e?.asset]?.kind, actor = e => /human|creature|vehicle/.test(kind(e));
  // ---- top bar ----
  $('#b-undo').append(svg(IC.undo)); $('#b-redo').append(svg(IC.redo)); $('#b-undo').onclick = app.back; $('#b-redo').onclick = app.forward;
  $('#title').onchange = e => { app.doc.title = e.target.value.trim() || 'Untitled scene'; app.commit(); }; $('#title').onkeydown = e => e.key === 'Enter' && e.target.blur();
  const dlg = $('#dlg'), show = (...k) => { dlg.replaceChildren(h('button.x', { onclick: () => dlg.close() }, 'Close'), ...k); if (!dlg.open) dlg.showModal(); dlg.tabIndex = -1; dlg.focus(); };
  dlg.addEventListener('click', e => { if (e.target === dlg && !app.exporting) dlg.close(); });
  const scenes = () => {
    app.play(false); const mine = saves.list();
    show(h('h2', {}, 'Pick a scene'), h('p.dim', {}, 'Each one is already staged, acted and shot. Change anything you like.'),
      h('div.scenes', {}, SCENES.map(s => h('button', { onclick: () => { dlg.close(); app.open(stageScene(s), { keep: true, play: true }); } }, h('img', { src: `assets/scenes/${s.id}.webp`, alt: '' }), h('span', {}, s.title, h('small', {}, s.line))))),
      h('h3', {}, 'Start from an empty set'), h('div.moves', {}, Object.entries(SETS).map(([k, S]) => h('button', { onclick: () => { dlg.close(); const d = blank(); dressSet(d, k); if (k === 'room' || k === 'dungeon') d.env.time = 'interior'; else if (k !== 'empty' && k !== 'studio') d.env.time = 'day'; setAmbience(d); app.open(d, { keep: true }); } }, S.name))),
      h('h3', {}, 'Your saved scenes'), mine.length ? h('div.saved', {}, mine.map(m => h('div', {}, h('button', { onclick: () => { const d = saves.get(m.id); if (d) { dlg.close(); app.open(d, { keep: true }); } } }, m.title, h('span.dim', {}, '  ' + new Date(m.at).toLocaleDateString())), h('button', { onclick: e => { saves.drop(m.id); e.target.parentNode.remove(); } }, 'Delete')))) : h('p.dim', {}, 'None yet. Use Files, then Save here.'));
  };
  $('#b-scenes').onclick = scenes; app.scenes = scenes;
  $('#b-files').onclick = () => { app.play(false); const f = h('input', { type: 'file', accept: '.json,.glb,.mp3,.wav,.ogg,.m4a,application/json,model/gltf-binary,audio/*', style: 'display:none', onchange: async () => { const x = f.files[0]; if (!x) return; dlg.close(); await openFile(app, x); ui.refresh(); } });
    show(h('h2', {}, 'Files'), h('p.dim', {}, 'Your scene is kept in this browser as you work. Save a project file to move it or keep it safe.'), h('div.btns', {}, h('button.main', { onclick: () => { const ok = saves.put(app.doc); dlg.close(); app.toast(ok ? 'Saved in this browser' : 'This browser would not store it. Save a project file instead.'); } }, 'Save here'), h('button', { onclick: () => saveProject(app) }, 'Save project file'), h('button', { onclick: () => f.click() }, 'Open a project, model or sound'), h('button', { onclick: scenes }, 'Scenes'), f)); };
  $('#b-export').onclick = () => { app.play(false); exportDialog(app, show, dlg); };

  // ---- toolbars on the view ----
  const TOOLS = [['move', 'Move', 'Drag anyone and they walk there'], ['rotate', 'Rotate', 'Turn it'], ['scale', 'Size', 'Make it bigger or smaller'], ['pose', 'Pose', 'Pull hands, feet and joints']];
  const tb = TOOLS.map(([k, n, t], i) => h('button', { onclick: () => app.setTool(k), title: `${t} (${i + 1})`, 'data-k': k }, n)); $('#tools').append(...tb);
  const vb = [['stage', 'Stage'], ['shot', 'Through camera']].map(([k, n]) => h('button', { onclick: () => app.setView(k), 'data-k': k, title: 'Switch view (C)' }, n)); $('#views').append(...vb); $('#pip-swap').onclick = () => app.setView('shot');
  $('#ask').onsubmit = e => { e.preventDefault(); const i = $('#ask-in'), v = i.value; if (!v.trim()) return; i.blur(); app.tell(v).then(() => { i.value = ''; }); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => ui.tab(b.dataset.p));

  // ---- library ----
  let cat = 'People', q = ''; const lib = $('#lib'), search = h('input', { type: 'search', placeholder: 'Search everything', 'aria-label': 'Search everything', oninput: () => { q = search.value.toLowerCase(); fill(); } }), cats = h('div.cats'), body = h('div');
  lib.append(h('div.head', {}, search, cats), body);
  const card = d => { const b = h('button.card', { title: `Add ${d.name}. Click, or drag onto the stage.` }, thumb(d), d.name); dragOut(b, d); return b; };
  function fill() {
    const G = ['Cameras', 'Sounds', ...GROUPS, 'Sets', 'Mine']; cats.replaceChildren(...G.map(g => h('button' + (g === cat && !q ? '.on' : ''), { onclick: () => { cat = g; q = search.value = ''; fill(); body.parentNode.scrollTop = 0; } }, g)));
    if (q) { const L = CATALOG.filter(d => `${d.name} ${d.tags || ''} ${d.group}`.toLowerCase().includes(q)); const Z = hits(q); body.replaceChildren(...L.length || Z.length ? [L.length && h('div.grid', {}, L.map(card)), Z.length && h('div.snds', {}, Z.slice(0, 60).map(sndRow)), Z.length > 60 && h('p.note', {}, `${Z.length - 60} more. Add a word to narrow it down.`)].filter(Boolean) : [h('p.note', {}, `Nothing here matches “${search.value}”. You can bring in your own .glb model or sound under Mine.`)]); return; }
    if (cat === 'Sounds') { soundShelf(); return; }
    if (cat === 'Cameras') { body.replaceChildren(h('p.note', {}, 'Frames whoever is selected and cuts to it at the playhead.'), h('div.shots', {}, Object.entries(SHOTS).map(([k, s]) => h('button', { onclick: () => app.shoot(k) }, s.name, h('small', {}, s.hint))), h('button', { onclick: placeCamera }, 'Camera from this view', h('small', {}, 'Puts a camera where you are looking from')))); return; }
    if (cat === 'Sets') { body.replaceChildren(h('p.note', {}, 'Changes the place. Your cast stays.'), h('div.shots', {}, Object.entries(SETS).map(([k, s]) => h('button', { onclick: () => { dressSet(app.doc, k); setAmbience(app.doc); if (!E(app.sel)) app.sel = null; app.commit(); } }, s.name)))); return; }
    if (cat === 'Mine') { const f = h('input', { type: 'file', accept: '.glb,.mp3,.wav,.ogg,.m4a,audio/*', style: 'display:none', onchange: async () => { const x = f.files[0]; if (x) { await (/\.glb$/i.test(x.name) ? importModel : importSound)(app, x); fill(); } } }), L = CATALOG.filter(d => d.mine); body.replaceChildren(h('p.note', {}, 'Bring in a .glb. Characters with Mixamo or Unreal mannequin bones get every move here. You can bring in your own recordings too.'), h('div.shots', {}, h('button', { onclick: () => f.click() }, 'Add a model or a sound'), f), h('div.grid', {}, L.map(card)), h('div.snds', {}, Object.values(SND).filter(s => s.mine).map(sndRow))); return; }
    body.replaceChildren(h('div.grid', {}, CATALOG.filter(d => d.group === cat).map(card)));
  }
  // ---- sounds ----
  let shelf = 'Weather', open = null; const hits = q => { const w = q.split(/\s+/).filter(Boolean); return Object.values(SND).filter(s => w.every(x => s.find.includes(x))); };
  const len = s => s.dur < 10 ? s.dur.toFixed(1) + ' s' : Math.round(s.dur) + ' s';
  const hearB = id => { const b = h('button.hear', { title: 'Listen', 'aria-label': `Listen to ${nameOf(id)}`, onclick: () => { b.classList.add('on'); b.replaceChildren(svg(IC.pause, 14)); app.ear.listen(id, () => { b.classList.remove('on'); b.replaceChildren(svg(IC.play, 14)); }); } }, svg(IC.play, 14)); return b; };
  const sndRow = s => { const b = h('button.add', { title: `Add at the playhead, or drag it onto someone or onto the timeline. ${from(s)}` }, h('b', {}, s.name), h('small', {}, s.mine ? '' : s.title), h('em', {}, len(s))); dragOut(b, s); return h('div.snd', {}, hearB(s.id), b); };
  function soundShelf() {
    const g = h('div.cats.sub', {}, SOUNDS.map(k => h('button' + (k === shelf ? '.on' : ''), { onclick: () => { shelf = k; open = null; soundShelf(); body.parentNode.scrollTop = 0; } }, k))), kinds = [...new Set(Object.values(SND).filter(s => s.group === shelf).map(s => s.k))];
    body.replaceChildren(h('p.note', {}, 'Real recordings, free to use in anything. Press play to listen, then click a name to add it where the playhead is.'), g, h('div.snds', {}, kinds.map(k => { const T = takes(k); if (T.length === 1) return sndRow(T[0]); return h('details', { open: open === k, ontoggle: e => { if (e.target.open) open = k; else if (open === k) open = null; } }, h('summary', {}, T[0].name.replace(/ \d+$/, ''), h('em', {}, T.length)), T.map(sndRow)); })));
  }
  async function placeCamera() { const st = app.stage(), { newEntity } = await import('./staging.js'), c = st.eye, e = newEntity(app.doc, 'camera', { keys: [{ t: 0, x: c.position.x, y: c.position.y, z: c.position.z, q: c.quaternion.toArray(), mm: 30 }] }); app.sel = e.id; app.cutTo(e.id); app.toast(`${e.name} cuts in at ${app.t.toFixed(1)} s`); }
  function dragOut(b, d) {
    b.onpointerdown = e => {
      if (e.button) return; let g = null; const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
      const move = e => { if (e.pointerId !== id) return; if (!g && Math.hypot(e.clientX - x0, e.clientY - y0) > 9) { g = d.k ? h('span.sndg', {}, d.name) : thumb(d); g.style.cssText = d.k ? 'position:fixed;pointer-events:none;z-index:30' : 'position:fixed;width:84px;height:84px;pointer-events:none;z-index:30;opacity:.9;margin:-42px'; document.body.append(g); } if (g) { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; } };
      const end = e => { if (e.pointerId !== id) return; off(); if (!g) return; g.remove(); if (e.type === 'pointercancel') return; b.dataset.dragged = 1; setTimeout(() => delete b.dataset.dragged, 0); if (d.k) { dropSound(d, e); return; } const r = $('#gl').getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (x < 0 || y < 0 || x > 1 || y > 1) return; const st = app.stage(); st.castRay(x * 2 - 1, 1 - y * 2); const p = st.floorHit(0); if (p) app.add(d.id, p); };
      const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); }; addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
    b.ondragstart = e => e.preventDefault(); b.onclick = () => { if (!b.dataset.dragged) d.k ? app.addSound(d.id) : app.add(d.id); };
  }
  // let go over someone and it comes from them, over the floor and it comes from there, over the timeline and it starts there
  function dropSound(d, e) {
    const T = tk.getBoundingClientRect(), G = $('#gl').getBoundingClientRect(), inside = r => r.width && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    if (inside(T)) { app.addSound(d.id, { t: snapT((e.clientX - T.left + tk.scrollLeft - NW() - 8) / S), on: null }); return; } if (!inside(G)) return;
    const st = app.stage(), shot = app.view === 'shot'; if (shot) { app.addSound(d.id, { on: null }); return; } st.castRay((e.clientX - G.left) / G.width * 2 - 1, 1 - (e.clientY - G.top) / G.height * 2); const id = st.pick(), o = id && E(id); if (o && kind(o) !== 'camera' && !/^(road|floor|ceiling)$/.test(o.asset)) { app.addSound(d.id, { on: id }); return; } const p = st.floorHit(0); app.addSound(d.id, p ? { at: [+p.x.toFixed(2), .5, +p.z.toFixed(2)] } : { on: null });
  }

  // ---- inspector ----
  const insp = $('#insp');
  const row = (n, c) => { const l = h('label', {}, n), i = c.matches?.('input,select') ? c : c.querySelector?.('input,select'); if (i) { i.id ||= 'f' + uid(); l.htmlFor = i.id; } return h('div.row', {}, l, c); };
  const pick = (opts, v, fn) => h('select', { onchange: e => fn(e.target.value) }, opts.map(([k, n]) => h('option', { value: k, selected: k === (v ?? '') }, n)));
  const slide = (min, max, st, v, fmt, live, done) => { const o = h('output', {}, fmt(v)); return h('div.sl', {}, h('input', { type: 'range', min, max, step: st, value: v, oninput: e => { o.textContent = fmt(+e.target.value); live(+e.target.value); }, onchange: done || app.commit }), o); };
  const check = (n, v, fn) => h('label.kv', {}, h('input', { type: 'checkbox', checked: v, onchange: e => fn(e.target.checked) }), n);
  const others = (e, f = () => true) => app.doc.ents.filter(o => o !== e && (!o.set || o.id === e.look || o.id === e.aim) && f(o)).map(o => [o.id, o.name]);
  const secs = v => v.toFixed(1) + ' s';
  function inspect() {
    const e = sel(), y = insp.scrollTop; if (document.activeElement?.closest?.('#insp') && document.activeElement.type === 'range' && app.sliding) return; const out = []; const it = app.item;
    const snd = app.sound(); if (snd) { insp.replaceChildren(...soundInfo(snd)); return; }
    if (!e) { insp.replaceChildren(...sceneInfo()); return; }
    const k = kind(e), d = byId[e.asset] || {}, v = V(e.id), live = fn => x => app.preview(e => fn(e, x), e.id), set = fn => x => app.edit(e => fn(e, x), e.id);
    out.push(h('div.who', {}, h('i.chip', { style: `background:${e.color || '#8a877d'}` }), h('input', { value: e.name, 'aria-label': 'Name', onchange: x => set((e, n) => e.name = n || d.name)(x.target.value.trim()) })));
    if (v?.error) out.push(h('p.dim', { style: 'margin-top:8px' }, 'This model did not load. Check the connection, or add it again.'));
    const b = it?.kind === 'block' && e.blocks?.find(b => b.id === it.id); if (b) out.push(...blockInfo(e, b));
    if (it?.kind === 'key' && e.keys[it.i]) { const K = e.keys[it.i]; out.push(h('h3', {}, K.r != null ? 'Recorded take' : 'Mark'), h('p.dim', {}, K.r != null ? 'Recorded in real time. Drag it on the floor to move the whole take.' : `${e.name} arrives here at ${secs(K.t)}. Drag the mark on the floor, or slide it on the timeline.`), h('div.btns', {}, h('button', { onclick: app.remove, disabled: e.keys.length < 2 }, K.r != null ? 'Delete take' : 'Delete mark'))); }
    if (k === 'human' || k === 'creature' && v?.model) {
      out.push(h('h3', {}, 'Moves'));
      if (k === 'human') for (const g in ACTIONS) out.push(h('details', { open: insp['g' + g] ?? /Talk|Do/.test(g), ontoggle: x => insp['g' + g] = x.target.open }, h('summary', { style: 'cursor:pointer;padding:5px 0' }, g), h('div.moves', {}, ACTIONS[g].map(c => h('button', { onclick: () => app.act(c), title: `Perform at ${secs(app.t)}` }, pretty(c))))));
      const own = v?.model?.anims.map(a => a.name).filter(n => k !== 'human' || !/^mixamo/.test(n)) || []; if (own.length && (k !== 'human' || d.mine)) out.push(h('div.moves', {}, own.map(c => h('button', { onclick: () => app.act(c) }, pretty(c)))));
    }
    if (actor(e)) {
      out.push(h('h3', {}, 'Manner'));
      if (k === 'human' || /^(car_|bus|school|ambul|tank)/.test(e.asset)) out.push(check(k === 'human' ? 'Footsteps and moves are heard' : 'Engine is heard', !e.quiet, set((e, x) => { if (x) delete e.quiet; else e.quiet = 1; })));
      if (k === 'human') out.push(row('Carries self', pick(Object.entries(STYLES).map(([k, s]) => [k, s.name]), e.style || 'normal', set((e, x) => e.style = x))), row('Mood', pick(Object.keys(MOODS).map(m => [m, m[0].toUpperCase() + m.slice(1)]), e.mood || 'neutral', set((e, x) => e.mood = x))), h('div.btns', {}, h('button', { onclick: () => app.edit(e => { const b = { id: uid(), type: 'mood', mood: e.mood && e.mood !== 'neutral' ? 'neutral' : 'happy', t: +app.t.toFixed(2), dur: Math.min(3, Math.max(.4, app.doc.dur - app.t)) }; (e.blocks ??= []).push(b); app.item = { kind: 'block', id: b.id }; }, e.id) }, 'Change mood from here')));
      if (k === 'human') out.push(row('Looks at', pick([['', 'Nothing'], ...others(e)], e.look, set((e, x) => e.look = x || null))));
      if (k !== 'vehicle' && !d.fly) out.push(row('Faces', pick([['move', 'Where they go'], ['hold', 'One way'], ...others(e, o => kind(o) !== 'light')], e.face || 'move', set((e, x) => e.face = x))));
      if (k !== 'vehicle') out.push(row('Between marks', pick([['walk', 'Walks'], ['run', 'Runs']], e.pace || 'walk', set((e, x) => e.pace = x))));
      if (k === 'human') { const held = app.doc.ents.filter(o => o.attach?.to === e.id); const hand = (n, bone) => row(n, pick([['', 'Empty'], ...app.doc.ents.filter(o => kind(o) === 'prop' && byId[o.asset].held).map(o => [o.id, o.name]), ...CATALOG.filter(c => c.held).map(c => ['+' + c.id, 'New: ' + c.name])], held.find(o => o.attach.bone === bone)?.id, x => { held.filter(o => o.attach.bone === bone).forEach(o => letGo(o)); if (x) { let o; if (x[0] === '+') { app.sel = null; o = app.add(x.slice(1), { x: 0, y: 0, z: 0 }); app.sel = e.id; } else o = E(x); o.attach = { to: e.id, bone, ...grip(o.asset, bone === 'LeftHand') }; } app.commit(); })); out.push(hand('Right hand', 'RightHand'), hand('Left hand', 'LeftHand')); }
    }
    if (k === 'camera') {
      const K = e.keys, st = v.st; out.push(h('h3', {}, 'Lens and framing'), row('Lens', slide(14, 135, 1, Math.round(st.mm), x => x + ' mm', x => app.preview(e => { const near = e.keys.length > 1 ? e.keys.reduce((a, b) => Math.abs(b.t - app.t) < Math.abs(a.t - app.t) ? b : a) : e.keys[0]; if (e.keys.length === 1) K[0].mm = x; else near.mm = x; }, e.id))),
        row('Keeps on', pick([['', 'Nobody'], ...others(e, o => kind(o) !== 'camera')], e.aim, x => app.edit(e => { if (!x) e.keys.forEach(k => k.q = v.st.q.toArray()); e.aim = x || undefined; }, e.id))));
      if (e.aim) out.push(row('Aims at', slide(0, 1.1, .02, e.aimY ?? .8, x => x > .85 ? 'Face' : x > .6 ? 'Chest' : x > .3 ? 'Waist' : 'Feet', live((e, x) => e.aimY = x))));
      out.push(row('Travels with', pick([['', 'Nobody'], ...others(e, actor)], e.ride, set((e, x) => { e.ride = x || undefined; e.rideT = +app.t.toFixed(2); }))), row('Handheld', slide(0, 3, .1, e.shake || 0, x => x ? x.toFixed(1) : 'Off', live((e, x) => e.shake = x))),
        h('div.btns', {}, h('button.main', { onclick: () => app.cutTo(e.id) }, 'Cut to this now'), h('button', { onclick: () => app.setView('shot') }, 'Look through it')), h('p.dim', { style: 'margin-top:8px' }, 'Look through it, then drag to aim, scroll to move in and out, and use W A S D to travel. Do that at another time to make a move.'));
    }
    if (k === 'light') { const L = e.light ??= {}; out.push(h('h3', {}, 'Light'), row('Colour', h('input', { type: 'color', value: L.color || '#ffffff', oninput: x => live((e, c) => e.light.color = c)(x.target.value), onchange: app.commit })), row('Power', slide(0, 5, .05, L.power ?? 1, x => x.toFixed(1), live((e, x) => e.light.power = x)))); if (byId[e.asset].light !== 'point') out.push(row('Width', slide(6, 70, 1, L.cone ?? 32, x => x + '°', live((e, x) => e.light.cone = x)))); out.push(check('Switched on', L.on !== false, set((e, x) => e.light.on = x))); }
    if (k === 'prop' || k === 'vehicle' || k === 'creature') { out.push(h('h3', {}, 'Look'), row('Colour', h('div.kv', { style: 'margin:0' }, h('input', { type: 'color', value: e.tint || '#8a877d', oninput: x => live((e, c) => e.tint = c)(x.target.value), onchange: app.commit }), e.tint && h('button', { onclick: () => set(e => delete e.tint)() }, 'Original')))); if (d.glow || k === 'vehicle') out.push(check(k === 'vehicle' ? 'Headlights' : 'Lit', e.lamp !== false, set((e, x) => e.lamp = x))); }
    if (k !== 'camera' && k !== 'light') out.push(row('Size', slide(.2, 4, .05, e.scale || 1, x => x.toFixed(2) + '×', live((e, x) => e.scale = x))));
    if (e.attach) out.push(h('p.dim', { style: 'margin-top:8px' }, `Held by ${E(e.attach.to)?.name}. Drag the arrows to adjust the grip.`), h('div.btns', {}, h('button', { onclick: () => { letGo(e); app.commit(); } }, 'Let go')));
    else if (k === 'prop') out.push(row('Fixed to', pick([['', 'Nothing'], ...others(e, actor)], '', x => { const o = V(x), me = V(e.id); if (!o) return; o.root.updateMatrixWorld(true); const q = o.root.quaternion.clone().invert(); app.edit(e => e.attach = { to: x, p: me.root.position.clone().sub(o.root.position).applyQuaternion(q).toArray(), q: q.multiply(me.root.quaternion).toArray() }, e.id); })));
    out.push(h('div.btns', {}, h('button', { onclick: app.duplicate }, 'Duplicate'), !e.attach && h('button', { onclick: app.focus, title: 'F' }, 'Find'), h('button', { onclick: () => { app.item = null; app.remove(); } }, 'Delete')));
    if (e.keys.length > 1) out.push(h('div.btns', {}, h('button', { onclick: () => app.edit(e => { e.keys = [{ ...e.keys[0], t: 0 }]; delete e.keys[0].r; app.item = null; }, e.id) }, 'Clear all movement')));
    insp.replaceChildren(...out); insp.scrollTop = y;
  }
  const letGo = o => { const v = V(o.id); if (v) { const p = v.root.position; o.keys = [{ t: 0, x: p.x, y: 0, z: p.z, yaw: 0 }]; } delete o.attach; };
  function blockInfo(e, b) {
    const L = f => x => app.preview(() => f(x), e.id), name = b.type === 'pose' ? 'Pose' : b.type === 'mood' ? 'Mood' : pretty(b.clip), o = [h('h3', {}, name)];
    if (b.type === 'mood') o.push(row('Mood', pick(Object.keys(MOODS).map(m => [m, m]), b.mood, x => app.edit(() => b.mood = x, e.id))));
    o.push(row('Starts', slide(0, app.doc.dur, .05, b.t, secs, L(x => b.t = x))), row('Lasts', slide(.2, app.doc.dur, .05, b.dur, secs, L(x => b.dur = x))));
    if (b.type === 'act') o.push(row('Speed', slide(.25, 2.5, .05, b.speed || 1, x => x.toFixed(2) + '×', L(x => b.speed = x))), check('Whole body', b.full ?? !/Talk|Wave|Point|Phone|Text|Thumbs|Laugh|Cry|Clap|Cheer|aim|Look/.test(b.clip), x => app.edit(() => b.full = x, e.id)));
    o.push(check('Hold at the end', !!b.end, x => app.edit(() => b.end = x ? 1 : undefined, e.id)), h('div.btns', {}, h('button', { onclick: () => app.taste(b.t, Math.min(b.dur, 6)) }, 'Play it'), h('button', { onclick: app.remove }, 'Delete')));
    const S = b.type === 'act' && SUGGEST.find(([re]) => re.test(b.clip))?.[1]; if (S) o.push(h('h3', {}, 'Give it a sound'), h('div.moves', {}, S.map(k => h('button', { onclick: () => app.addSound(takes(k)[0].id, { t: b.t, on: e.id }), title: 'Adds it here. You can swap the take afterwards.' }, takes(k)[0].name.replace(/ \d+$/, ''))))); return o;
  }
  function soundInfo(s) {
    const D = app.doc, R = SND[s.snd], live = f => x => { f(x); app.ear.touch(); }, set = f => x => { f(x); app.commit(); }, T = R ? takes(R.k) : [], who = D.ents.filter(o => kind(o) !== 'camera' && kind(o) !== 'light' && (!o.set || o.id === s.on)); if (R) load(s.snd);
    return [h('div.who', {}, R && hearB(s.snd), h('b', { style: 'font-size:16px;font-weight:600' }, nameOf(s.snd))), R ? h('p.dim', { style: 'margin-top:8px' }, from(R)) : h('p.dim', { style: 'margin-top:8px' }, 'This was one of your own sounds, and it is not in this browser. Add it again under Mine.'),
      T.length > 1 && row('Take', pick(T.map(x => [x.id, `${x.name.match(/\d+$/)}. ${x.title}`]), s.snd, set(x => { const full = Math.abs(s.dur - R.dur) < .05 || s.dur > SND[x].dur; s.snd = x; if (!s.loop && full) s.dur = Math.min(SND[x].dur, D.dur - s.t); }))),
      row('Comes from', pick([['', 'Everywhere'], ...(s.at ? [['at', 'A spot on the floor']] : []), ...who.map(o => [o.id, o.name])], s.on || (s.at ? 'at' : ''), set(x => { if (x === 'at') { delete s.on; return; } delete s.at; if (x) s.on = x; else delete s.on; }))),
      row('Volume', slide(0, 2, .05, s.vol ?? 1, x => Math.round(x * 100) + '%', live(x => s.vol = x))),
      row('Starts', slide(0, D.dur, .05, s.t, secs, live(x => s.t = Math.min(x, D.dur - .1)))), row('Lasts', slide(.1, D.dur, .05, s.dur, secs, live(x => s.dur = Math.min(x, D.dur - s.t)))),
      row('Fades in', slide(0, 5, .1, s.fin ?? (s.loop ? .4 : 0), secs, live(x => s.fin = x))), row('Fades out', slide(0, 5, .1, s.fout ?? (s.loop ? .4 : 0), secs, live(x => s.fout = x))),
      check('Repeats until it ends', !!s.loop, set(x => { if (x) s.loop = 1; else { delete s.loop; if (R) s.dur = Math.min(s.dur, R.dur); } })),
      h('div.btns', {}, h('button.main', { onclick: () => app.taste(Math.max(0, s.t - .6), Math.min(s.dur + .9, 7)) }, 'Play it in the scene')), h('div.btns', {}, h('button', { onclick: app.duplicate }, 'Again after'), h('button', { onclick: app.remove }, 'Delete')),
      !s.on && !s.at && h('p.dim', { style: 'margin-top:10px' }, 'It sounds the same from every camera. Choose who it comes from and it gets quieter with distance and moves left and right with the shot.')].filter(Boolean);
  }
  function sceneInfo() {
    const D = app.doc, N = D.env, env = f => x => { f(x); app.stage().world.set(N); }, T = TIMES[N.time] || TIMES.day;
    return [h('h3', { style: 'margin-top:2px' }, 'The scene'), row('Time of day', pick(Object.entries(TIMES).map(([k, t]) => [k, t.name]), N.time, x => { N.time = x; delete N.sunEl; delete N.sunAz; if (D.sounds?.some(s => s.set)) setAmbience(D); app.commit(); })), row('Ground', pick(Object.entries(GROUNDS).map(([k, t]) => [k, t.name]), N.ground, x => { N.ground = x; app.commit(); })),
      row('Haze', slide(0, 1, .02, N.fog ?? .3, x => Math.round(x * 100) + '%', env(x => N.fog = x))), row('Exposure', slide(.4, 2, .05, N.exposure ?? 1, x => x.toFixed(2), env(x => N.exposure = x))), row('Sun height', slide(2, 88, 1, N.sunEl ?? T.el, x => x + '°', env(x => N.sunEl = x))), row('Sun direction', slide(-180, 180, 2, N.sunAz ?? T.az, x => x + '°', env(x => N.sunAz = x))), row('Sunlight', slide(0, 2, .05, N.sun ?? 1, x => x.toFixed(2), env(x => N.sun = x))),
      row('Length', h('input', { type: 'number', min: 1, max: 180, step: 1, value: D.dur, onchange: e => { const was = D.dur; D.dur = clamp(+e.target.value || 12, 1, 180); fitSounds(D, was); D.cuts = D.cuts.filter(c => c.t < D.dur); app.t = Math.min(app.t, D.dur); app.commit(); } })), row('Picture', pick([['16:9', '16:9 wide'], ['2.39:1', '2.39:1 cinema'], ['4:3', '4:3'], ['1:1', '1:1 square'], ['9:16', '9:16 vertical']], D.aspect, x => { D.aspect = x; app.commit(); })),
      h('h3', {}, 'Sounds that happen by themselves'), ...[['steps', 'Footsteps, by the ground they walk on'], ['moves', 'Swings, hits, shots, falls and doors'], ['engines', 'Engines']].map(([k, n]) => check(n, D.mix?.[k] !== false, x => { (D.mix ??= {})[k] = x; app.commit(); })), h('div.btns', {}, h('button', { onclick: () => { cat = 'Sounds'; q = search.value = ''; fill(); ui.tab('lib'); } }, 'Add a sound')),
      h('h3', {}, 'How to direct'), h('p.dim', {}, 'Drag someone across the floor. They walk, or run if you go far. Move the playhead and drag again, and they will act out the difference. Turn on “Act it out” to record exactly what you do.'),
      h('h3', {}, 'Keys'), h('div.keys', {}, ...[['Space', 'Play or stop'], ['W A S D', 'Drive whoever is selected'], ['Shift', 'Run'], ['J', 'Jump'], ['R', 'Act it out'], ['C', 'Stage or camera'], ['M', 'Sound on or off'], ['Alt drag', 'Place without walking'], ['F', 'Find the selected'], ['Delete', 'Remove'], ['Ctrl Z', 'Undo']].flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)]))];
  }

  // ---- timeline ----
  const tl = $('#tl'), tp = h('div', { id: 'tp' }), tk = h('div', { id: 'tk' }), inn = h('div.in'), ph = h('div', { id: 'ph' }), clock = h('span', { id: 'clock' }), playB = h('button.ico', { title: 'Play (Space)', 'aria-label': 'Play', onclick: () => app.play(!app.playing) }), loopB = h('button.ico', { title: 'Loop', 'aria-label': 'Loop', onclick: () => { app.loop = !app.loop; ui.transport(); } }, svg(IC.loop)), recB = h('button', { id: 'b-rec', title: 'Record what you do in real time (R)', onclick: () => { if (app.rec) app.play(false); else app.armed = !app.armed; ui.transport(); } }, h('i'), h('span', {}, 'Act it out'));
  const pace = h('div.kv', { style: 'margin:0;gap:3px' }, [['auto', 'Auto'], ['walk', 'Walk'], ['run', 'Run']].map(([k, n]) => h('button', { 'data-k': k, onclick: () => { app.pace = k; ui.transport(); }, title: k === 'auto' ? 'Walks when you go slow, runs when you go far' : `Always ${k}s when dragged` }, n)));
  const volI = h('input', { type: 'range', min: 0, max: 1, step: .02, value: app.ear.level, 'aria-label': 'Volume', title: 'How loud you hear it. The film keeps its own level.', oninput: e => { app.ear.volume(+e.target.value, false); speaker(); } }), muteB = h('button.ico', { title: 'Sound on or off (M)', 'aria-label': 'Sound on or off', onclick: () => { app.ear.volume(app.ear.level, !app.ear.muted); speaker(); } }), speaker = () => { muteB.replaceChildren(svg(app.ear.muted || !app.ear.level ? IC.mute : IC.ear)); muteB.setAttribute('aria-pressed', app.ear.muted); }; app.mute = () => muteB.click(); speaker();
  let pps = 0; const fitPps = () => Math.max(8, (tk.clientWidth - NW() - 16) / app.doc.dur), NW = () => innerWidth <= 820 ? 104 : 150, zoom = k => { pps = clamp((pps || fitPps()) * k, fitPps(), 300); if (pps <= fitPps() * 1.02) pps = 0; timeline(); };
  tp.append(h('button.ico', { title: 'To the start (Home)', 'aria-label': 'To the start', onclick: () => app.seek(0) }, svg(IC.start)), playB, loopB, clock, recB, pace, h('span.grow'), h('div.vol', {}, muteB, volI), h('button.ico', { title: 'Zoom out', 'aria-label': 'Zoom out', onclick: () => zoom(1 / 1.5) }, svg(IC.minus)), h('button.ico', { title: 'Zoom in', 'aria-label': 'Zoom in', onclick: () => zoom(1.5) }, svg(IC.plus))); tl.append(tp, tk); tk.append(inn);
  let S = 40; const X = t => t * S + 8, drag = (el, start, mv, done) => { el.addEventListener('pointerdown', e => { if (e.button) return; e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId); const x0 = e.clientX; let moved = false; start?.(e); const m = v => { if (Math.abs(v.clientX - x0) > 3) moved = true; if (moved) mv((v.clientX - x0) / S, v); }, u = () => { el.removeEventListener('pointermove', m); el.removeEventListener('pointerup', u); el.removeEventListener('pointercancel', u); done?.(moved); }; el.addEventListener('pointermove', m); el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); }); return el; };
  const snapT = t => { t = clamp(t, 0, app.doc.dur); return Math.abs(t - app.t) * S < 6 ? app.t : Math.round(t * 20) / 20; };
  const rowOf = new Map(); let seen = null;
  function timeline() {
    const D = app.doc, w = Math.max(tk.clientWidth - NW(), D.dur * (S = pps || fitPps()) + 16), sx = tk.scrollLeft, sy = tk.scrollTop; if (tk.clientWidth < 20) return; const rows = [];
    const c = h('canvas', { width: w * 2, height: 48, style: `width:${w}px;height:24px` }), g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = '#b9b6ab'; g.strokeStyle = '#6d6b63'; g.font = '500 12px "Barlow Semi Condensed",sans-serif'; const stp = [.5, 1, 2, 5, 10, 20, 30].find(s => s * S > 46) || 60; g.beginPath(); for (let t = 0; t <= D.dur + .001; t += stp / 5) { const big = Math.abs(t / stp - Math.round(t / stp)) < .01; g.moveTo(X(t), big ? 14 : 19); g.lineTo(X(t), 24); if (big) g.fillText(+t.toFixed(1) + (stp < 1 ? '' : ' s'), X(t) + 3, 13); } g.stroke();
    const scrub = e => { app.playing && !app.rec && app.play(false); const r = c.getBoundingClientRect(); app.seek((e.clientX - r.left - 8) / S); }; c.onpointerdown = e => { c.setPointerCapture(e.pointerId); if (!app.rec) scrub(e); }; c.onpointermove = e => { if (e.buttons && !app.rec) scrub(e); };
    rows.push(h('div.rl', { style: `width:${w + NW()}px` }, h('div.nm'), c));
    const cutL = h('div.lane', { style: `width:${w}px` }); D.cuts.forEach((k, i) => { const cam = E(k.cam), end = D.cuts[i + 1]?.t ?? D.dur, t0 = k.t; const b = h('button.bl.cut' + (app.item?.id === k.id ? '.on' : ''), { style: `left:${X(k.t)}px;width:${Math.max(6, (end - k.t) * S - 2)}px`, title: `${cam?.name}: from ${secs(k.t)}` }, cam?.name || '?'); drag(b, () => { }, dx => { if (!i) return; k.t = clamp(snapT(t0 + dx), D.cuts[i - 1].t + .2, end - .2); b.style.left = X(k.t) + 'px'; b.style.width = (end - k.t) * S - 2 + 'px'; }, m => { if (m) app.commit(); else { app.select(k.cam, { kind: 'cut', id: k.id }); app.play(false); if (app.t < k.t || app.t >= end) app.seek(k.t + .001); } }); cutL.append(b); });
    rows.push(h('div.tr', {}, h('div.nm', { onclick: () => { cat = 'Cameras'; q = ''; fill(); ui.tab('lib'); }, title: 'Add a shot' }, svg(IC.cam, 16), h('span', {}, D.cuts.length ? 'Shots' : 'Add a shot')), cutL));
    const L = D.ents.filter(e => e.id === app.sel || !e.set && (actor(e) || e.keys.length > 1 || e.blocks?.length)); L.sort((a, b) => (kind(a) === 'camera') - (kind(b) === 'camera'));
    for (const e of L) {
      const col = e.color || '#8a877d', lane = h('div.lane', { style: `width:${w}px` }), K = e.keys;
      for (let i = 0; i < K.length - 1;) { let j = i + 1; const take = K[i].r != null && K[j].r === K[i].r; if (take) while (j < K.length - 1 && K[j + 1].r === K[i].r) j++; const moves = take || Math.hypot(K[j].x - K[i].x, K[j].z - K[i].z) > .03; let t0 = K[i].t; if (moves && !take && V(e.id)?.bake) { const p = app.stage().prof(V(e.id)); if (p.nat) t0 = Math.max(t0, K[j].t - (Math.hypot(K[j].x - K[i].x, K[j].z - K[i].z) / p.nat + .45)); } if (moves) lane.append(h('div.go' + (take ? '.tk' : ''), { style: `left:${X(t0)}px;width:${(K[j].t - t0) * S}px` })); i = j; }
      K.forEach((k, i) => { if (k.r != null && K[i - 1]?.r === k.r || K.length === 1 && k.t === 0 && !actor(e) && kind(e) !== 'camera') return; const t0 = k.t, own = k.r != null ? K.filter(x => x.r === k.r) : [k], T = own.map(x => x.t), prev = K[K.indexOf(own[0]) - 1], next = K[K.indexOf(own[own.length - 1]) + 1], m = h('button.mk' + (app.sel === e.id && app.item?.kind === 'key' && app.item.i === i ? '.on' : ''), { style: `left:${X(k.t)}px`, title: `${e.name} at ${secs(k.t)}`, 'aria-label': `${e.name} at ${secs(k.t)}` }); drag(m, null, dx => { if (!i) return; const dt = clamp(snapT(t0 + dx) - t0, (prev?.t ?? 0) + .1 - T[0], (next ? next.t - .1 : D.dur) - T[T.length - 1]); own.forEach((x, n) => x.t = T[n] + dt); m.style.left = X(k.t) + 'px'; const v = V(e.id); if (v) app.stage().bakeOne(v); }, mv => { if (mv) app.commit(); else { app.play(false); app.seek(k.t); app.select(e.id, { kind: 'key', i }); } }); lane.append(m); });
      for (const b of e.blocks || []) { const n = b.type === 'pose' ? 'Pose' : b.type === 'mood' ? b.mood : pretty(b.clip), el = h('button.bl' + (app.item?.id === b.id ? '.on' : ''), { style: `left:${X(b.t)}px;width:${Math.max(8, b.dur * S)}px`, title: `${n}, ${secs(b.dur)}` }, n), grip = h('i'); let t0, d0; const paint = () => { el.style.left = X(b.t) + 'px'; el.style.width = Math.max(8, b.dur * S) + 'px'; };
        drag(el, () => { t0 = b.t; }, dx => { b.t = clamp(snapT(t0 + dx), 0, D.dur - .2); paint(); }, mv => { if (mv) app.commit(); else { app.select(e.id, { kind: 'block', id: b.id }); if (!app.playing) app.seek(clamp(app.t, b.t, b.t + b.dur)); } }); drag(grip, () => { d0 = b.dur; }, dx => { b.dur = clamp(snapT(b.t + d0 + dx) - b.t, .2, D.dur - b.t); paint(); }, mv => mv && app.commit()); el.append(grip); lane.append(el); }
      rows.push(h('div.tr' + (e.id === app.sel ? '.sel' : ''), { style: `--c:${col}` }, h('div.nm', { onclick: () => app.select(e.id) }, h('i.chip', { style: `background:${col}` }), h('span', {}, e.name)), lane));
    }
    const Z = [...(D.sounds || [])].sort((a, b) => !!a.set - !!b.set || a.t - b.t), ends = []; Z.forEach(s => { let r = ends.findIndex(x => x <= s.t + .001); if (r < 0) r = ends.length; ends[r] = s.t + s.dur; rowOf.set(s.id, r); });
    for (let r = 0; r < Math.max(1, ends.length); r++) {
      const lane = h('div.lane', { style: `width:${w}px` });
      for (const s of Z) {
        if (rowOf.get(s.id) !== r) continue; const o = s.on && E(s.on), wide = () => Math.max(8, s.dur * S - 1), wave = h('canvas'), n = nameOf(s.snd) + (o ? ` · ${o.name}` : ''), el = h('button.bl.sd' + (app.item?.id === s.id ? '.on' : ''), { style: `--c:${o?.color || '#7fa79b'};left:${X(s.t)}px;width:${wide()}px`, title: `${n}, ${secs(s.dur)}` }, wave, h('span', {}, n)), grip = h('i'); let t0, d0; const paint = () => { el.style.left = X(s.t) + 'px'; el.style.width = wide() + 'px'; app.ear.touch(); };
        const draw = () => { const p = peaks(s.snd, 240); if (!p || !el.isConnected && el.parentNode !== lane) return; const W = Math.min(1600, Math.round(wide())), len = SND[s.snd].dur; wave.width = W; wave.height = 23; const g = wave.getContext('2d'); g.fillStyle = app.item?.id === s.id ? '#0000002e' : '#ffffff45'; const top = Math.max(.02, ...p); for (let x = 0; x < W; x += 2) { let q = x / S; if (s.loop) q %= len; else if (q > len) break; const a = p[Math.min(239, Math.floor(q / len * 240))] / top * 20; g.fillRect(x, 11.5 - a / 2, 1.4, Math.max(1, a)); } }; if (peaks(s.snd, 240)) draw(); else if (SND[s.snd]) load(s.snd).then(draw);
        drag(el, () => { t0 = s.t; }, dx => { s.t = clamp(snapT(t0 + dx), 0, Math.max(0, D.dur - .1)); paint(); }, mv => { if (mv) { s.dur = Math.min(s.dur, D.dur - s.t); app.commit(); } else { app.select(null, { kind: 'sound', id: s.id }); } });
        drag(grip, () => { d0 = s.dur; }, dx => { const top = s.loop || !SND[s.snd] ? D.dur - s.t : Math.min(D.dur - s.t, SND[s.snd].dur); s.dur = clamp(snapT(s.t + d0 + dx) - s.t, .1, Math.max(.1, top)); paint(); }, mv => mv && app.commit()); el.append(grip); lane.append(el);
      }
      rows.push(h('div.tr', {}, h('div.nm', { onclick: () => { cat = 'Sounds'; q = search.value = ''; fill(); ui.tab('lib'); }, title: 'Add a sound' }, r ? null : svg(IC.ear, 16), h('span', {}, r ? '' : Z.length ? 'Sound' : 'Add a sound')), lane));
    }
    inn.replaceChildren(...rows, ph); inn.style.width = w + NW() + 'px'; tk.scrollLeft = sx; tk.scrollTop = sy; if (app.item?.kind === 'sound' && app.item.id !== seen) { seen = app.item.id; const b = inn.querySelector('.sd.on')?.closest('.tr'); if (b) { const y = b.offsetTop; if (y + 30 > tk.scrollTop + tk.clientHeight || y < tk.scrollTop + 24) tk.scrollTop = y - tk.clientHeight / 2; } }
  }

  // ---- keep it current ----
  const HINT = () => { if (app.rec) return `Recording ${app.rec.n}`; if (app.hudMsg) return app.hudMsg; const p = [...app.puppets.values()].find(p => p.held); if (p && !p.cam) { const e = E(p.id), v = p.sim?.s.v ?? 0, m = p.sim?.m; if (p.sim && actor(e)) return p.p.air ? `${e.name} is off the ground` : v < .15 ? `${e.name}: let go to mark this spot at ${app.t.toFixed(1)} s` : `${e.name} ${p.sim.kind === 'walk' ? v > (m.walkV + m.runV) / 2 ? 'runs' : 'walks' : 'moves'}, ${v.toFixed(1)} m/s`; } if (app.armed) return app.view === 'shot' ? 'Ready: move the camera and it records' : 'Ready: drag someone, or drive them with W A S D, and it records'; if (app.tool === 'pose' && app.view === 'stage') return sel() && /human|creature/.test(kind(sel())) ? 'Pull a hand, foot or the hips. Click a small dot to turn that joint.' : 'Click a character to pose them'; if (app.view === 'shot' && !app.lensId()) return 'No camera yet. Pick a shot under Cameras.'; return ''; };
  let hud = null, shown = '', tm = '';
  const ui = {
    refresh() { pend = 1; },
    now() { $('#title').value = app.doc.title; $('#b-undo').disabled = !app.undo.length; $('#b-redo').disabled = !app.redo.length; tb.forEach(b => b.classList.toggle('on', b.dataset.k === app.tool)); vb.forEach(b => b.classList.toggle('on', b.dataset.k === app.view)); $('#tools').style.display = app.view === 'shot' ? 'none' : ''; inspect(); timeline(); },
    transport() { playB.replaceChildren(svg(app.playing ? IC.pause : IC.play)); playB.setAttribute('aria-label', app.playing ? 'Stop' : 'Play'); loopB.classList.toggle('on', app.loop); recB.classList.toggle('on', app.armed || !!app.rec); recB.lastChild.textContent = app.rec ? 'Stop' : app.armed ? 'Armed' : 'Act it out'; [...pace.children].forEach(b => b.classList.toggle('on', b.dataset.k === app.pace)); },
    tick() {
      if (pend) { pend = 0; ui.now(); } hud ??= $('#hud'); const m = HINT(); if (m !== shown) { shown = m; hud.textContent = m; hud.classList.toggle('rec', !!app.rec); }
      const c = `${Math.floor(app.t / 60)}:${(app.t % 60).toFixed(2).padStart(5, '0')}`; if (c !== tm) { tm = c; clock.textContent = c; const x = NW() + X(app.t); ph.style.left = x + 'px'; if (app.playing && pps && (x - tk.scrollLeft > tk.clientWidth - 30 || x < tk.scrollLeft + NW())) tk.scrollLeft = x - NW() - 40; }
    },
    size() { timeline(); tm = ''; }, tab(p) { document.body.dataset.p = p; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p)); if (p === 'tl') timeline(); }, fill,
  }; let pend = 1;
  fill(); ui.tab('lib'); ui.transport(); return ui;
}
