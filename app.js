// Generated from the local dashboard. Do not edit.
let testsOpen = false;  // Test projects start collapsed.
let data, view = 'list', filter = '', query = '', dirty = false, shown = location.hash;
const main = document.getElementById('main');
// Builds an element. Text is always inserted as text, never as HTML.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined));
  return node;
}
const say = text => document.getElementById('message').textContent = text;
const testChip = p => p.test ? chip('test') : null;
const count = (p, dir) => p.files.filter(f => f.Direction === dir).length;
const today = () => new Date().toLocaleDateString('en-CA');
const late = p => p.due && p.due < today() && p.stage !== 'closed';
const chip = (text, kind = text) => el('span', {className: 'chip ' + kind, textContent: text});

// The hosted viewer (window.CLOUD, built by cloud/build_site.py) reads the same things from Drive.
const getJSON = async path => window.CLOUD ? CLOUD.json(path) : (await fetch(path)).json();
async function load() {
  data = await getJSON('/api/projects');
  if (data.broken.length) say('Could not read: ' + data.broken.join('; '));
  render();
}
async function post(url, body) {
  const reply = await fetch(url, {method: 'POST', headers: {'X-Dashboard': '1'}, body: JSON.stringify(body)});
  const result = await reply.json();
  if (!reply.ok) { say(result.error); return false; }
  dirty = false;
  say('Saved');
  await load();
  return true;
}
function select(options, value, onchange) {
  const node = el('select', {onchange}, options.map(o => el('option', {value: o, textContent: o || 'All stages'})));
  node.value = value;
  return node;
}

function matching() {
  const q = query.toLowerCase();
  return data.projects
    .filter(p => (!filter || p.stage === filter) &&
      [p.code, p.customer, p.title, p.next_action].join(' ').toLowerCase().includes(q))
    .sort((a, b) => late(b) - late(a) ||
      data.priorities.indexOf(a.priority) - data.priorities.indexOf(b.priority) ||
      data.stages.indexOf(a.stage) - data.stages.indexOf(b.stage) || a.code.localeCompare(b.code));
}
function results(test) {
  const found = matching().filter(p => !!p.test === test);
  if (view === 'board') {
    return el('div', {className: 'board'}, data.stages.map(stage => el('div', {className: 'column'},
      el('h3', {textContent: `${stage} (${found.filter(p => p.stage === stage).length})`}),
      found.filter(p => p.stage === stage).map(p => el('a', {className: 'card', href: '#/' + p.code},
        el('b', {textContent: p.code}), ' ', testChip(p), ' ', p.priority === 'high' ? chip('high') : null,
        el('div', {className: 'mute', textContent: p.title}),
        el('div', {textContent: p.next_action}))))));
  }
  const head = ['Project', 'Stage', 'Priority', 'Next action', 'Due', 'Input', 'Delivered'];
  return el('div', {className: 'panel'}, el('table', {},
    el('thead', {}, el('tr', {}, head.map(h => el('th', {textContent: h})))),
    el('tbody', {}, found.map(p => el('tr', {className: 'link', onclick: () => location.hash = '/' + p.code},
      el('td', {}, el('a', {href: '#/' + p.code}, el('b', {textContent: p.code})), ' ', testChip(p),
        el('div', {className: 'mute', textContent: `${p.customer} · ${p.title}`})),
      el('td', {}, chip(p.stage)),
      el('td', {}, chip(p.priority)),
      el('td', {textContent: p.next_action}),
      el('td', {className: late(p) ? 'late' : '', textContent: p.due || '—'}),
      el('td', {textContent: count(p, 'input')}),
      el('td', {textContent: count(p, 'output')}))))),
    found.length ? null : el('p', {textContent: 'No projects match.'}));
}
// Test projects: their own section at the bottom, with their own review queue.
function testSection() {
  const count = data.projects.filter(p => p.test).length;
  if (!count) return el('div');
  return el('details', {open: testsOpen, ontoggle: e => testsOpen = e.target.open},
    el('summary', {textContent: `Test projects (${count}), simulated`}), reviewQueue(true), results(true));
}
function home() {
  let body = results(false), tests = testSection();
  const refresh = () => {
    const next = results(false), nextTests = testSection();
    body.replaceWith(next); tests.replaceWith(nextTests); body = next; tests = nextTests;
  };
  const real = data.projects.filter(p => !p.test);  // Tiles count real work only.
  const tile = (label, number, stage) => el('button', {className: 'tile' + (filter === stage ? ' on' : ''),
    onclick: () => { filter = stage; render(); }}, el('b', {textContent: number}), label);
  return [
    data.projects.every(p => p.limited) ? null : el('div', {className: 'tiles'}, tile('All projects', real.length, ''),
      data.stages.map(s => tile(s, real.filter(p => p.stage === s).length, s))),
    el('div', {className: 'tools'},
      el('input', {type: 'search', placeholder: 'Search projects', value: query, ariaLabel: 'Search projects',
        oninput: e => { query = e.target.value; refresh(); }}),
      select(['list', 'board'], view, e => { view = e.target.value; render(); }),
      data.readonly ? chip('view only') : el('button', {className: 'primary', textContent: 'New project', onclick: newProject})),
    reviewQueue(false) || '', body, tests];
}
function newProject() {
  const field = (name, label) => el('label', {}, label, el('input', {name, required: true}));
  const form = el('form', {className: 'form'}, field('code', 'Code (for example P297)'),
    field('customer', 'Customer'), field('title', 'Title'),
    el('button', {className: 'primary', textContent: 'Create'}),
    el('button', {type: 'button', textContent: 'Cancel', onclick: () => box.remove()}));
  const box = el('dialog', {}, el('h3', {textContent: 'New project'}), form);
  form.onsubmit = async e => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (await post('/api/projects', values)) { box.remove(); location.hash = '/' + values.code.trim().toUpperCase(); }
  };
  document.body.append(box);
  box.showModal();
}

const TYPES = {dwg: 'Drawings', dxf: 'Drawings', csv: 'Sheets', md: 'Documents', pdf: 'Documents', jpg: 'Images', jpeg: 'Images', png: 'Images', xls: 'Sheets', xlsx: 'Sheets', zip: 'Archives'};
const fileName = f => f.path.split('/').pop();
const ext = f => fileName(f).split('.').pop().toLowerCase();
const size = bytes => bytes ? Math.ceil(bytes / 1024) + ' KB' : '';
const url = (route, p, f) => `/${route}?p=${encodeURIComponent(p.code + '/' + f.path)}`;
// The address to load a file from: on the hosted viewer it is fetched from Drive first.
const link = async (route, p, f) => window.CLOUD ? CLOUD.link(route, p.code + '/' + f.path) : url(route, p, f);
let side = 'input', kind = 'All', editing = false;

function thumbnail(p, f) {
  const label = () => el('span', {className: 'badge', textContent: ext(f).toUpperCase()});
  const type = TYPES[ext(f)];
  if (!f.exists || (type !== 'Images' && ext(f) !== 'dwg')) return label();
  const img = el('img', {loading: 'lazy', alt: ''});
  img.onerror = () => img.replaceWith(label());
  link(ext(f) === 'dwg' ? 'thumb' : 'file', p, f).then(src => img.src = src, () => img.replaceWith(label()));
  return img;
}
const onPhone = () => matchMedia('(pointer: coarse)').matches || innerWidth < 700;
// Desktop browsers show a PDF inside a page. Phone browsers do not, so pdf.js draws its pages there.
async function show_pdf(body, src, title) {
  if (!onPhone()) return body.replaceChildren(el('iframe', {src, title}));
  body.replaceChildren(el('p', {textContent: 'Loading…'}));
  try {
    const at = window.CLOUD ? new URL('pdfjs/', document.baseURI).href : '/pdfjs/';
    const lib = await import(at + 'legacy/build/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = at + 'legacy/build/pdf.worker.min.mjs';
    const task = lib.getDocument({url: src, standardFontDataUrl: at + 'standard_fonts/', cMapUrl: at + 'cmaps/',
      cMapPacked: true, wasmUrl: at + 'wasm/', iccUrl: at + 'iccs/'});
    const doc = await task.promise;
    body.closest('dialog').addEventListener('close', () => task.destroy());
    // Only pages near the screen are drawn: a phone runs out of memory holding a long document.
    const watch = new IntersectionObserver(entries => entries.forEach(async ({target, isIntersecting}) => {
      if (!isIntersecting) { target.drawn = false; target.width = target.height = 0; return; }
      if (target.drawn) return;
      target.drawn = true;
      const page = await doc.getPage(target.number), flat = page.getViewport({scale: 1});
      const wide = Math.min(body.clientWidth * devicePixelRatio * 2, Math.sqrt(6e6 * flat.width / flat.height));
      const viewport = page.getViewport({scale: wide / flat.width});
      target.width = viewport.width; target.height = viewport.height;
      target.style.aspectRatio = `${flat.width} / ${flat.height}`;
      await page.render({canvas: target, viewport}).promise.catch(() => {});
    }), {root: body, rootMargin: '100% 0px'});
    const first = (await doc.getPage(1)).getViewport({scale: 1});
    const pages = Array.from({length: doc.numPages}, (_, i) => {
      const canvas = el('canvas', {className: 'page', width: 0, height: 0});
      canvas.number = i + 1;
      canvas.style.aspectRatio = `${first.width} / ${first.height}`;
      return canvas;
    });
    body.replaceChildren(...pages);
    pages.forEach(c => watch.observe(c));
  } catch (error) {
    console.error(error);
    body.replaceChildren(el('p', {textContent: 'This PDF could not be shown here. Use Download.'}));
  }
}
// A drawing picture that zooms (wheel, pinch) and pans (drag). Resizing it, not scaling it, keeps lines sharp.
function zoomable(img) {
  const box = el('div', {className: 'zoom'}, img), held = new Map();
  let fit = 0, scale = 1, x = 0, y = 0;
  const place = () => { img.style.width = fit * scale + 'px'; img.style.transform = `translate(${x}px,${y}px)`; };
  const whole = () => {
    const {clientWidth: w, clientHeight: h} = box, shape = img.naturalHeight / img.naturalWidth;
    fit = Math.min(w, h / shape); scale = 1; x = (w - fit) / 2; y = (h - fit * shape) / 2; place();
  };
  const zoom = (by, cx, cy) => {
    const next = Math.min(40, Math.max(0.8, scale * by)), k = next / scale;
    x = cx - (cx - x) * k; y = cy - (cy - y) * k; scale = next; place();
  };
  const local = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const middle = () => {
    const all = [...held.values()], cx = all.reduce((t, q) => t + q[0], 0) / all.length, cy = all.reduce((t, q) => t + q[1], 0) / all.length;
    return [cx, cy, all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0];
  };
  img.onload = whole;
  box.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), ...local(e)); };
  box.ondblclick = whole;
  box.onpointerdown = e => { box.setPointerCapture(e.pointerId); held.set(e.pointerId, local(e)); };
  box.onpointermove = e => {
    if (!held.has(e.pointerId)) return;
    const [ax, ay, apart] = middle();
    held.set(e.pointerId, local(e));
    const [bx, by, now] = middle();
    x += bx - ax; y += by - ay;
    if (apart && now) zoom(now / apart, bx, by); else place();
  };
  box.onpointerup = box.onpointercancel = e => held.delete(e.pointerId);
  return box;
}
// Marking a file for the customer is the same as sending it, so it is asked for by name. It goes out on publishing.
function releaseButton(p, f) {
  const button = el('button', {onclick: async () => {
    const on = !f.released;
    const by = on ? prompt(`Let ${p.customer} see "${fileName(f)}" after the next publish. Your name:`, localStorage.getItem('reviewer') || '') : '';
    if (on && !by?.trim()) return;
    if (by) localStorage.setItem('reviewer', by);
    if (await sendJSON('/api/release/' + p.code, {path: f.path, by: by || '', on}, on ? 'Marked for the customer. Publish to send it' : 'Taken back. Publish to remove it')) {
      f.released = on; label(); render();
    }
  }});
  const label = () => button.textContent = f.released ? 'Shared with customer ✓' : 'Share with customer';
  label();
  return button;
}
async function view_file(p, f) {
  const body = el('div', {className: 'viewbody'}, el('p', {textContent: 'Loading…'}));
  const drawing = ['dwg', 'dxf'].includes(ext(f));
  const download = el('a', {download: fileName(f), textContent: 'Download'});
  link('file', p, f).then(href => download.href = href, () => download.remove());
  const box = el('dialog', {className: 'viewer', onclose: () => box.remove()},
    el('div', {className: 'viewhead'}, el('b', {textContent: fileName(f)}),
      el('span', {className: 'mute', textContent: `${f['Email date']} · ${size(f.Bytes)}`}),
      download,
      data.readonly ? null : releaseButton(p, f),
      drawing ? el('button', {textContent: 'PDF', onclick: async () => show_pdf(body, await link('pdf', p, f), fileName(f))}) : null,
      el('button', {textContent: 'Close', onclick: () => box.close()})), body);
  document.body.append(box);
  box.showModal();
  const type = TYPES[ext(f)];
  // Phones cannot run the CAD viewer (and the hosted copy has none), so a drawing is shown as a picture.
  if ((onPhone() || window.CLOUD) && drawing) {
    const img = el('img', {alt: fileName(f), draggable: false});
    img.onerror = () => body.replaceChildren(el('p', {textContent: 'This drawing could not be shown. Download it and open it in CAD.'}));
    body.replaceChildren(zoomable(img), el('p', {className: 'mute', textContent: 'Scroll or pinch to zoom, drag to move, double-click to fit. A reading copy: check dimensions in CAD.'}));
    img.src = await link('svg', p, f).catch(() => 'data:,');
    return;
  }
  if (ext(f) === 'pdf') return show_pdf(body, await link('file', p, f), fileName(f));
  if (type === 'Images') return body.replaceChildren(el('img', {src: await link('file', p, f), alt: fileName(f)}));
  if (['csv', 'md', 'txt', 'json', 'yaml', 'yml', 'py', 'log', 'gitkeep'].includes(ext(f))) {
    const text = await (await fetch(await link('file', p, f))).text();
    return body.replaceChildren(el('pre', {textContent: text.replace(/^\uFEFF/, '')}));
  }
  if (['dwg', 'dxf'].includes(ext(f)) && data.viewer) {
    return body.replaceChildren(el('iframe', {src: '/viewer/?p=' + encodeURIComponent(p.code + '/' + f.path), title: fileName(f)}));
  }
  if (ext(f) === 'dwg') {
    const img = el('img', {className: 'drawing', src: url('thumb', p, f), alt: fileName(f)});
    img.onerror = () => img.replaceWith(el('p', {textContent: 'This drawing has no saved preview.'}));
    return body.replaceChildren(img, el('p', {className: 'mute', textContent: 'Small preview saved inside the drawing. Download it to read dimensions in CAD.'}));
  }
  const info = await (await fetch(await link('preview', p, f).catch(() => url('preview', p, f)))).json();
  if (info.type === 'zip') return body.replaceChildren(el('table', {}, el('tbody', {},
    info.entries.map(([n, s]) => el('tr', {}, el('td', {textContent: n}), el('td', {textContent: size(s)}))))));
  if (info.type === 'sheets') return body.replaceChildren(...info.sheets.map(s => el('section', {},
    el('h3', {textContent: s.name}), el('table', {className: 'grid'}, el('tbody', {},
      s.rows.map(r => el('tr', {}, r.map(c => el('td', {textContent: c})))))))));
  body.replaceChildren(el('p', {textContent: info.reason || info.error}));
}
function filesTab(p) {
  const all = p.files.filter(f => f.Direction === side);
  const kinds = ['All', ...new Set(all.map(f => TYPES[ext(f)] || 'Other'))];
  if (!kinds.includes(kind)) kind = 'All';
  const shownFiles = all.filter(f => kind === 'All' || (TYPES[ext(f)] || 'Other') === kind);
  shownFiles.sort((a, b) => b['Email date'].localeCompare(a['Email date']) || fileName(a).localeCompare(fileName(b)));
  const toggle = (label, on, click) => el('button', {className: on ? 'primary' : '', textContent: label, onclick: click});
  return [
    el('div', {className: 'tools'},
      [['input', 'Customer input'], ['output', 'Delivered to customer']].map(([key, label]) =>
        toggle(`${label} (${count(p, key)})`, side === key, () => { side = key; render(); })),
      el('span', {className: 'spacer'}),
      kinds.map(k => toggle(k, kind === k, () => { kind = k; render(); }))),
    shownFiles.length ? el('div', {className: 'gallery'}, shownFiles.map(f =>
      el('button', {className: 'item', disabled: !f.exists, title: fileName(f), onclick: () => view_file(p, f)},
        el('div', {className: 'shot'}, thumbnail(p, f)),
        el('div', {className: 'label', textContent: fileName(f)}),
        el('div', {className: 'mute', textContent: f.exists ? `${f['Email date']} · ${size(f.Bytes)}` : 'Missing on disk'}),
        f.released ? chip('customer can see', 'approved') : null)))
      : el('p', {className: 'mute', textContent: 'No files collected yet.'})];
}
function editForm(p) {
  const inputs = {};
  const field = (name, label, node, wide) => {
    inputs[name] = node;
    node.value = p[name] || '';
    node.oninput = () => dirty = true;
    return el('label', {className: wide ? 'wide' : ''}, label, node);
  };
  const options = list => el('select', {}, list.map(x => el('option', {value: x, textContent: x})));
  const form = el('form', {className: 'form'},
    field('title', 'Title', el('input')),
    field('customer', 'Customer', el('input')),
    field('end_customer', 'End customer', el('input')),
    field('stage', 'Stage', options(data.stages)),
    field('priority', 'Priority', options(data.priorities)),
    field('due', 'Due date', el('input', {type: 'date'})),
    field('status', 'Status', el('input'), true),
    field('next_action', 'Next action', el('input'), true),
    field('notes', 'Notes', el('textarea', {rows: 4}), true),
    el('div', {className: 'wide tools'}, el('button', {className: 'primary', textContent: 'Save changes'}),
      el('button', {type: 'button', textContent: 'Cancel', onclick: () => {
        if (dirty && !confirm('Discard unsaved changes?')) return;
        dirty = editing = false; render();
      }})));
  form.onsubmit = async e => {
    e.preventDefault();
    const values = Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, n.value]));
    if (values.stage !== p.stage && !confirm(`Move ${p.code} from ${p.stage} to ${values.stage}?`)) return;
    editing = false;
    if (!await post('/api/projects/' + p.code, values)) editing = true;
  };
  return el('div', {className: 'panel'}, form);
}
function overviewTab(p) {
  if (editing) return [editForm(p)];
  const facts = [['End customer', p.end_customer], ['Status', p.status], ['Next action', p.next_action], ['Priority', p.priority], ['Due date', p.due],
    ['Notes', p.notes], ['Last mail', p.last_mail], ['Checked on', p.checked_on], ['Gmail search', p.gmail_search || p.code],
    ['Data collection', `${p.collection?.state || 'waiting'}. ${p.collection?.note || ''}`],
    ['Files', `${count(p, 'input')} from customer, ${count(p, 'output')} delivered`]];
  return [el('div', {className: 'panel'},
    data.readonly ? null : el('button', {className: 'edit', textContent: 'Edit', onclick: () => { editing = true; render(); }}),
    el('dl', {}, facts.map(([k, v]) => [el('dt', {textContent: k}), el('dd', {textContent: v || '—'})])))];
}
function historyTab(p) {
  const history = [...(p.history || [])].reverse();
  return [el('div', {className: 'panel'}, history.length ? el('table', {}, el('tbody', {}, history.map(h => el('tr', {},
    el('td', {textContent: h.at.replace('T', ' ')}), el('td', {textContent: h.field}),
    el('td', {textContent: `${h.from || '—'} → ${h.to || '—'}`})))))
    : el('p', {className: 'mute', textContent: 'No changes made here yet.'}))];
}
// ---- Work: run steps, review drafts, edit drawings -------------------------------
let flowData = null, flowCode = '';
const PARAMS = {flow_m3h: 'Gas flow m3/h', bags: 'Bags', modules: 'Modules', cols: 'Holes along width (per module)', rows: 'Holes along depth',
  bag_dia: 'Bag diameter', bag_length: 'Bag length', pitch: 'Hole pitch', hole_dia: 'Hole diameter', margin_x: 'Edge margin, width',
  margin_y: 'Edge margin, depth', casing_thk: 'Casing thickness', tubesheet_thk: 'Tube sheet thickness', cover_thk: 'Cover thickness',
  hopper_thk: 'Hopper thickness', hopper_angle: 'Hopper valley angle', plenum_height: 'Plenum height', clearance: 'Ground clearance'};
const statusChip = s => chip(s, s.split(' ')[0]);
async function loadFlow(code) {
  flowData = await getJSON('/api/flow/' + code);
  flowCode = code;
  render();
}
async function act(p, what, body, message) {
  say(message || 'Working…');
  const reply = await fetch(`/api/flow/${p.code}/${what}`, {method: 'POST', headers: {'X-Dashboard': '1'}, body: JSON.stringify(body)});
  const result = await reply.json();
  if (!reply.ok) { say(result.error); return null; }
  dirty = false;
  say('Done');
  flowData = null;
  await load();
  return result.result;
}
function paramFields(keys) {
  const inputs = {};
  const box = el('details', {className: 'wide'}, el('summary', {textContent: 'Change design values (leave blank to keep)'}),
    el('div', {className: 'form'}, keys.map(k => el('label', {}, PARAMS[k],
      inputs[k] = el('input', {type: 'number', step: 'any', oninput: () => dirty = true})))));
  return [box, () => Object.fromEntries(Object.entries(inputs).filter(([, n]) => n.value).map(([k, n]) => [k, n.value]))];
}
function fileCards(p, run) {
  return el('div', {className: 'gallery'}, run.files.map(path => {
    const f = {path, 'Email date': run.at.slice(0, 10), Bytes: 0, exists: true};
    return el('button', {className: 'item', title: fileName(f), onclick: () => view_file(p, f)},
      el('div', {className: 'shot'}, el('span', {className: 'badge', textContent: ext(f).toUpperCase()})),
      el('div', {className: 'label', textContent: fileName(f)}));
  }));
}
function reviewPage(p, run) {
  const step = flowData.steps.find(s => s.key === run.step);
  const checklist = run.checklist;
  const out = [el('p', {}, el('a', {href: `#/${p.code}/work`, textContent: '← All steps'})),
    el('div', {className: 'panel'},
      el('h3', {}, `${step ? step.title : 'Drawing edit'}, revision R${run.revision} `, statusChip(run.status)),
      el('div', {textContent: run.summary}),
      el('div', {className: 'mute', textContent: `${run.at.replace('T', ' ')} · ${run.trigger}`}),
      run.review ? el('p', {textContent: `${run.status} by ${run.review.by}, ${run.review.at.replace('T', ' ')}. ${run.review.comment}`}) : null),
    run.open_rules.length ? el('div', {className: 'panel banner'}, el('h3', {textContent: 'Based on rules that are not approved'}),
      el('ul', {}, run.open_rules.map(r => el('li', {}, el('b', {textContent: r.id + ' '}), `${r.title}: ${r.guidance}`))),
      el('p', {}, 'On drawings these are orange or marked *. ', el('a', {href: '#/rules', textContent: 'Approve or reject rules'}))) : null,
    el('div', {className: 'panel'}, el('h3', {textContent: 'Drafted files'}), fileCards(p, run)),
    el('div', {className: 'panel'}, el('h3', {textContent: 'Automatic checks'}),
      run.checks.length ? el('ul', {className: 'checks'}, run.checks.map(([level, text]) =>
        el('li', {className: level, textContent: `${level.toUpperCase()}: ${text}`}))) : el('p', {className: 'mute', textContent: 'None for this step.'}),
      run.assumptions.length ? el('details', {}, el('summary', {textContent: `${run.assumptions.length} assumed values`}),
        el('ul', {}, run.assumptions.map(a => el('li', {textContent: a})))) : null)];
  if (run.status !== 'review' || data.readonly) return out;
  const boxes = checklist.map(() => el('input', {type: 'checkbox', onchange: () => dirty = true}));
  const by = el('input', {value: localStorage.getItem('reviewer') || '', oninput: () => dirty = true});
  const comment = el('textarea', {rows: 3, oninput: () => dirty = true});
  const changeable = ['basis', 'ga', 'detail'].includes(run.step);
  const [fields, params] = paramFields(changeable ? Object.keys(PARAMS) : []);
  const send = async decision => {
    localStorage.setItem('reviewer', by.value);
    if (decision === 'approve' && !confirm(`Approve ${run.id} as ${by.value || '?'}?`)) return;
    const started = await act(p, 'review', {id: run.id, decision, by: by.value, comment: comment.value,
      ticked: boxes.flatMap((b, i) => b.checked ? [i] : []), params: decision === 'changes' ? params() : {}});
    if (started && started.length) say('Started next: ' + started.join(', '));
  };
  out.push(el('div', {className: 'panel'}, el('h3', {textContent: 'Your review'}), el('div', {className: 'form'},
    el('div', {className: 'wide'}, checklist.map((text, i) => el('label', {className: 'tick'}, boxes[i], text))),
    el('label', {}, 'Your name', by),
    el('label', {className: 'wide'}, 'Comment (needed to request changes or reject)', comment),
    changeable ? fields : null,
    el('div', {className: 'wide tools'},
      el('button', {className: 'primary', textContent: 'Approve', onclick: () => send('approve')}),
      el('button', {textContent: 'Request changes', onclick: () => send('changes')}),
      el('button', {textContent: 'Reject', onclick: () => send('reject')})))));
  return out;
}
function editDrawing(p) {
  const drawingFiles = [...p.files.map(f => f.path), ...flowData.runs.flatMap(r => r.files)].filter(f => /\.(dwg|dxf)$/i.test(f));
  if (!drawingFiles.length) return el('p', {className: 'mute', textContent: 'No drawings to edit yet.'});
  const file = el('select', {}, drawingFiles.map(f => el('option', {value: f, textContent: f})));
  const pairs = [0, 1, 2].map(() => [el('input', {placeholder: 'Find text'}), el('input', {placeholder: 'Replace with'})]);
  const mm = el('input', {type: 'checkbox'});
  return el('div', {className: 'form'}, el('label', {className: 'wide'}, 'Drawing', file),
    pairs.map(([a, b]) => [el('label', {}, 'Find', a), el('label', {}, 'Replace with', b)]),
    el('label', {className: 'tick wide'}, mm, 'Set drawing units to mm'),
    el('div', {className: 'wide tools'}, el('button', {textContent: 'Create edited revision', onclick: async () => {
      const id = await act(p, 'edit', {file: file.value, replacements: pairs.map(([a, b]) => [a.value, b.value]), set_mm: mm.checked}, 'Editing a copy…');
      if (id) location.hash = `/${p.code}/work/${id}`;
    }})));
}
function workTab(p, runId) {
  if (!flowData || flowCode !== p.code) { loadFlow(p.code); return [el('p', {textContent: 'Loading…'})]; }
  const run = flowData.runs.find(r => r.id === runId);
  if (run) return reviewPage(p, run);
  const note = el('textarea', {rows: 3, placeholder: 'Customer comments, one per line (for step 8), or a PO note (step 3)'});
  const start = async step => {
    const id = await act(p, 'run', {step, note: note.value}, 'Drafting…');
    if (id) location.hash = `/${p.code}/work/${id}`;
  };
  return [
    el('div', {className: 'panel'}, el('table', {}, el('thead', {}, el('tr', {}, ['Step', 'Starts when', 'Status', ''].map(t => el('th', {textContent: t})))),
      el('tbody', {}, flowData.steps.map(s => el('tr', {},
        el('td', {textContent: s.title}), el('td', {className: 'mute', textContent: s.trigger}), el('td', {}, statusChip(s.status)),
        el('td', {}, s.last ? el('a', {href: `#/${p.code}/work/${s.last}`, textContent: s.status === 'review' ? 'Review' : 'Open'}) : null, ' ',
          data.readonly ? null : el('button', {textContent: 'Run', onclick: () => start(s.key)})))))),
      data.readonly ? null : note),
    data.readonly ? null : el('div', {className: 'panel'}, el('h3', {textContent: 'Edit an existing drawing'}), editDrawing(p)),
    el('div', {className: 'panel'}, el('h3', {textContent: 'All revisions'}), flowData.runs.length ? el('table', {}, el('tbody', {},
      [...flowData.runs].reverse().map(r => el('tr', {}, el('td', {}, el('a', {href: `#/${p.code}/work/${r.id}`, textContent: r.id})),
        el('td', {}, statusChip(r.status)), el('td', {textContent: r.summary}), el('td', {className: 'mute', textContent: r.trigger})))))
      : el('p', {className: 'mute', textContent: 'Nothing has been run yet.'}))];
}
function reviewQueue(test) {
  const tests = new Set(data.projects.filter(p => p.test).map(p => p.code));
  const queue = data.waiting.filter(w => tests.has(w.code) === test);
  if (!queue.length) return null;
  return el('div', {className: 'panel'}, el('h3', {textContent: `Waiting for review (${queue.length})`}), el('table', {}, el('tbody', {},
    queue.map(w => el('tr', {className: 'link', onclick: () => location.hash = `/${w.code}/work/${w.id}`},
      el('td', {}, el('a', {href: `#/${w.code}/work/${w.id}`, textContent: `${w.code} ${w.id}`}), ' ', tests.has(w.code) ? chip('test') : null), el('td', {textContent: w.summary}),
      el('td', {className: w.problems ? 'warn' : 'mute', textContent: w.problems ? `${w.problems} warning(s)` : 'No warnings'}),
      el('td', {}, w.rules ? chip(`${w.rules} unapproved rule(s)`, 'changes') : null))))));
}
let ruleList = null;
async function sendJSON(url, body, done) {
  const reply = await fetch(url, {method: 'POST', headers: {'X-Dashboard': '1'}, body: JSON.stringify(body)});
  if (!reply.ok) return say((await reply.json()).error);
  dirty = false; say(done); return true;
}
const LEVELS = [['global', 'All projects'], ['customer', 'One customer'], ['project', 'One project']];
function choice(pairs, value, onchange) {
  const node = el('select', {onchange}, pairs.map(([key, label]) => el('option', {value: key, textContent: label})));
  node.value = value;
  return node;
}
// The customer or project a level needs, as a pick list.
function appliesTo(level, value) {
  const names = level === 'customer' ? [...new Set(data.projects.flatMap(p => [p.customer, p.end_customer]))].filter(Boolean)
    : level === 'project' ? data.projects.map(p => p.code) : [];
  const pick = choice(names.map(n => [n, n]), value || names[0] || '');
  pick.hidden = !names.length;
  return pick;
}
function levelPicker(rule) {
  const holder = el('span'), level = choice(LEVELS, rule?.level || 'global', () => fill());
  let who;
  const fill = () => holder.replaceChildren(who = appliesTo(level.value, rule?.applies_to));
  fill();
  return {nodes: [level, holder], read: () => ({level: level.value, applies_to: level.value === 'global' ? '' : who.value})};
}
function newRule() {
  const where = levelPicker(), title = el('input', {placeholder: 'Short title', className: 'wide', oninput: () => dirty = true});
  const text = el('textarea', {placeholder: 'Guidance in plain words: what to do, when, and why', rows: 3, style: 'width:100%', oninput: () => dirty = true});
  const strength = choice([['prefer', 'prefer'], ['must', 'must'], ['note', 'note']], 'prefer');
  const add = async () => {
    if (await sendJSON('/api/rules/add', {...where.read(), title: title.value, guidance: text.value, strength: strength.value},
        'Added. It counts as pending until approved')) loadRules();
  };
  return el('details', {className: 'panel'}, el('summary', {textContent: 'Add a rule'}),
    el('div', {className: 'tools'}, where.nodes, strength, title), text,
    el('div', {className: 'tools'}, el('button', {className: 'primary', textContent: 'Add', onclick: add})));
}
async function loadRules() {
  ruleList = (await getJSON('/api/rules')).rules;
  render();
}
function ruleCard(r) {
  const inputs = {};
  const values = Object.entries(r.values).map(([k, v]) => typeof v === 'number' && !data.readonly
    ? el('label', {}, k, inputs[k] = el('input', {type: 'number', step: 'any', value: v, oninput: () => dirty = true}))
    : el('label', {}, k, el('b', {textContent: v})));
  const by = el('input', {placeholder: 'Your name', value: localStorage.getItem('reviewer') || ''});
  const comment = el('input', {placeholder: 'Comment', className: 'wide'});
  const decide = async decision => {
    localStorage.setItem('reviewer', by.value);
    const warning = r.against?.length && decision === 'approve' ? ` It goes against the must rule ${r.against.join(', ')}.` : '';
    if (!confirm(`${decision === 'approve' ? 'Approve' : 'Reject'} rule ${r.id} as ${by.value || '?'}?${warning}`)) return;
    const reply = await fetch('/api/rules', {method: 'POST', headers: {'X-Dashboard': '1'}, body: JSON.stringify(
      {id: r.id, decision, by: by.value, comment: comment.value,
       values: Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, n.value]))})});
    if (!reply.ok) return say((await reply.json()).error);
    dirty = false; say('Saved. Run the design basis again to apply a changed value'); loadRules();
  };
  const status = {pending: 'review', approved: 'approved', rejected: 'rejected'}[r.status];
  const where = data.readonly ? null : levelPicker(r);
  const move = async () => {
    if (await sendJSON('/api/rules/move', {id: r.id, ...where.read()}, 'Moved. It must be approved again')) loadRules();
  };
  return el('div', {className: 'panel' + (r.status === 'approved' ? '' : ' banner')},
    el('h3', {}, `${r.id}. ${r.title} `, chip(r.status === 'pending' ? 'pending approval' : r.status, status),
      r.against?.length ? chip(`goes against must ${r.against.join(', ')}`, 'changes') : null),
    el('p', {textContent: r.guidance}),
    el('div', {className: 'mute', textContent: `${r.strength} · ${r.level === 'global' ? 'all projects' : r.level + ' ' + r.applies_to} · Based on: ${r.basis}`}),
    r.links.length ? el('div', {}, r.links.map((l, i) => [el('a', {href: l, target: '_blank', rel: 'noreferrer', textContent: `Source ${i + 1}`}), ' '])) : null,
    r.review ? el('p', {className: 'mute', textContent: `${r.status} by ${r.review.by}, ${r.review.at}. ${r.review.comment}`}) : null,
    el('div', {className: 'form'}, values),
    data.readonly ? null : el('div', {className: 'tools'}, by, comment,
      el('button', {className: 'primary', textContent: 'Approve', onclick: () => decide('approve')}),
      el('button', {textContent: 'Reject', onclick: () => decide('reject')})),
    data.readonly ? null : el('div', {className: 'tools'}, el('span', {className: 'mute', textContent: 'Level:'}), where.nodes,
      el('button', {textContent: 'Move', onclick: move})));
}
function rulesPage() {
  if (!ruleList) { loadRules(); return [el('p', {textContent: 'Loading…'})]; }
  return [el('h1', {textContent: 'Rules'}),
    el('p', {className: 'mute', textContent: 'Guidance used to draw and calculate, the more specific level winning. Until approved, everything built on a rule is highlighted.'}),
    data.readonly ? null : newRule(),
    ...[['global', 'All projects'], ['customer', 'Customers'], ['project', 'Projects']].flatMap(([level, label]) => {
      const found = ruleList.filter(r => r.level === level)
        .sort((a, b) => a.applies_to.localeCompare(b.applies_to) || (a.status === 'approved') - (b.status === 'approved'));
      return found.length ? [el('h2', {textContent: `${label} (${found.length})`}), ...found.map(ruleCard)] : [];
    })];
}
function detail(p, tab, extra) {
  const at = data.stages.indexOf(p.stage);
  const tabs = {overview: ['Overview', overviewTab], files: [`Files (${p.files.length})`, filesTab], work: ['Work and review', q => workTab(q, extra)], history: ['History', historyTab]};
  if (p.limited) for (const key of ['overview', 'work', 'history']) delete tabs[key];  // A customer sees released files only.
  if (!tabs[tab]) tab = Object.keys(tabs)[0];
  return [
    el('p', {}, el('a', {href: '#/', textContent: '← All projects'})),
    el('h1', {}, p.code + ' ', testChip(p), ' ', p.limited ? null : chip(p.stage), ' ', late(p) ? chip('overdue', 'high') : null),
    el('div', {className: 'mute', textContent: `${p.customer} · ${p.title}`}),
    p.limited ? null : el('div', {className: 'steps'}, data.stages.map((s, i) => el('span', {textContent: s, className: i === at ? 'now' : i < at ? 'done' : ''}))),
    el('nav', {className: 'tabs'}, Object.entries(tabs).map(([key, [label]]) =>
      el('a', {href: `#/${p.code}/${key}`, className: key === tab ? 'on' : '', textContent: label}))),
    ...tabs[tab][1](p)];
}
function render() {
  const [code, tab, extra] = location.hash.slice(2).split('/');
  const project = data.projects.find(p => p.code === code);
  main.replaceChildren(...(location.hash === '#/rules' ? rulesPage() : project ? detail(project, tab, extra).flat() : home()).filter(Boolean));
}
addEventListener('hashchange', () => {
  if (location.hash === shown) return;
  if (dirty && !confirm('Discard unsaved changes?')) { location.hash = shown; return; }
  if (location.hash.split('/')[1] !== shown.split('/')[1]) { side = 'input'; kind = 'All'; }
  dirty = editing = false;
  flowData = ruleList = null;
  shown = location.hash;
  say('');
  if (data) render();  // Switch at once; anything newer is drawn when it arrives.
  load();
});
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
load();
