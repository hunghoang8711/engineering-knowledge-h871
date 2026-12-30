/* Reads a STEP file off the main thread. The file stays in the browser. */
const BASE = "https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/";
self.onmessage = async (e) => {
  try {
    importScripts(BASE + "occt-import-js.js", "./motion-step-tree.js?v=20261230-tree2");
    const occt = await self.occtimportjs({ locateFile: (file) => BASE + file });
    const bytes = new Uint8Array(e.data);
    let tops = [];
    try { tops = self.H871StepTree.parseTree(new TextDecoder().decode(bytes)); } catch { /* keep the reader's own tree */ }
    const result = occt.ReadStepFile(bytes, {
      linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.001, angularDeflection: 0.5
    });
    if (!result.success) throw new Error("file STEP không hợp lệ hoặc không được hỗ trợ");
    self.postMessage({ root: self.H871StepTree.restore(result.root, result.meshes, tops), meshes: result.meshes });
  } catch (err) {
    self.postMessage({ error: err.message || String(err) });
  }
};
