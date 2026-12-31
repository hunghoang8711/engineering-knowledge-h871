/* 3D files opened in the Motion Simulator, kept in this browser so they need not be picked again.
 * Nothing here leaves the computer. */
(() => {
  const DB = "h871-motion", STORE = "files", KEEP = 3;
  const request = (r) => new Promise((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
  async function store(mode) {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "name" });
    return (await request(open)).transaction(STORE, mode).objectStore(STORE);
  }
  const all = async () => (await request((await store("readonly")).getAll())).sort((a, b) => b.at - a.at);
  window.H871MotionFiles = {
    // files: the main 3D file first, then anything picked with it (.bin, textures).
    async put(name, files) {
      try {
        await request((await store("readwrite")).put({ name, files, at: Date.now() }));
        for (const old of (await all()).slice(KEEP)) await request((await store("readwrite")).delete(old.name));
      } catch { /* private window or storage full: the file is simply picked again next time */ }
    },
    async get(name) { try { return (await request((await store("readonly")).get(name)))?.files || null; } catch { return null; } },
    async last() { try { return (await all())[0]?.files || null; } catch { return null; } }
  };
})();
