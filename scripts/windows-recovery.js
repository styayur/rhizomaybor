// SPDX-License-Identifier: MPL-2.0
// Loaded by the disposable qualification copy only.
(async () => {
  if (window.top !== window) return;
  const root = __ROOT__;
  const demo = __DEMO__;
  const api = window.__TAURI_INTERNALS__;
  const invoke = api.invoke.bind(api);
  const phase = (await invoke('load_project', { root })).trim();
  await invoke('save_project', { root: root + '/started-' + phase + (location.pathname.includes('editor') ? '-editor' : ''), projectJson: JSON.stringify({ path: location.pathname }) });
  const folder = root + '/garden';
  const key = 'rhizomaybor.recovery.v1';
  const title = 'Recovered December garden';
  const observations = { phase, runtime: navigator.userAgent };
  const assert = (v, label) => { if (!v) throw Error(label); };
  const wait = async (fn, label) => {
    for (let i = 0; i < 180; i++) {
      const value = fn();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error(label + ' ' + document.body.innerText.slice(0, 250));
  };
  const text = value => wait(() => document.body.innerText.toLowerCase().includes(value.toLowerCase()), value);
  const click = async name => (await wait(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name), name)).click();
  const heading = () => document.querySelector('[data-testid=site-preview]')?.contentDocument?.querySelector('h1');
  async function edit(value) {
    (await wait(heading, 'preview')).click();
    (await wait(() => document.querySelector('[data-testid=inspector-expand]'), 'properties')).click();
    const input = await wait(() => [...document.querySelectorAll('label')].find(l =>
      l.querySelector('span')?.textContent === 'Title')?.querySelector('input,textarea'), 'title field');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(() => heading()?.textContent.trim() === value, 'edited title');
  }
  const rows = async change => {
    const request = indexedDB.open('rhizomaybor.recovery');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('projects', change ? 'readwrite' : 'readonly');
    const store = tx.objectStore('projects');
    const all = store.getAll();
    if (change) all.onsuccess = () => {
      const row = all.result.find(r => r.project.id === demo.id);
      store.put({ ...row, revision: crypto.randomUUID() }, demo.id);
    };
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
    db.close();
    return all.result;
  };
  try {
    if (phase === 'legacy') {
      demo.id = 'winter-survey';
      demo.name = 'Winter survey';
      demo.contentDocuments[0].body += '\nGarden transect observations. '.repeat(80000);
      const legacy = JSON.stringify({ version: 1, project: demo, savedAt: new Date().toISOString(), baselineFingerprint: '' });
      localStorage.setItem(key, legacy);
      observations.legacyBytes = new Blob([legacy]).size;
    } else if (!location.pathname.includes('editor')) {
      location.replace('/editor/index.html');
      return;
    } else {
      await text(phase === 'recover' ? 'Recovered unsaved edits' : 'Winter survey');
      const large = JSON.parse(localStorage.getItem(key)).project;
      assert(JSON.stringify((await rows()).find(row => row.project.id === large.id)?.project) === JSON.stringify(large), 'large project mismatch');
      if (phase === 'edit') {
        await edit('Early edit');
        await edit(title);
        await text('autosaved');
        const copies = await rows(true);
        assert(copies.length === 2 && JSON.stringify(copies).includes(title), 'two distinct revisions');
        await edit('Stale write');
        await text('Recovery changed in another tab');
        assert(!JSON.stringify(await rows()).includes('Stale write'), 'stale overwrite');
        observations.conflict = 'rejected';
      } else {
        if (phase === 'recover') {
          await click('Restore');
          await wait(() => heading()?.textContent.trim() === title, 'crash recovery');
          document.querySelector('[data-testid=project-menu]').click();
          await click('Save');
          await text('Saved project to');
          document.querySelector('[data-testid=project-menu]').click();
          await click('Build');
          await text('website files in the selected project directory');
        }
        const project = JSON.parse(await invoke('load_project', { root: folder }));
        assert(project.id === demo.id && JSON.stringify(project).includes(title), 'formal project read');
        document.querySelector('[data-testid=project-menu]').click();
        await click('Open folder');
        await text('Opened ' + project.name);
        await wait(() => heading()?.textContent.trim() === title, 'opened title');
        observations.projectId = project.id;
      }
    }
    observations.ok = true;
  } catch (error) {
    observations.error = String(error);
  }
  await invoke('save_project', { root: root + '/' + phase, projectJson: JSON.stringify(observations) });
})();
