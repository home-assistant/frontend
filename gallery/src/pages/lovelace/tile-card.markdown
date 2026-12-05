---
title: Tile Card
---

## State content from other entities

Combine a tile's state with another entity's state or attribute without creating
a template sensor. String entries keep their existing meaning and refer to the
tile's main entity. An object entry selects another entity, with an optional
`attribute`. Omitting `attribute` displays that entity's state, including its unit.

### Light with power consumption

Show a light's on/off state alongside its measured power, while keeping the
light as the tile's main entity for control. For example, a light with a separate
power sensor can display **On · 8.4 W**.

```yaml
type: tile
entity: light.kitchen
state_content:
  - state
  - entity: sensor.kitchen_light_power
```

### House electricity

Combine live power and energy consumed today: **1,250 W · 8.6 kWh**. The daily
energy value comes from an existing sensor, such as a Utility Meter helper fed by
the house meter's energy counter. The tile displays the values; it does not
calculate the daily total.

```yaml
type: tile
entity: sensor.house_power
name: House electricity
state_content:
  - state
  - entity: sensor.house_energy_today
```

### Fan with room temperature

Show a bedroom fan's state alongside the room temperature from a separate
thermostat's attribute: **On · 24 °C**. The fan remains the tile's main entity for
control.

```yaml
type: tile
entity: fan.four_speed_fan
state_content:
  - state
  - entity: climate.bedroom
    attribute: current_temperature
```

### Behavior and editing

The tile uses each source entity's normal formatting and updates when that
source changes. A missing entity displays “Unavailable”. An absent or hidden
attribute falls back to its source entity's state, matching the state display's
existing behavior. Card actions and features still use the tile's main entity.

In the visual editor, select **Add** under **State content**, then **Add entity**. Select the
entity and optionally an attribute, then select **Add**. Select a chip to edit
it, use its remove button to remove it, or drag it to change the order. The
existing content picker continues to select content from the tile's main entity.
