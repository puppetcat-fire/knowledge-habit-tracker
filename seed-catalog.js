const fs = require("node:fs");
const path = require("node:path");

const directory = path.join(__dirname, "seed-trees");
const trees = new Map();
const nodes = new Map();
const tutorials = [];
const methods = new Set();

// Edges and tutorial links use unqualified IDs. Reject collisions before building or serving a bundle.
for (const file of fs.readdirSync(directory).filter((name) => name.endsWith(".json")).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8"));
  const treeId = data.tree.id;
  if (file !== treeId + ".json") throw new Error("Seed tree filename mismatch: " + file);
  trees.set(treeId, data);
  for (const node of data.nodes) {
    if (!node.id || nodes.has(node.id)) throw new Error("Invalid seed node: " + node.id);
    nodes.set(node.id, { ...node, treeId });
  }
  for (const edge of data.edges) {
    if (!nodeFor(treeId, edge.from) || !nodeFor(treeId, edge.to)) throw new Error("Unknown seed edge in " + file);
  }
  for (const method of data.tutorials) {
    if (!method.id || methods.has(method.id) || !nodeFor(treeId, method.nodeId)) throw new Error("Invalid seed tutorial: " + method.id);
    methods.add(method.id);
    tutorials.push({ ...method, treeId });
  }
}

function nodeFor(treeId, nodeId) {
  const node = nodes.get(nodeId);
  return node && node.treeId === treeId ? node : null;
}

module.exports = { trees, nodes, tutorials, nodeFor };
