// ECMA-262 keyed collections, getOrInsert and getOrInsertComputed.
// Install only in the isolated parser document and worker. Firefox 140
// already provides Math.sumPrecise. Older Chromium requires separate review.
function collectionMethods(prototype, weak = false) {
  const has = Function.call.bind(prototype.has);
  const get = Function.call.bind(prototype.get);
  const set = Function.call.bind(prototype.set);
  // Older Gecko cannot store symbols as weak keys at all. Never emulate
  // weak storage with a strong map. All PDF.js weak keys here are objects.
  let weakSymbols = false;
  if (weak) {
    try {
      set(new WeakMap(), Symbol(), true);
      weakSymbols = true;
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
  }
  const keyFor = key => !weak && key === 0 ? 0 : key;
  return {
    getOrInsert(key, value) {
      key = keyFor(key);
      if (has(this, key)) return get(this, key);
      set(this, key, value);
      return value;
    },
    getOrInsertComputed(key, callback) {
      key = keyFor(key);
      const present = has(this, key); // Native receiver check.
      if (weak && (typeof key === "symbol" ? (!weakSymbols || Symbol.keyFor(key) !== undefined) :
          (key === null || (typeof key !== "object" && typeof key !== "function")))) {
        throw new TypeError("Invalid weak key");
      }
      if (typeof callback !== "function") throw new TypeError("Expected a callable");
      if (present) return get(this, key);
      const value = callback(key);
      set(this, key, value); // Spec replaces an entry inserted by the callback.
      return value;
    },
  };
}

export function installCollectionMethods() {
  for (const [type, weak] of [[Map, false], [WeakMap, true]]) {
    for (const [name, value] of Object.entries(collectionMethods(type.prototype, weak))) {
      if ((weak && name === "getOrInsert") || typeof type.prototype[name] === "function") continue;
      Object.defineProperty(type.prototype, name, { value, writable: true, configurable: true });
    }
  }
}
