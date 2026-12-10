---
component: QR scanner
element: ha-qr-scanner
code:
  - src/components/ha-qr-scanner.ts
figma: "[open]"
related:
  - src/components/ha-secure-connection-alert.record.md
  - src/components/ha-alert.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# QR scanner

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Scans QR codes with the camera, the companion app's scanner or manual input.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **alert**: an `ha-alert` for errors, with a retry button, or for warnings.
2. **video**: the camera image, drawn on a canvas.
3. **spinner**: shown while the camera starts.
4. **camera menu**: an `ha-dropdown` with an `ha-icon-button` to pick a camera, when there is more than one.
5. **manual input**: an `ha-input` and submit button, when the browser has no camera access.

### Statements

**Function** `[review]`

- `function.1` Fires `qr-code-scanned` with the code. A validate function can reject a code and show its message as a warning.
- `function.2` In the companion app with a native scanner, it opens that scanner and renders nothing. Codes that aren't QR codes are reported in the app.
- `function.3` Fires `qr-code-closed` when the app scanner is cancelled, and `qr-code-more-options` when it is closed another way.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: while the camera starts.
- `state.2` Error: the camera image is hidden and a retry button is shown.
- `state.3` Warning: shown over the image after many frames without a QR code.
- `state.4` Without camera access: a secure connection alert on insecure pages, otherwise a not-supported warning, and the manual input.

**Behaviour** `[review]`

- `behaviour.1` Manual input is submitted on Enter, on paste or with the button.

**Content** `[review]`

- `content.1` Texts are localised. Errors from the scanner library are shown as they are.

**Accessibility** `[review]`

- `accessibility.1` The camera button has a localised label.

**Integration** `[review]`

- `integration.1` Talks to the companion app through the external app bus.
- `integration.2` Loads the scanner worker and the ZXing WebAssembly file from `/static/js/`.
- `integration.4` The host is a block and the positioning container, so the warning spans the camera view.
- `integration.5` Mismatch: the camera button uses fixed colours instead of theme tokens.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that loads `qr-scanner` on demand, with a ZXing-based barcode detector.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                       | Reason                                                                                                                            | By             |
| ------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | A ZXing-based barcode detector is loaded       | The BarcodeDetector API isn't in all browsers, and `qr-scanner` falls back to a weaker implementation without it                  | code comment   |
| before record | The WebAssembly file path includes its version | `/static` is cached for a month, and the glue code only works with its own WebAssembly file                                       | code comment   |
| 2026-12-08    | Invalid CSS fixed                              | `:root` changed to `:host`, the host made a block, and the warning width set to 100% because the host is now its containing block | matthiasdebaat |
