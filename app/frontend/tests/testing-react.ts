import "./dom-setup.ts";
// "/pure" skips Testing Library's automatic hooks; dom-test-hooks.ts does the cleanup.
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react/pure";

export { cleanup, fireEvent, render, screen, waitFor };
