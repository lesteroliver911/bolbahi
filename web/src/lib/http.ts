import { NextResponse } from "next/server";
import { HttpError } from "./engine/types";

export function route<T>(fn: () => T | Promise<T>) {
  return async () => {
    try {
      return NextResponse.json(await fn());
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      return NextResponse.json({ error: "server error" }, { status: 500 });
    }
  };
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "invalid JSON body");
  }
}

export const fail = (e: unknown) =>
  e instanceof HttpError
    ? NextResponse.json({ error: e.message }, { status: e.status })
    : NextResponse.json({ error: "server error" }, { status: 500 });
