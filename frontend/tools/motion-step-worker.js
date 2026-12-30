/* Reads a STEP file off the main thread. The file stays in the browser. */
const BASE = "https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/";
self.onmessage = async (e) => {
  try {
    importScripts(BASE + "occt-import-js.js");
    const occt = await self.occtimportjs({ locateFile: (file) => BASE + file });
    const result = occt.ReadStepFile(new Uint8Array(e.data), {
      linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.001, angularDeflection: 0.5
    });
    if (!result.success) throw new Error("file STEP không hợp lệ hoặc không được hỗ trợ");
    self.postMessage({ root: result.root, meshes: result.meshes });
  } catch (err) {
    self.postMessage({ error: err.message || String(err) });
  }
};
