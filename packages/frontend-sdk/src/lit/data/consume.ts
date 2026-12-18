import type { ReactiveElement } from "lit";
import {
  type SubscriptionOptions,
  SubscriptionController,
} from "./subscription-controller";

interface FieldTypeError<T> {
  message: "The field type does not accept the value";
  value: T;
}

// Decorators can only reject a field through their return type, like
// `@consume` from @lit/context does. Private fields cannot be checked.
type FieldMustAccept<
  Proto,
  Key extends PropertyKey,
  T,
> = Key extends keyof Proto
  ? [T | undefined] extends [Proto[Key]]
    ? undefined
    : FieldTypeError<T>
  : undefined;

/**
 * A field decorator that keeps the field set to a value of type `T`, or
 * `undefined` while there is none. Works with TypeScript's
 * `experimentalDecorators` and with standard decorators.
 */
export interface ConsumeDecorator<T> {
  <Proto extends ReactiveElement, Key extends PropertyKey>(
    proto: Proto,
    name: Key
  ): FieldMustAccept<Proto, Key, T>;
  <C extends ReactiveElement, V>(
    target: ClassAccessorDecoratorTarget<C, V> | undefined,
    context:
      ClassFieldDecoratorContext<C, V> | ClassAccessorDecoratorContext<C, V>
  ): [T | undefined] extends [V] ? undefined : FieldTypeError<T>;
}

export const resolveAtPath = (
  host: object,
  path: readonly string[]
): unknown => {
  let current: unknown = host;
  for (const segment of path) {
    if (current === null || current === undefined) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
};

/**
 * Creates a decorator that sets the field to every value. Whether the host
 * updates is up to the field, like with `@state()`, unless `afterAssign`
 * requests an update itself.
 */
export const createConsumeDecorator = <K, T>(
  options: Omit<SubscriptionOptions<K, T>, "key" | "assign"> & {
    key: (host: object) => K | undefined;
    afterAssign?: (
      host: ReactiveElement,
      name: PropertyKey,
      value: T | undefined,
      previousValue: T | undefined
    ) => void;
  }
): ConsumeDecorator<T> =>
  ((
    target: unknown,
    nameOrContext:
      PropertyKey | ClassFieldDecoratorContext | ClassAccessorDecoratorContext
  ): void => {
    const addController = (
      host: ReactiveElement,
      name: PropertyKey,
      set: (value: T | undefined) => void
    ) => {
      let previousValue: T | undefined;
      return new SubscriptionController<K, T>(host, {
        ...options,
        key: () => options.key(host),
        assign: (value) => {
          const previous = previousValue;
          previousValue = value;
          set(value);
          options.afterAssign?.(host, name, value, previous);
        },
      });
    };

    if (typeof nameOrContext === "object") {
      const context = nameOrContext;
      context.addInitializer(function (this: unknown) {
        const host = this as ReactiveElement;
        addController(host, context.name, (value) =>
          context.access.set(host, value)
        );
      });
      return;
    }
    (
      (target as ReactiveElement).constructor as typeof ReactiveElement
    ).addInitializer((element) => {
      addController(element, nameOrContext, (value) => {
        (element as unknown as Record<PropertyKey, unknown>)[nameOrContext] =
          value;
      });
    });
  }) as ConsumeDecorator<T>;
