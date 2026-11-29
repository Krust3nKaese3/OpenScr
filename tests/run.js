// Minimal test runner: transpiles pure TS modules with the project's TypeScript and runs node:test files.
const ts = require('typescript'); const fs = require('fs'); const path = require('path'); const Module = require('module');
require.extensions['.ts'] = (m, file) => {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  m._compile(out.outputText, file);
};

// The published AsyncStorage build uses window.localStorage. Node tests have no window,
// and host multiplayer calls listPlayers() in the background after a guest is admitted.
function memoryAsyncStorage() {
  const map = new Map();
  return {
    getItem: async (key) => (map.has(key) ? map.get(key) : null),
    setItem: async (key, value) => { map.set(String(key), String(value)); },
    removeItem: async (key) => { map.delete(key); },
    getAllKeys: async () => [...map.keys()],
    clear: async () => { map.clear(); },
    multiGet: async (keys) => keys.map((key) => [key, map.has(key) ? map.get(key) : null]),
    multiSet: async (pairs) => { for (const [key, value] of pairs) map.set(String(key), String(value)); },
    multiRemove: async (keys) => { for (const key of keys) map.delete(key); },
  };
}
const asyncStorage = memoryAsyncStorage();
const load = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === '@react-native-async-storage/async-storage') {
    return { __esModule: true, default: asyncStorage };
  }
  return load.apply(this, arguments);
};

for (const f of fs.readdirSync(__dirname).filter((x) => x.endsWith('.test.js'))) require(path.join(__dirname, f));
