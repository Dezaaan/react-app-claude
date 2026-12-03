import { delay, http, HttpResponse } from "msw";

import type { LoginCredentials } from "@/features/auth/types";
import { apiUrl } from "@/shared/api/httpClient";
import {
  getMockNotes,
  MOCK_PASSWORD,
  mockUser,
  ROLE_PERMISSIONS,
} from "./data";
import { mockExports } from "./exports";
import { queryNotes } from "./notesQuery";
import { mockSession } from "./session";

/** The backend's error body: { error: { code, message, details? } }. */
const apiError = (
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => HttpResponse.json({ error: { code, message, details } }, { status });

const unauthorized = () =>
  apiError(401, "UNAUTHORIZED", "Authentication required");

/** GET /notes: one page, or the backend's 400 for an invalid query. */
const notesResponse = (request: Request) => {
  const result = queryNotes(getMockNotes(), new URL(request.url).searchParams);

  if (result.ok) {
    return HttpResponse.json(result.page);
  }

  return apiError(
    400,
    result.code,
    result.message,
    result.code === "VALIDATION_ERROR"
      ? { formErrors: result.formErrors, fieldErrors: result.fieldErrors }
      : undefined,
  );
};

/** The logged-in user, with the mock session's role. */
const currentUser = (email = mockUser.email) => {
  const role = mockSession.getRole();
  return {
    user: { ...mockUser, email, role },
    permissions: ROLE_PERMISSIONS[role],
  };
};

/** Login and refresh: the user, their permissions and a new access token. */
const authResponse = (email = mockUser.email) =>
  HttpResponse.json({
    ...currentUser(email),
    accessToken: mockSession.issueToken(),
    accessTokenExpiresIn: 900,
  });

/**
 * The "happy path" backend used in development and tests. Mirrors the real
 * API: the refresh "cookie" is `mockSession`, and every other route needs
 * `Authorization: Bearer <access token>`.
 */
export const handlers = [
  http.post(apiUrl("/auth/refresh"), () =>
    mockSession.isLoggedIn() ? authResponse() : unauthorized(),
  ),

  http.get(apiUrl("/auth/me"), ({ request }) =>
    mockSession.isAuthorized(request)
      ? HttpResponse.json(currentUser())
      : unauthorized(),
  ),

  // Any email works; the password must be MOCK_PASSWORD ("password").
  http.post(apiUrl("/auth/login"), async ({ request }) => {
    await delay(300);
    const { email, password } = (await request.json()) as LoginCredentials;

    if (!email || !password) {
      return apiError(400, "VALIDATION_ERROR", "Invalid request data", {
        formErrors: [],
        fieldErrors: {
          ...(!email && { email: ["Invalid email address"] }),
          ...(!password && {
            password: ["Too small: expected string to have >=1 characters"],
          }),
        },
      });
    }

    if (password !== MOCK_PASSWORD) {
      return apiError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    mockSession.logIn();
    return authResponse(email);
  }),

  http.post(apiUrl("/auth/logout"), () => {
    mockSession.logOut();
    return new HttpResponse(null, { status: 204 });
  }),

  // Exports, before "/notes" like the real routes.
  http.post(apiUrl("/notes/exports"), async ({ request }) => {
    if (!mockSession.isAuthorized(request)) {
      return unauthorized();
    }

    const { format } = (await request.json()) as { format?: unknown };

    if (format !== "csv" && format !== "json") {
      return apiError(400, "VALIDATION_ERROR", "Invalid request data", {
        formErrors: [],
        fieldErrors: {
          format: ['Invalid option: expected one of "csv"|"json"'],
        },
      });
    }

    const created = mockExports.start(format);

    return created
      ? HttpResponse.json(created, { status: 202 })
      : apiError(
          409,
          "EXPORT_IN_PROGRESS",
          "An export is already in progress; wait for it to finish",
        );
  }),

  http.get(apiUrl("/notes/exports"), ({ request }) =>
    mockSession.isAuthorized(request)
      ? HttpResponse.json({ items: mockExports.list() })
      : unauthorized(),
  ),

  http.post(
    apiUrl("/notes/exports/:id/download-link"),
    ({ request, params }) => {
      if (!mockSession.isAuthorized(request)) {
        return unauthorized();
      }

      const found = mockExports.find(String(params.id));

      if (!found) {
        return apiError(404, "NOT_FOUND", "Export not found");
      }

      if (found.status !== "completed") {
        return apiError(409, "EXPORT_NOT_READY", "The export isn't finished");
      }

      return HttpResponse.json({
        url: `/api/v1/export-files/${found.id}?expires=1796216271&signature=mock`,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      });
    },
  ),

  http.get(apiUrl("/notes"), async ({ request }) => {
    if (!mockSession.isAuthorized(request)) {
      return unauthorized();
    }

    await delay(300);
    return notesResponse(request);
  }),
];

/**
 * Failure cases, layered on top of `handlers` in a test:
 * `server.use(...scenarios["notes-server-error"])`.
 */
export const scenarios = {
  // Start logged out. Ends the mock session once, then the normal handlers
  // take over, so logging in from the form works afterwards.
  "logged-out": [
    http.post(
      apiUrl("/auth/refresh"),
      () => {
        mockSession.logOut();
        return unauthorized();
      },
      { once: true },
    ),
  ],

  // The access token expires before the next notes request: the app
  // refreshes it once and repeats the request, without the user noticing.
  "expired-token": [
    http.get(
      apiUrl("/notes"),
      () => {
        mockSession.expireToken();
        return unauthorized();
      },
      { once: true },
    ),
  ],

  // No response at all, like being offline or the server being down.
  offline: [http.all(apiUrl("/*"), () => HttpResponse.error())],

  // Logged in as a read-only "viewer": notes.view but not notes.edit.
  // Lasts until reset, so logging in again keeps the role.
  viewer: [
    http.post(
      apiUrl("/auth/refresh"),
      () => {
        mockSession.setRole("viewer");
        return authResponse();
      },
      { once: true },
    ),
  ],

  "notes-server-error": [
    http.get(apiUrl("/notes"), () =>
      apiError(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred"),
    ),
  ],

  "notes-forbidden": [
    http.get(apiUrl("/notes"), () =>
      apiError(403, "FORBIDDEN", "Missing notes.view"),
    ),
  ],

  // A download asked for after the file was deleted.
  "export-expired": [
    http.post(apiUrl("/notes/exports/:id/download-link"), () =>
      apiError(
        410,
        "EXPORT_EXPIRED",
        "The export has expired; start a new one",
      ),
    ),
  ],

  "notes-slow": [
    http.get(apiUrl("/notes"), async ({ request }) => {
      await delay(3000);
      return notesResponse(request);
    }),
  ],
};
