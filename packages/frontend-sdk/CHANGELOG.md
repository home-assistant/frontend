# Changelog

## 0.1.0-alpha.0

First alpha release.

- Entity states: `subscribeEntityState` and `subscribeAllEntityStates`, with
  all entity states as a `ReadonlyMap`.
- `EntityStateSubscription` and `EntityStatesSubscription` for elements
  without Lit: they subscribe while the element is connected and follow
  changes to the entity IDs.
- A single entity is `null` while it does not exist and `undefined` while the
  states load. The other variants are `undefined` while the states load.
- Lit decorators in `@home-assistant/frontend-sdk/lit`:
  `consumeEntityState`, `consumeEntityStates` and `consumeAllEntityStates`.
  Like in Home Assistant, `@state()` decides whether the host updates, except
  for `consumeAllEntityStates`, which has `shouldUpdate`.
- Reads entity states from the entity states hub or the `states` context,
  whichever the running Home Assistant offers.
- An error in a callback does not stop other elements from getting the same
  update. It is thrown again on its own, so it still shows in the console.
- `EntityStatesHub`, the type of the entity states hub. The frontend
  implements it, so it only changes in a major version.
