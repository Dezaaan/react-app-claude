import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { exportPolling } from "@/features/noteExports/api/noteExportsQueries";

import { browserDownload } from "@/features/noteExports/helpers/browserDownload";
import { systemNotification } from "@/features/noteExports/helpers/systemNotification";
import { mockExports } from "@/mocks/exports";
import { scenarios } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { apiUrl } from "@/shared/api/httpClient";
import { LOAD_TIMEOUT, renderApp } from "@/test/utils";
import { HttpResponse } from "msw";

// The whole flow in the real app, against the mock backend. Its exports
// move on each time the list is polled, so one is ready two polls after it
// starts. Tests poll faster than the app's 2 seconds.
const EXPORT_DONE = { timeout: 4_000 };
const TEST_POLL_INTERVAL_MS = 300;
const APP_POLL_INTERVAL_MS = exportPolling.intervalMs;

const exportButton = () =>
  screen.findByRole(
    "button",
    { name: /Export notes|Exporting…/ },
    LOAD_TIMEOUT,
  );

/** The toasts' corner (the notes table has a status line of its own). */
const toasts = () =>
  within(screen.getByRole("region", { name: "Notifications" }));

const bell = () => screen.getByRole("button", { name: /^Notifications/ });

const startExport = async (format: "CSV" | "JSON" = "CSV") => {
  await userEvent.click(await exportButton());
  await userEvent.click(
    screen.getByRole("button", { name: new RegExp(`Export as ${format}`) }),
  );
};

describe("Notes export", () => {
  beforeEach(() => {
    exportPolling.intervalMs = TEST_POLL_INTERVAL_MS;
  });

  afterEach(() => {
    exportPolling.intervalMs = APP_POLL_INTERVAL_MS;
  });

  it("shows progress under the bell, then tells the user it's ready", async () => {
    const download = vi
      .spyOn(browserDownload, "start")
      .mockImplementation(() => {});
    const notify = vi
      .spyOn(systemNotification, "show")
      .mockImplementation(() => {});
    renderApp("/notes");

    await startExport();

    // The panel opens on its own to show the new export.
    const panel = await screen.findByRole("region", { name: "Exports" });
    expect(
      within(panel).getByRole("article", { name: "Notes export (CSV)" }),
    ).toBeInTheDocument();
    expect(await exportButton()).toBeDisabled();
    expect(await exportButton()).toHaveTextContent("Exporting…");
    expect(bell()).toHaveAccessibleName("Notifications, 1 export in progress");

    // Halfway: 600 of the mock's 1,200 notes.
    expect(
      await within(panel).findByText(
        "600 of 1,200 notes · 50%",
        {},
        EXPORT_DONE,
      ),
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("progressbar", {
        name: "Notes export (CSV) progress",
      }),
    ).toHaveAttribute("value", "50");

    // Done: a toast, and a system notification for a background tab.
    const toast = await toasts().findByRole("status", {}, EXPORT_DONE);
    expect(toast).toHaveTextContent("Your notes export is ready");
    expect(notify).toHaveBeenCalledWith(
      "Your notes export is ready",
      expect.stringMatching(/^notes-\d{4}-\d{2}-\d{2}\.csv · 412 KB$/),
    );
    expect(within(panel).getByText("Ready · 412 KB")).toBeInTheDocument();
    expect(await exportButton()).toBeEnabled();

    await userEvent.click(
      within(toast).getByRole("button", { name: "Download" }),
    );

    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(
        expect.stringMatching(
          /\/api\/v1\/export-files\/[\w-]+\?expires=\d+&signature=mock$/,
        ),
      ),
    );
  });

  it("badges the bell when an export finishes while the panel is closed", async () => {
    vi.spyOn(systemNotification, "show").mockImplementation(() => {});
    const download = vi
      .spyOn(browserDownload, "start")
      .mockImplementation(() => {});
    renderApp("/notes");

    await startExport("JSON");
    await screen.findByRole("region", { name: "Exports" });
    await userEvent.click(bell());
    expect(
      screen.queryByRole("region", { name: "Exports" }),
    ).not.toBeInTheDocument();

    await waitFor(
      () => expect(bell()).toHaveAccessibleName("Notifications, 1 ready"),
      EXPORT_DONE,
    );
    expect(within(bell()).getByText("1")).toBeInTheDocument();

    // Opening the panel shows it, with its own Download button.
    await userEvent.click(bell());
    expect(bell()).toHaveAccessibleName("Notifications");
    const panel = screen.getByRole("region", { name: "Exports" });
    await userEvent.click(
      within(panel).getByRole("button", { name: /^Download notes-.*\.json$/ }),
    );

    await waitFor(() => expect(download).toHaveBeenCalledOnce());
  });

  it("tells the user when an export fails", async () => {
    vi.spyOn(systemNotification, "show").mockImplementation(() => {});
    mockExports.setOutcome("failed");
    renderApp("/notes");

    await startExport();

    const alert = await toasts().findByRole("alert", {}, EXPORT_DONE);
    expect(alert).toHaveTextContent("Your notes export failed");
    expect(
      within(screen.getByRole("region", { name: "Exports" })).getByText(
        "Failed. Please export again.",
      ),
    ).toBeInTheDocument();
  });

  it("explains that only one export can run at a time", async () => {
    server.use(
      http.post(apiUrl("/notes/exports"), () =>
        HttpResponse.json(
          {
            error: {
              code: "EXPORT_IN_PROGRESS",
              message:
                "An export is already in progress; wait for it to finish",
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderApp("/notes");

    await startExport();

    expect(await toasts().findByRole("alert")).toHaveTextContent(
      "An export is already running. You can follow it under the bell icon.",
    );
  });

  it("disables Export while an export from earlier is still running", async () => {
    mockExports.start("csv");
    renderApp("/notes");

    await waitFor(async () => expect(await exportButton()).toBeDisabled());
    expect(bell()).toHaveAccessibleName("Notifications, 1 export in progress");
  });

  it("says when a finished export has expired", async () => {
    vi.spyOn(systemNotification, "show").mockImplementation(() => {});
    const download = vi
      .spyOn(browserDownload, "start")
      .mockImplementation(() => {});
    server.use(...scenarios["export-expired"]);
    renderApp("/notes");

    await startExport();
    const panel = await screen.findByRole("region", { name: "Exports" });
    const button = await within(panel).findByRole(
      "button",
      { name: /^Download/ },
      EXPORT_DONE,
    );
    await userEvent.click(button);

    expect(await toasts().findByRole("alert")).toHaveTextContent(
      "This export has expired. Please export again.",
    );
    expect(download).not.toHaveBeenCalled();
  });

  it("shows an empty panel before the first export", async () => {
    renderApp("/notes");
    await exportButton();

    await userEvent.click(bell());

    expect(
      screen.getByText(
        "No exports yet. Export your notes from the Notes page.",
      ),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("region", { name: "Exports" }),
    ).not.toBeInTheDocument();
    expect(bell()).toHaveFocus();
  });
});
