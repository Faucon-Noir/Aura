/// <reference types="jest" />

import { HelloController } from "../../src/controllers/HelloController";

describe("HelloController", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns hello payload", async () => {
    const controller = new HelloController();

    await expect(controller.getHello()).resolves.toEqual({
      message: "Hello from Aura 🚀",
    });
  });

  it("handles mutation endpoints", async () => {
    const controller = new HelloController();
    const logSpy = jest.spyOn(console, "log").mockImplementation();

    await controller.postHello();
    await controller.putHello();
    await controller.patchHello();
    await controller.delHello();

    expect(logSpy).toHaveBeenNthCalledWith(1, "post");
    expect(logSpy).toHaveBeenNthCalledWith(2, "put");
    expect(logSpy).toHaveBeenNthCalledWith(3, "patch");
    expect(logSpy).toHaveBeenNthCalledWith(4, "delete");
  });
});
