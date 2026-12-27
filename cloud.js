// Reads the dashboard's data from a Google Drive folder, signed in as the person looking.
// Read-only: the only scope asked for is drive.readonly, and only the folder in config.js is read.
window.CLOUD = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
  // On 127.0.0.1 a test server stands in for Drive and no sign-in happens.
  const test = location.hostname === '127.0.0.1' && CONFIG.testApi;
  const API = test || 'https://www.googleapis.com/drive/v3/files';
  const TYPES = {pdf: 'application/pdf', svg: 'image/svg+xml', png: 'image/png', bmp: 'image/bmp', jpg: 'image/jpeg', jpeg: 'image/jpeg', json: 'application/json'};
  let token = test ? 'test' : sessionStorage.getItem('token'), index = null, signing = null, readAt = 0;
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
        google.accounts.oauth2.initTokenClient({
          client_id: CONFIG.clientId, scope: SCOPE,
          callback: reply => {
            if (!reply.access_token) return void (text.textContent = 'Sign-in was not completed.');
            token = reply.access_token;
            sessionStorage.setItem('token', token);
            box.remove();
            signing = null;
            resolve();
          }
        }).requestAccessToken();
      };
    });
  }

  async function drive(address) {
    for (;;) {
      if (!token) await signIn('Sign in to see the projects shared with you.');
      const reply = await fetch(address, {headers: {Authorization: 'Bearer ' + token}});
      if (reply.status === 401) { token = null; sessionStorage.removeItem('token'); continue; }
      if (!reply.ok) throw new Error('Drive answered ' + reply.status);
      return reply;
    }
  }

  async function read() {
    const query = `'${CONFIG.folderId}' in parents and name='index.json' and trashed=false`;
    const {files} = await (await drive(API + '?fields=files(id)&q=' + encodeURIComponent(query))).json();
    if (!files.length) throw new Error('The projects are not shared with this Google account.');
    const found = await (await drive(`${API}/${files[0].id}?alt=media`)).json();
    note('Updated ' + found.published.replace('T', ' '));
    return found;
  }

  return {
    async json(path) {
      // Pages open from the copy already held; a newer publish is looked for in the background.
      if (index && Date.now() - readAt > 300000) {
        readAt = Date.now();
        read().then(found => index = found, () => {});
      }
      if (!index) {
        try { index = await read(); readAt = Date.now(); }
        catch (error) {
          document.getElementById('main').textContent = error.message;
          token = null;
          sessionStorage.removeItem('token');
          throw error;
        }
      }
      if (path === '/api/projects') return index.projects;
      if (path === '/api/rules') return index.rules;
      return index.flows[path.split('/').pop()] || {steps: [], runs: [], params: []};
    },
    link(route, key) {
      const name = index.files[key]?.[route], id = name && index.ids[name];
      if (!id) return Promise.reject(new Error('Not published'));
      if (!links.has(name)) {
        const made = drive(`${API}/${id}?alt=media`).then(reply => reply.blob())
          .then(blob => URL.createObjectURL(new Blob([blob], {type: TYPES[name.split('.').pop()] || 'application/octet-stream'})));
        made.catch(() => links.delete(name));
        links.set(name, made);
      }
      return links.get(name);
    }
  };
})();
