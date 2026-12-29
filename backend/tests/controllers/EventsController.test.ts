/// <reference types="jest" />

import { AuraEventType } from "aura-shared";
import { EventEmitter } from "events";
import type { Request } from "express";
import express from "express";
import http from "http";
import { EventsController } from "../../src/controllers/EventsController";
import { coreEvents } from "../../src/events/coreEvents";
import { RegisterRoutes } from "../../src/routes";
import { sseService } from "../../src/services/SseService";

describe("EventsController", () => {
	it("requires a response and releases the subscription when it closes", async () => {
		const controller = new EventsController();
		const request = new EventEmitter() as Request;
		await expect(controller.stream(request)).rejects.toThrow(
			"response is unavailable",
		);
		const response = new EventEmitter();
		Object.defineProperty(request, "res", { value: response });
		const stream = await controller.stream(request);
		expect(controller.getHeaders()).toEqual({
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
		});
		response.emit("close");
		expect(stream.destroyed).toBe(true);
	});

	it("serves real SSE frames and history through generated routes", async () => {
		const app = express();
		RegisterRoutes(app);
		const server = http.createServer(app);
		await new Promise<void>((resolve) =>
			server.listen(0, "127.0.0.1", resolve),
		);
		const address = server.address();
		if (!address || typeof address === "string")
			throw new Error("Missing test address");
		try {
			await new Promise<void>((resolve, reject) => {
				const request = http.get(
					{ host: "127.0.0.1", port: address.port, path: "/api/events" },
					(response) => {
						expect(response.statusCode).toBe(200);
						expect(response.headers["content-type"]).toContain(
							"text/event-stream",
						);
						let data = "";
						response.on("data", (chunk: Buffer) => {
							data += chunk.toString();
							if (
								data.includes("retry: 5000") &&
								!data.includes("event: aura-event")
							) {
								coreEvents.emitAuraEvent({
									type: AuraEventType.PluginUpdated,
									payload: { id: "ping" },
									timestamp: new Date(),
								});
							}
							if (data.includes("event: aura-event")) {
								expect(data).toContain('"type":"plugin.updated"');
								response.destroy();
								resolve();
							}
						});
						response.on("error", reject);
					},
				);
				request.on("error", reject);
			});
			const history = await new Promise<string>((resolve, reject) => {
				http
					.get(
						{
							host: "127.0.0.1",
							port: address.port,
							path: "/api/events/history",
						},
						(response) => {
							let body = "";
							response.on("data", (chunk: Buffer) => {
								body += chunk.toString();
							});
							response.on("end", () => resolve(body));
							response.on("error", reject);
						},
					)
					.on("error", reject);
			});
			expect(JSON.parse(history)).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						type: AuraEventType.PluginUpdated,
						payload: { id: "ping" },
					}),
				]),
			);
		} finally {
			sseService.closeAll();
			await new Promise<void>((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve())),
			);
		}
	});
});
