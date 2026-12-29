import { afterEach } from "bun:test";
import { cleanup } from "./testing-react.ts";

/**
 * Unmount React trees between tests in the current module. Components clear
 * their timers when they unmount, so there is nothing to wait for.
 */
export function registerDomTestHooks(): void {
  afterEach(cleanup);
}
