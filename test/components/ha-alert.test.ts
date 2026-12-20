import { expect, it, vi } from "vitest";
import "../../src/components/ha-alert";

it("uses the current message direction unless the alert has a title", async () => {
  const alert = document.createElement("ha-alert");
  const message = document.createTextNode("Home Assistant הופעל תוך 17 שניות.");
  const action = document.createElement("button");
  action.slot = "action";
  action.textContent = "Show more details";
  alert.append(message, action);
  document.body.append(alert);
  try {
    await alert.updateComplete;
    const container = alert.shadowRoot!.querySelector('[role="alert"]')!;
    await vi.waitFor(() =>
      expect(container.classList.contains("ltr")).toBe(false)
    );

    message.data = "Home Assistant started";
    await vi.waitFor(() =>
      expect(container.classList.contains("ltr")).toBe(true)
    );

    alert.title = "שלום";
    await alert.updateComplete;
    expect(container.classList.contains("ltr")).toBe(false);
  } finally {
    alert.remove();
  }
});
