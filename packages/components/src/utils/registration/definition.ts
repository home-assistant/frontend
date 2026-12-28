/**
 * An element to register: its tag name and its class. The `scoped` entry
 * point of an element exports one, e.g. `hacCard`.
 */
export interface ElementDefinition<
  E extends CustomElementConstructor = CustomElementConstructor,
> {
  readonly tagName: string;
  readonly element: E;
  /**
   * Elements it renders into its light DOM, which use the registry of the
   * tree it is in. They are registered along with it.
   */
  readonly dependencies?: readonly ElementDefinition[];
}
