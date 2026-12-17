import { describe, expect, it } from "vitest";
import { readJson } from "@/lib/http";

describe("bounded JSON request parsing", () => {
  it("parses valid JSON within the configured byte limit", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "safe" }),
    });
    await expect(readJson(request, 100)).resolves.toEqual({ value: "safe" });
  });

  it("rejects declared and streamed bodies above the limit", async () => {
    const declared = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-length": "1000" },
      body: "{}",
    });
    const streamed = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ value: "too long" }),
    });
    await expect(readJson(declared, 10)).resolves.toBeNull();
    await expect(readJson(streamed, 5)).resolves.toBeNull();
  });
});
