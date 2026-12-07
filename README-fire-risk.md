SMHI Fire Risk Card

Overview

The Fire Risk Card extends the Home Assistant frontend with an interactive visualization of fire risk data provided by the SMHI integration.

The purpose of the card is to make fire risk information easier to interpret by presenting the current risk level and Fire Weather Index (FWI) alongside a map centred on the configured location.

The card supports:

- Displaying the current fire risk level and Fire Weather Index.
- Colour-coded visualization based on the fire risk level.
- An interactive map with zooming and panning.
- Configuration through the dashboard card editor.
- Handling of missing, unknown or unavailable fire risk data.
- Displaying the configured location even when fire risk data is unavailable, provided that valid coordinates are available.

Prerequisites

- Git
- Docker Desktop
- Visual Studio Code
- VS Code Dev Containers extension
- The group’s modified Home Assistant Core repository

Backend repository: https://github.com/ssheloors/core

The modified backend is required when running the frontend with real SMHI data. Demo mode can be used independently of the backend.

Setup and Installation

Clone the frontend repository:

git clone https://github.com/senjakortesaari/frontend.git
cd frontend
git checkout dev

Open the repository in Visual Studio Code:

code .

Open the Command Palette and select Dev Containers: Reopen in Container.

Once the development container has started, install the frontend dependencies:

pnpm install --frozen-lockfile

Running the Frontend

Follow the setup instructions in the backend repository and ensure that Home Assistant Core is running on port 8123.

From the frontend development container, run:

script/develop_and_serve

Wait for the frontend compilation to complete.

Open the modified frontend in a browser at:

http://localhost:8124

Port 8123 serves the backend with its installed frontend, while port 8124 serves the modified frontend implementation.

User Guide

Configure the SMHI Integration

1. Open Home Assistant through the modified frontend.
2. Navigate to Settings > Devices & services.
3. Add or configure the SMHI integration.
4. Select the location for which fire risk information should be retrieved.

Add the Fire Risk Card

1. Open an existing editable dashboard or create a new dashboard.
2. Enter dashboard editing mode.
3. Select Add card.
4. Search for Fire Risk.
5. Select the corresponding SMHI fire risk sensor.
6. Optionally configure a custom card title.
7. Save the card.

Alternatively, the card can be configured manually using YAML:

type: fire-risk
entity: sensor.home
title: Fire Risk

Replace sensor.home with the entity ID of the configured SMHI fire risk sensor.

Interpret Fire Risk Information

The card displays the current fire risk category, the Fire Weather Index and the geographical location associated with the sensor.

The supported risk categories are:

Risk level

Very low

Low

Moderate

High

Very high

Extreme

The map marker and displayed risk level are colour-coded according to the current risk category.

When fire risk data is unknown or unavailable, the card uses a neutral colour and does not display potentially stale Fire Weather Index values. If valid coordinates are still available, the map remains visible.

Demonstration Instructions

Live SMHI Data

1. Start the modified Home Assistant backend.
2. Start the modified frontend.
3. Open http://localhost:8124.
4. Configure the SMHI integration and add the Fire Risk Card.
5. Verify that the map displays the configured location.
6. Inspect the displayed risk level and Fire Weather Index.
7. Interact with the map by zooming and panning.

The displayed fire risk information depends on the data currently provided by SMHI.

Demo Mode with Mock Data

Demo mode allows the Fire Risk Card to be demonstrated without relying on the availability of the external SMHI API.

From the frontend development container, run:

pnpm dev:demo

Open the demo frontend at:

http://localhost:8090

The demo configuration contains a mock fire risk sensor with predefined coordinates, a high fire risk level and a Fire Weather Index of 25.4.

This provides a reproducible demonstration of the card when valid fire risk data is available.

Developer Documentation

Implementation Overview

The frontend implementation separates fire risk data processing from its visual presentation. It reuses existing Home Assistant components rather than introducing a separate map implementation.

File Responsibility
src/data/fire-risk.ts Fire risk types, data validation, availability checks, coordinate extraction and colour mapping.
src/panels/lovelace/cards/hui-fire-risk-card.ts Rendering of fire risk information and the interactive map.
src/panels/lovelace/cards/types.ts Fire Risk Card configuration type.
src/panels/lovelace/create-element/create-card-element.ts Registration of the Fire Risk Card.
src/panels/lovelace/editor/config-elements/hui-fire-risk-card-editor.ts Card configuration and entity selection.
src/panels/lovelace/editor/lovelace-cards.ts Registration of the card in the dashboard card picker.
src/translations/en.json English translation strings.
test/data/fire-risk.test.ts Unit tests for fire risk data processing.

Data Flow

The SMHI backend exposes fire risk information through a Home Assistant sensor entity. The frontend accesses the entity through the existing Home Assistant state interface.

The data processing functions in src/data/fire-risk.ts validate the entity state and attributes before the information is presented by the Fire Risk Card.

The existing ha-map component is reused to display the configured location and its corresponding marker.

Design Changes Since GA3

During GA3, fire risk information was exposed through a weather entity using existing weather fields as placeholders.

In GA4, this approach was replaced with a sensor-based representation and a dedicated dashboard card. This avoids assigning fire risk values to unrelated weather attributes and separates the visualization from the backend data retrieval.

Reusing the existing ha-map component also reduces the amount of custom map functionality that needs to be implemented and maintained.

Testing and Verification

Fire Risk Unit Tests

pnpm test test/data/fire-risk.test.ts

These tests cover risk level validation, colour mapping, coordinate validation, entity availability, Fire Weather Index validation and fire risk entity identification.

Regression Tests

pnpm test test/components/map/ha-map.test.ts test/panels/lovelace/cards/hui-sensor-card.test.ts

These tests cover existing map and sensor card functionality.

Type Checking

Generate the required gallery build files before running the type check:

pnpm exec gulp gather-gallery-pages
pnpm lint:types

Formatting and Linting

The repository provides the following formatting and linting commands:

pnpm lint:prettier
pnpm lint:eslint

Individual changed files can also be checked using:

pnpm exec prettier --check <file>
pnpm exec eslint --max-warnings=0 <file>

Lit Template Analysis

pnpm exec lit-analyzer \
src/panels/lovelace/cards/hui-fire-risk-card.ts \
src/panels/lovelace/editor/config-elements/hui-fire-risk-card-editor.ts

Known Limitations

- The availability of live fire risk information depends on the external SMHI API.
- Fire risk data may be unavailable during certain periods of the year.
- The visualization represents the configured location rather than a geographical fire risk distribution across a larger area.
- The map requires valid latitude and longitude attributes.
- Loading the map background requires access to the map tile service.
- The card currently focuses on current fire risk information rather than visualizing hourly or daily forecasts.

Remaining Work

Potential future improvements outside the current project scope include:

- Visualization of hourly and daily fire risk forecasts.
- Visualization of fire risk across multiple geographical locations.

These improvements are outside the agreed GA4 implementation scope.
