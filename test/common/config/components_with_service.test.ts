import { describe, it, expect } from "vitest";
import { componentsWithService } from "../../../src/common/config/components_with_service";
import type { HomeAssistant } from "../../../src/types";

describe("componentsWithService", () => {
  it("should return an array of domains with the service", () => {
    const services = {
      domain1: { test_service: {} },
      domain2: { other_service: {} },
    } as unknown as HomeAssistant["services"];
    expect(componentsWithService(services, "test_service")).toEqual([
      "domain1",
    ]);
    expect(componentsWithService(services, "other_service")).toEqual([
      "domain2",
    ]);

    // empty if service is not found
    expect(componentsWithService(services, "another_service")).toEqual([]);
  });
});
