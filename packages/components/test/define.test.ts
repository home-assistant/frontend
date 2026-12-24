import { describe, expect, it } from "vitest";
import { createScopedElementRegistry } from "../src/scoped";
import { define } from "../src/utils/registration/define";

// Home Assistant and custom cards can each ship a copy of the library, so a
// second registration of the same tag must be ignored instead of throwing.
describe("define", () => {
  it("registers an element that is not registered yet", () => {
    class First extends HTMLElement {}
    define("hac-test-first", First);
    expect(customElements.get("hac-test-first")).toBe(First);
  });

  it("keeps the first registration of a tag name", () => {
    class Original extends HTMLElement {}
    class Duplicate extends HTMLElement {}
    define("hac-test-duplicate", Original);
    expect(() => define("hac-test-duplicate", Duplicate)).not.toThrow();
    expect(customElements.get("hac-test-duplicate")).toBe(Original);
  });
});

// An element that renders others into its light DOM needs them in the
// registry of the tree it is in, which is the one it is registered in
describe("createScopedElementRegistry", () => {
  it("registers the dependencies of an element too", () => {
    class Child extends HTMLElement {}
    class Parent extends HTMLElement {}
    const registry = createScopedElementRegistry([
      {
        tagName: "hac-test-parent",
        element: Parent,
        dependencies: [{ tagName: "hac-test-child", element: Child }],
      },
    ]);
    expect(registry.get("hac-test-parent")).toBe(Parent);
    expect(registry.get("hac-test-child")).toBe(Child);
  });
});
