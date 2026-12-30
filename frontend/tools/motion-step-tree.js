/* The STEP reader flattens nested sub-assemblies, so the product structure is read from the
 * file text and the meshes are put back on their own level. Pure, used by the worker and tests. */
(function (root) {
  "use strict";
  const WANTED = /#(\d+)\s*=\s*(PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE|PRODUCT_DEFINITION_FORMATION|PRODUCT_DEFINITION|PRODUCT|NEXT_ASSEMBLY_USAGE_OCCURRENCE)\s*\(((?:[^';]|'(?:[^']|'')*')*)\)\s*;/g;
  const chars = (hex, size) => (hex.match(new RegExp(".{" + size + "}", "g")) || []).map((h) => String.fromCodePoint(parseInt(h, 16))).join("");
  // \S\x is the character 128 above x in the ISO 8859 page chosen by \PA\ … \PI\ (Latin-1 by default).
  function upper(s) {
    let page = 1;
    return s.replace(/\\P([A-I])\\|\\S\\(.)/g, (_, p, ch) => {
      if (p) { page = p.charCodeAt(0) - 64; return ""; }
      const code = ch.charCodeAt(0) + 128;
      return page === 1 ? String.fromCharCode(code) : new TextDecoder("iso-8859-" + page).decode(new Uint8Array([code]));
    });
  }
  const decode = (s) => upper(s.replace(/''/g, "'"))
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => chars(h, 4))
    .replace(/\\X4\\([0-9A-F]+)\\X0\\/gi, (_, h) => chars(h, 8))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => chars(h, 2));
  const refs = (args) => (args.replace(/'(?:[^']|'')*'/g, "''").match(/#\d+/g) || []).map((r) => r.slice(1));
  const strings = (args) => (args.match(/'(?:[^']|'')*'/g) || []).map((s) => decode(s.slice(1, -1)));

  // Returns the top assemblies as { name, children }.
  function parseTree(text, limit = 20000) {
    const products = new Map(), formations = new Map(), definitions = new Map(), uses = [];
    let m;
    WANTED.lastIndex = 0;
    while ((m = WANTED.exec(text))) {
      const [, id, type, args] = m;
      if (type === "PRODUCT") { const s = strings(args); products.set(id, s[1] || s[0] || ""); }
      else if (type === "PRODUCT_DEFINITION") definitions.set(id, refs(args)[0]);
      else if (type === "NEXT_ASSEMBLY_USAGE_OCCURRENCE") uses.push(refs(args).slice(0, 2));
      else formations.set(id, refs(args)[0]);
    }
    const children = new Map(), used = new Set();
    uses.forEach(([parent, child]) => {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(child);
      used.add(child);
    });
    let count = 0;
    const expand = (id, above) => {
      if (++count > limit || above.has(id)) return null;
      above.add(id);
      const node = { name: products.get(formations.get(definitions.get(id))) || "", children: (children.get(id) || []).map((c) => expand(c, above)).filter(Boolean) };
      above.delete(id);
      return node;
    };
    return [...children.keys()].filter((id) => !used.has(id)).map((id) => expand(id, new Set())).filter(Boolean);
  }

  // flat: the reader's tree. Returns the same { name, meshes, children } shape with every level restored.
  function restore(flat, meshes, tops) {
    if (!tops.length) return flat;
    const convert = (node) => ({ name: node.name, meshes: [], children: node.children.map(convert) });
    const fill = (read, real) => {
      const out = convert(real);
      // Reader nodes that correspond to a direct child keep being matched one level down.
      const taken = new Set();
      read.children.forEach((sub) => {
        const i = real.children.findIndex((c, k) => !taken.has(k) && c.name === sub.name);
        if (i < 0) { out.children.push(sub); return; }
        taken.add(i);
        out.children[i] = fill(sub, real.children[i]);
      });
      // Everything else the reader put on this node belongs to deeper leaves.
      const leaves = [];
      const collect = (n) => { if (!n.children.length) leaves.push(n); else n.children.forEach(collect); };
      real.children.forEach((c, i) => { if (!taken.has(i)) collect(out.children[i]); });
      const wanted = new Map(), have = new Map();
      leaves.forEach((l) => wanted.set(l.name, [...(wanted.get(l.name) || []), l]));
      read.meshes.forEach((index) => {
        const name = meshes[index].name || "";
        have.set(name, [...(have.get(name) || []), index]);
      });
      have.forEach((list, name) => {
        const targets = wanted.get(name);
        // Several solids per part are shared out evenly; anything ambiguous stays on this node.
        if (!targets || list.length % targets.length) { out.meshes.push(...list); return; }
        const each = list.length / targets.length;
        targets.forEach((t, i) => t.meshes.push(...list.slice(i * each, (i + 1) * each)));
      });
      return out;
    };
    const match = (read) => {
      const real = tops.find((t) => t.name === read.name);
      return real ? fill(read, real) : { ...read, children: read.children.map(match) };
    };
    const result = match(flat);
    // Drop branches that ended up without any geometry (empty or unmatched products).
    const prune = (n) => { n.children = n.children.filter(prune); return n.meshes.length || n.children.length; };
    prune(result);
    return result;
  }

  const api = { parseTree, restore };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.H871StepTree = api;
})(typeof self !== "undefined" ? self : globalThis);
