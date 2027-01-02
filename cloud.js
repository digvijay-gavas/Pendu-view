// Reads the dashboard's data from a Google Drive folder, signed in as the person looking.
// Signing in asks only to read (drive.readonly), and only folders owned by the publishing account are believed.
// A person allowed to propose a price is also asked, when sending one, to let the app create its own files
// (drive.file): the price is a file in their Drive, shared with the publishing account and with nobody else.
window.CLOUD = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
  // On 127.0.0.1 a test server stands in for Drive and no sign-in happens.
  const test = location.hostname === '127.0.0.1' && CONFIG.testApi;
  const API = test || 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = test ? `${test}-upload` : 'https://www.googleapis.com/upload/drive/v3/files';
  const ABOUT = test ? `${test}/about` : 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
  const WRITE = 'https://www.googleapis.com/auth/drive.file';
  const TYPES = {pdf: 'application/pdf', svg: 'image/svg+xml', png: 'image/png', bmp: 'image/bmp', jpg: 'image/jpeg', jpeg: 'image/jpeg', json: 'application/json'};
  // The login is kept until Google's token runs out (about an hour), so a refresh or a new tab does not ask again.
  const LOGIN = 'pendu-login', ACCOUNT = 'pendu-account';
  const held = () => {
    try { const saved = JSON.parse(localStorage.getItem(LOGIN)); return saved.expires > Date.now() ? saved.token : null; }
    catch { return null; }
  };
  const forget = () => { token = null; localStorage.removeItem(LOGIN); };
  let token = test ? 'test' : held(), index = null, signing = null, readAt = 0, seen = '';
  const links = new Map();
  const note = text => document.getElementById('message').textContent = text;

  // A button the person presses; browsers only allow Google's window after a press.
  function signIn(why) {
    return signing ||= new Promise(resolve => {
      const box = document.createElement('dialog'), text = document.createElement('p'), button = document.createElement('button');
      text.textContent = why;
      button.textContent = 'Sign in with Google';
      button.className = 'primary';
      box.append(text, button);
      box.oncancel = event => event.preventDefault();
      document.body.append(box);
      box.showModal();
      button.onclick = () => {
        if (!CONFIG.clientId || !CONFIG.folderId) return void (text.textContent = 'This viewer is not set up yet.');
        const account = localStorage.getItem(ACCOUNT);
        google.accounts.oauth2.initTokenClient({
          client_id: CONFIG.clientId, scope: SCOPE, ...(account ? {hint: account} : {}),
          callback: reply => {
            if (!reply.access_token) return void (text.textContent = 'Sign-in was not completed.');
            if (!google.accounts.oauth2.hasGrantedAllScopes(reply, SCOPE))
              return void (text.textContent = 'Drive access was not allowed. Sign in again and tick the Google Drive box.');
            token = reply.access_token;
            localStorage.setItem(LOGIN, JSON.stringify({token, expires: Date.now() + (Number(reply.expires_in || 3600) - 60) * 1000}));
            box.remove();
            signing = null;
            resolve();
          }
        }).requestAccessToken({prompt: account ? '' : 'select_account'});
      };
    });
  }

  // Signing out, or changing account, starts the page again with nothing remembered.
  function signOut() {
    forget();
    localStorage.removeItem(ACCOUNT);
    location.reload();
  }
  const button = (label, onclick) => Object.assign(document.createElement('button'), {textContent: label, onclick});

  // Who is signed in: shown on screen, and given to Google next time so it does not ask which account.
  async function account() {
    if (!token) return '';
    try {
      const reply = await (await drive(ABOUT)).json();
      if (!test) localStorage.setItem(ACCOUNT, reply.user.emailAddress);
      return reply.user.emailAddress;
    } catch { return ''; }
  }

  async function drive(address) {
    for (;;) {
      if (!token) await signIn('Sign in to see the projects shared with you.');
      const reply = await fetch(address, {headers: {Authorization: 'Bearer ' + token}});
      if (reply.status === 401) { forget(); continue; }
      if (!reply.ok) throw new Error('Drive answered ' + reply.status);
      return reply;
    }
  }

  async function list(q) {
    const files = [];
    for (let page = ''; ;) {
      const reply = await (await drive(`${API}?pageSize=1000&fields=${encodeURIComponent('nextPageToken,files(id,name,mimeType,modifiedTime,owners(emailAddress))')}` +
        `&q=${encodeURIComponent(q + ' and trashed=false')}&pageToken=${page}`)).json();
      files.push(...reply.files);
      if (!(page = reply.nextPageToken)) return files;
    }
  }

  // Anyone can share a folder with anyone, so only what the publishing account owns is believed.
  const trusted = new Map();
  async function fromOwner(file) {
    const email = (file.owners?.[0]?.emailAddress || '').toLowerCase();
    if (!trusted.has(email)) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
      trusted.set(email, [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('') === CONFIG.ownerHash);
    }
    return trusted.get(email);
  }
  const owned = async files => (await Promise.all(files.map(fromOwner))).flatMap((yes, i) => yes ? [files[i]] : []);

  // Start at the data folder (admins) and at whatever was shared with this person, then walk down level by level.
  async function indexes() {
    const FOLDER = 'application/vnd.google-apps.folder';
    const shared = await list(`sharedWithMe and mimeType='${FOLDER}'`), mine = await owned(shared);
    seen = `Drive lists ${shared.length} folder(s) shared with this account, ${mine.length} of them from the publisher.`;
    let level = [CONFIG.folderId, ...mine.map(f => f.id)];
    const visited = new Set(), found = new Map();
    for (let depth = 0; level.length && depth < 5; depth++) {
      level = level.filter(id => !visited.has(id) && visited.add(id));
      // Drive answers nothing at all when one folder in the question is closed to the person, as the data folder
      // is for everyone but the admins. So it is asked about on its own.
      const groups = level.filter(id => id === CONFIG.folderId).map(id => [id]);
      const open = level.filter(id => id !== CONFIG.folderId);
      for (let i = 0; i < open.length; i += 40) groups.push(open.slice(i, i + 40));
      const below = [];
      for (const group of groups) {
        const parents = group.map(id => `'${id}' in parents`).join(' or ');
        below.push(...await owned(await list(`(${parents}) and (mimeType='${FOLDER}' or name='index.json')`)));
      }
      level = below.filter(f => f.mimeType === FOLDER).map(f => f.id);
      for (const file of below) if (file.mimeType !== FOLDER) found.set(file.id, file);
    }
    return Promise.all([...found.keys()].map(async id => (await drive(`${API}/${id}?alt=media`)).json()));
  }

  const priceFile = code => `pendu-price-${code}.json`;
  const mineNamed = code => list(`name='${priceFile(code)}' and 'me' in owners`);

  // Google's window must open straight from the press, so this is called before anything is awaited.
  function writeToken() {
    if (test) return Promise.resolve('test');
    return new Promise((resolve, reject) => google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.clientId, scope: WRITE, hint: localStorage.getItem(ACCOUNT) || '', include_granted_scopes: false,
      callback: reply => reply.access_token && google.accounts.oauth2.hasGrantedAllScopes(reply, WRITE)
        ? resolve(reply.access_token) : reject(new Error('Permission was not given.')),
      error_callback: () => reject(new Error('Google’s window was closed.'))
    }).requestAccessToken({prompt: ''}));
  }

  function propose(code, given) {
    const permission = writeToken();
    return permission.then(async key => {
      const call = async (address, method, body, type = 'application/json') => {
        const reply = await fetch(address, {method, body, headers: {Authorization: 'Bearer ' + key, 'Content-Type': type}});
        if (!reply.ok) throw new Error('Drive answered ' + reply.status);
        return reply.json();
      };
      const body = JSON.stringify(given), old = (await mineNamed(code))[0];
      let id = old?.id;
      if (id) await call(`${UPLOAD}/${id}?uploadType=media`, 'PATCH', body);
      else {
        const edge = 'pendu-' + crypto.randomUUID();
        const part = text => `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n`;
        id = (await call(`${UPLOAD}?uploadType=multipart`, 'POST', part(JSON.stringify({name: priceFile(code)})) + part(body) + `--${edge}--`,
          `multipart/related; boundary=${edge}`)).id;
      }
      // Shared with the publishing account only, without a mail; repeated in case an earlier try stopped here.
      await call(`${API}/${id}/permissions?sendNotificationEmail=false`, 'POST',
        JSON.stringify({type: 'user', role: 'reader', emailAddress: index.flows[code].send_to}));
      return index.flows[code].sent = {...given, at: new Date().toISOString()};
    });
  }

  async function read() {
    const all = await indexes();
    if (!all.length) throw new Error('No projects are shared with this Google account.');
    const out = {projects: {waiting: [], viewer: false, readonly: true, stages: all[0].stages, priorities: all[0].priorities,
                            projects: [], broken: []}, rules: {rules: []}, flows: {}, files: {}};
    const rules = new Map(), done = new Set(), me = (await account()).toLowerCase();
    const files = part => Object.entries(part.files).map(([key, entry]) =>
      [key, Object.fromEntries(Object.entries(entry).map(([route, name]) => [route, {name, id: part.ids[name]}]))]);
    // Where both copies of a project are visible, the internal one is used.
    const accounts = all.find(part => part.kind === 'accounts');  // Only the accountant and admins can open it.
    for (const part of all.filter(part => part !== accounts).sort((a, b) => (a.kind === 'customer') - (b.kind === 'customer'))) {
      const code = part.project.code;
      if (done.has(code)) continue;
      done.add(code);
      out.projects.brand ||= part.brand || '';
      out.projects.projects.push(part.project);
      out.projects.waiting.push(...part.waiting || []);
      if (part.flow) out.flows[code] = {...part.flow, can_price: (part.pricers || []).includes(me), send_to: part.owner};
      for (const rule of part.rules || []) rules.set(rule.id, rule);
      for (const [key, entry] of files(part)) out.files[key] = entry;
    }
    if (accounts) {
      out.quotations = accounts.quotations;
      out.projects.accounts = true;
      out.projects.brand ||= accounts.brand || '';
      for (const [key, entry] of files(accounts)) out.files[key] ||= entry;
    }
    out.projects.projects.sort((a, b) => a.code.localeCompare(b.code));
    out.rules.rules = [...rules.values()];
    for (const [code, flow] of Object.entries(out.flows)) {
      if (!flow.can_price) continue;
      const file = (await mineNamed(code))[0];
      if (file) flow.sent = {...await (await drive(`${API}/${file.id}?alt=media`)).json(), at: file.modifiedTime || ''};
    }
    out.projects.user = me ? `Signed in as ${me}` : '';
    note('Updated ' + all.map(p => p.published).sort().pop().replace('T', ' '));
    return out;
  }

  return {
    async json(path) {
      // Pages open from the copy already held; a newer publish is looked for in the background.
      if (index && Date.now() - readAt > 300000) {
        readAt = Date.now();
        read().then(found => index = found, () => {});
      }
      if (!index) {
        try {
          index = await read();
          readAt = Date.now();
          account().then(who => {
            if (who && !test && !document.getElementById('signout')) {
              const out = button('Sign out', signOut);
              Object.assign(out, {id: 'signout', className: 'small', title: who});
              document.querySelector('.topbar').append(out);
            }
          });
        } catch (error) {
          const who = await account();
          const line = words => Object.assign(document.createElement('p'), {textContent: words});
          document.getElementById('main').replaceChildren(line(error.message), ...(who ? [line(`Signed in as ${who}. ${seen}`)] : []),
            button('Try again', () => location.reload()), ' ', button('Use another account', signOut));
          throw error;
        }
      }
      if (path === '/api/projects') return index.projects;
      if (path === '/api/rules') return index.rules;
      if (path === '/api/quotations') return index.quotations;
      return index.flows[path.split('/').pop()] || {steps: [], runs: [], params: []};
    },
    propose,
    link(route, key) {
      const {name, id} = index.files[key]?.[route] || {};
      if (!id) return Promise.reject(new Error('Not published'));
      if (!links.has(id)) {
        const made = drive(`${API}/${id}?alt=media`).then(reply => reply.blob())
          .then(blob => URL.createObjectURL(new Blob([blob], {type: TYPES[name.split('.').pop().toLowerCase()] || 'application/octet-stream'})));
        made.catch(() => links.delete(id));
        links.set(id, made);
      }
      return links.get(id);
    }
  };
})();
