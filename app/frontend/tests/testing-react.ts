import "./dom-setup.ts";
// "/pure" skips Testing Library's automatic hooks; dom-test-hooks.ts does the cleanup.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react/pure";

export { act, cleanup, fireEvent, render, screen, waitFor, within };
