import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
for (const file of ["floating-menu-layout.js", "menu-ux.js"]) {
  vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), context);
}
const { applyActionLayout, createActionAnimations } = context.PlumePilotMenuUx;

let mutations = 0;
const tree = { activeElement: null };
const children = [];
function action(id) {
  let hidden = false;
  const button = { focus() { tree.activeElement = button; } };
  const node = {
    id, button,
    get hidden() { return hidden; },
    set hidden(value) { mutations++; hidden = value; },
    get nextElementSibling() { return children[children.indexOf(node) + 1] ?? null; },
    contains(element) { return element === button; },
  };
  children.push(node);
  return node;
}
const tests = action("complete-tests");
const objectives = action("complete-objectives");
const section = { hidden: false, open: false };
const group = {
  children, dataset: { menuGroup: "completion" },
  querySelector(selector) { return children.find(node => selector.includes(node.id)); },
  getRootNode() { return tree; },
  closest() { return section; },
  insertBefore(node, next) {
    mutations++;
    if (node.contains(tree.activeElement)) tree.activeElement = null;
    children.splice(children.indexOf(node), 1);
    children.splice(next ? children.indexOf(next) : children.length, 0, node);
  },
};
const root = { querySelectorAll() { return [group]; } };
objectives.button.focus();
const operation = { id: "first", kind: "objectives", phase: "running" };
applyActionLayout(root, null, operation);
applyActionLayout(root, null, { ...operation, message: "Second objective" });
assert.equal(mutations, 0);
assert.equal(section.open, true);
assert.equal(tree.activeElement, objectives.button);

const reordered = { items: [{ id: "complete-objectives", visible: false }, { id: "complete-tests", visible: true }] };
tests.button.focus();
applyActionLayout(root, reordered, operation);
assert.deepEqual(children, [objectives, tests]);
assert.equal(mutations, 1, "One DOM move reorders the two actions");
assert.equal(tree.activeElement, tests.button, "Reordering restores focus if it moved the focused action");
assert.equal(objectives.hidden, false);
applyActionLayout(root, reordered, null);
assert.equal(objectives.hidden, true);
assert.equal(mutations, 2);

let motionAllowed = true;
const animations = createActionAnimations(() => motionAllowed);
const playing = new Set();
const sprite = { isConnected: true, classList: playing, getAnimations() { return [animation]; } };
playing.contains = playing.has;
playing.remove = playing.delete;
function cssAnimation() {
  return { animationName: "objectives-arrow", ...Promise.withResolvers(), get finished() { return this.promise; } };
}
let animation = cssAnimation();
animations.expectStart(operation.id, sprite, "objectives-arrow");
animations.operationChanged({ newValue: operation });
assert.equal(playing.has("is-playing"), false, "Acquisition alone does not play the sprite");
animations.operationChanged({ oldValue: operation, newValue: { ...operation, message: "Accepted" } });
assert.equal(playing.has("is-playing"), true);
const firstAnimation = animation;
animation = cssAnimation();
animations.play(sprite, "objectives-arrow");
firstAnimation.reject();
await Promise.resolve();
assert.equal(playing.has("is-playing"), true, "Cancellation from an old animation cannot clear a new one");
animation.reject();
await Promise.resolve();
assert.equal(playing.has("is-playing"), false, "Cancellation clears the current animation");
animations.operationChanged({ oldValue: operation, newValue: { ...operation, message: "Progress" } });
assert.equal(playing.has("is-playing"), false);
animations.expectStart(operation.id, sprite, "objectives-arrow");
animations.operationChanged({ oldValue: operation, newValue: null });
animations.operationChanged({ oldValue: operation, newValue: operation });
assert.equal(playing.has("is-playing"), false, "A released lease never leaves a pending animation");
motionAllowed = false;
animations.play(sprite, "objectives-arrow");
assert.equal(playing.has("is-playing"), false);
console.log("PASS: action layout and one-shot animation lifecycle");
