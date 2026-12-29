import type { AuraEvent } from "aura-shared";
import type { Request as ExpressRequest } from "express";
import type { Readable } from "stream";
import { Controller, Get, Produces, Request, Route, Tags } from "tsoa";
import { sseService } from "../services/SseService";

@Route("events")
@Tags("Events")
export class EventsController extends Controller {
  @Get("/")
  @Produces("text/event-stream")
  public async stream(@Request() request: ExpressRequest): Promise<Readable> {
    const response = request.res;
    if (!response) throw new Error("SSE response is unavailable");
    this.setHeader("Content-Type", "text/event-stream");
    this.setHeader("Cache-Control", "no-cache, no-transform");
    this.setHeader("Connection", "keep-alive");
    const stream = sseService.subscribe();
    const close = () => stream.destroy();
    response.once("close", close);
    request.once("aborted", close);
    stream.once("close", () => {
      response.off("close", close);
      request.off("aborted", close);
    });
    return stream;
  }

  @Get("/history")
  public async history(): Promise<AuraEvent[]> {
    return sseService.getHistory();
  }
}
