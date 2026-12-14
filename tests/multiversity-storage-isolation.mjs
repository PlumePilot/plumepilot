import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const bridgeSource = readFileSync(new URL("../bridge.js", import.meta.url), "utf8");

function sourceBetween(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `missing source section: ${start}`);
  return source.slice(from, to);
}

const courseMapHelpers = sourceBetween(
  bridgeSource,
  "  function courseStorageKey(",
  "  let turboTestsStatus",
);
const mixedMap = {
  SAME: "legacy-pegaso",
  "pegaso:SAME": "pegaso",
  "mercatorum:SAME": "mercatorum",
  "utsr:SAME": "utsr",
};
for (const [platformId, expected] of [
  ["pegaso", "pegaso"],
  ["mercatorum", "mercatorum"],
  ["utsr", "utsr"],
]) {
  const context = vm.createContext({ PLATFORM_ID: platformId });
  vm.runInContext(courseMapHelpers, context);
  const scoped = context.currentPlatformCourseMap(mixedMap);
  assert.equal(scoped.SAME, expected);
  assert.equal(Object.keys(scoped).length, 1);
}

const pegasoLegacyContext = vm.createContext({ PLATFORM_ID: "pegaso" });
vm.runInContext(courseMapHelpers, pegasoLegacyContext);
assert.equal(
  pegasoLegacyContext.currentPlatformCourseMap({ SAME: "legacy-pegaso" }).SAME,
  "legacy-pegaso",
  "legacy unqualified course settings must remain available only to Pegaso",
);
const mercatorumLegacyContext = vm.createContext({ PLATFORM_ID: "mercatorum" });
vm.runInContext(courseMapHelpers, mercatorumLegacyContext);
assert.equal(
  mercatorumLegacyContext.currentPlatformCourseMap({ SAME: "legacy-pegaso" }).SAME,
  undefined,
);

console.log("PASS: persisted course preferences are isolated per platform");
