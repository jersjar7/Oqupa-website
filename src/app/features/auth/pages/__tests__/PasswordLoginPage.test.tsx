// @vitest-environment jsdom
// The entry screen after step 6: one door — Google is the obvious action,
// "Continuar con correo" reveals the form. A mismatch offers both ways forward,
// because production hides whether an email has an account.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockAuthService = vi.hoisted(() => ({
  loginWithEmailAndPassword: vi.fn(),
  registerWithEmailAndPassword: vi.fn(),
  saveNewEmailProfile: vi.fn(),
  sendEmailVerificationToCurrentUser: vi.fn(),
  signInWithGoogle: vi.fn(),
  getSignInMethods: vi.fn(),
  finishNewSocialAccount: vi.fn(),
  abandonNewSocialAccount: vi.fn(),
}));

// jsdom has no <dialog>.showModal; the sheet's shell is replaced by one that
// shows its content and exposes the close (×) button.
vi.mock("@/app/components/ui/Modal", () => ({
  default: ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title?: string; children: React.ReactNode }) =>
    isOpen ? (
      <div data-testid="sheet">
        <h2>{title}</h2>
        <button onClick={onClose}>Cerrar</button>
        {children}
      </div>
    ) : null,
}));
vi.mock("@/services/authService", () => ({ authService: mockAuthService }));
// The real module first, so messages added later need no stand-in here.
vi.mock("@/lib/authErrors", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/authErrors")>()),
  getLoginAuthError: vi.fn(() => ({ message: "Credenciales incorrectas" })),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/app/components/ui", () => ({
  Input: ({ label, error, revealToggle: _rt, ...props }: any) => (
    <>
      <input aria-label={label} {...props} />
      {error && <span role="alert">{error}</span>}
    </>
  ),
  Button: ({ children, isLoading, ...props }: any) => (
    <button {...props}>{children}</button>
  ),
}));


// The store the account helper refreshes once the profile is saved.
vi.mock("@/stores/authStore", () => ({
  useAuthStore: { getState: () => ({ refreshUser: () => Promise.resolve(), ensureProfile: () => Promise.resolve() }) },
}))

// Metrics plan A10: the contact-funnel helpers, so these tests see which
// milestones the page reports (the helpers themselves are tested on their own).
const mockFunnel = vi.hoisted(() => ({
  errand: { at: 123 },
  pendingContactErrand: vi.fn(),
  logContactMilestone: vi.fn(),
}));
vi.mock("@/app/features/listings/contactFunnel", () => ({
  CONTACT_GATE_STEPS: {
    signedIn: "signed_in",
    phoneCodeSent: "phone_code_sent",
    phoneVerified: "phone_verified",
    emailVerified: "email_verified",
  },
  pendingContactErrand: mockFunnel.pendingContactErrand,
  logContactMilestone: mockFunnel.logContactMilestone,
}));

const mockNavigate = vi.hoisted(() => vi.fn());
vi.mock("react-router-dom", async (importOriginal) => {
  const mod = await importOriginal<typeof import("react-router-dom")>();
  return { ...mod, useNavigate: () => mockNavigate };
});

import PasswordLoginPage from "../PasswordLoginPage";

function renderPage(entry = "/app/login") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PasswordLoginPage />
    </MemoryRouter>,
  );
}
function openEmail() {
  fireEvent.click(
    screen.getByRole("button", { name: /continuar con correo/i }),
  );
}
/** The terms sheet (clickwrap, 2026-12-12): tick its box, press CONTINUAR. */
function acceptTerms() {
  const sheet = screen.getByTestId("sheet");
  fireEvent.click(within(sheet).getByRole("checkbox"));
  fireEvent.click(within(sheet).getByRole("button", { name: /^continuar$/i }));
}
function fillForm(email = "test@example.com", password = "password123") {
  fireEvent.change(screen.getByRole("textbox", { name: /correo/i }), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText(/contrase/i), {
    target: { value: password },
  });
}

describe("PasswordLoginPage — the entry screen", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers Google first and the email form only on request", () => {
    renderPage();
    expect(
      screen.getByRole("button", { name: /continuar con google/i }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: /continuar con correo/i }),
    ).toBeDefined();
    expect(screen.queryByRole("textbox", { name: /correo/i })).toBeNull();
    expect(screen.queryByText(/enlace mágico/i)).toBeNull();
  });

  it("Google signs in with one click", async () => {
    mockAuthService.signInWithGoogle.mockResolvedValue({ uid: "g" });
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: /continuar con google/i }),
    );
    await waitFor(() =>
      expect(mockAuthService.signInWithGoogle).toHaveBeenCalled(),
    );
  });

  it("email + password sign in", async () => {
    mockAuthService.loginWithEmailAndPassword.mockResolvedValue({ uid: "u" });
    renderPage();
    openEmail();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    await waitFor(() =>
      expect(mockAuthService.loginWithEmailAndPassword).toHaveBeenCalledWith(
        "test@example.com",
        "password123",
      ),
    );
  });

  describe("error handling", () => {
    it("shows error message on failed login", async () => {
      mockAuthService.loginWithEmailAndPassword.mockRejectedValue(
        new Error("auth/wrong-password"),
      );
      renderPage();
      openEmail();
      fillForm();
      fireEvent.submit(document.querySelector("form")!);
      await waitFor(() => {
        expect(screen.getByText("Credenciales incorrectas")).toBeDefined();
      });
    });

    it("shows error toast when login fails", async () => {
      const { toast } = vi.mocked(await import("sonner"));
      mockAuthService.loginWithEmailAndPassword.mockRejectedValue(
        new Error("auth/wrong-password"),
      );
      renderPage();
      openEmail();
      fillForm();
      fireEvent.submit(document.querySelector("form")!);
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith("Credenciales incorrectas");
      });
    });

    it("shows error when getSignInMethods itself throws", async () => {
      mockAuthService.getSignInMethods.mockRejectedValue(
        new Error("network-error"),
      );
      renderPage();
      openEmail();
      fillForm();
      fireEvent.submit(document.querySelector("form")!);
      await waitFor(() => {
        expect(screen.getByText("Credenciales incorrectas")).toBeDefined();
      });
    });
    // ADR-046 #9: "Crea tu cuenta con este correo" creates it right here with
    // what was typed — no second screen, no second password box.
    it("a mismatch offers to create the account with that email, or recover the password", async () => {
      mockAuthService.loginWithEmailAndPassword.mockRejectedValue({
        code: "auth/invalid-credential",
      });
      renderPage();
      openEmail();
      fillForm("ana@example.com");
      fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
      await waitFor(() =>
        expect(screen.getByText(/no coinciden/i)).toBeDefined(),
      );
      expect(
        screen.getByRole("button", { name: /crea tu cuenta con este correo/i }),
      ).toBeDefined();
      expect(
        screen.getAllByRole("link", { name: /olvidaste tu contraseña/i })
          .length,
      ).toBeGreaterThan(0);
    });

    it("other errors show the mapped message", async () => {
      mockAuthService.loginWithEmailAndPassword.mockRejectedValue({
        code: "auth/network-request-failed",
      });
      renderPage();
      openEmail();
      fillForm();
      fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
      await waitFor(() =>
        expect(screen.getByText(/credenciales incorrectas/i)).toBeDefined(),
      );
    });

    it("?correo=1 opens the email form directly", () => {
      renderPage("/app/login?correo=1");
      expect(screen.getByRole("textbox", { name: /correo/i })).toBeDefined();
    });
  });
});

describe("PasswordLoginPage — contact funnel (A10)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFunnel.pendingContactErrand.mockReturnValue(mockFunnel.errand);
  });

  it("Google: reports signed_in for the errand captured before signing in", async () => {
    mockAuthService.signInWithGoogle.mockResolvedValue({ uid: "g" });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /continuar con google/i }));
    await waitFor(() =>
      expect(mockFunnel.logContactMilestone).toHaveBeenCalledWith("signed_in", mockFunnel.errand),
    );
    // Captured before the sign-in, which may already have sent the person back.
    expect(mockFunnel.pendingContactErrand.mock.invocationCallOrder[0]!).toBeLessThan(
      mockAuthService.signInWithGoogle.mock.invocationCallOrder[0]!,
    );
  });

  it("email: reports signed_in after a successful sign-in", async () => {
    mockAuthService.loginWithEmailAndPassword.mockResolvedValue({ uid: "u" });
    renderPage();
    openEmail();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    await waitFor(() =>
      expect(mockFunnel.logContactMilestone).toHaveBeenCalledWith("signed_in", mockFunnel.errand),
    );
  });

  it("reports nothing when signing in fails or is cancelled", async () => {
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/wrong-password" });
    mockAuthService.signInWithGoogle.mockRejectedValue({ code: "auth/popup-closed-by-user" });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /continuar con google/i }));
    openEmail();
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    await waitFor(() => expect(mockAuthService.loginWithEmailAndPassword).toHaveBeenCalled());
    expect(mockFunnel.logContactMilestone).not.toHaveBeenCalled();
  });
});

// Email sign-up fix ("Cámbialo"): confirming a new email ends the session, so
// the person lands here and signs in with the new address and the same password.
describe("PasswordLoginPage — after an email change", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it("opens the email form with the new address filled in and says why", () => {
    renderPage("/app/login?correo=1&cambio=1&email=bien%40x.com");
    expect((screen.getByRole("textbox", { name: /correo/i }) as HTMLInputElement).value).toBe("bien@x.com");
    expect(screen.getByText("Tu correo cambió. Entra con tu nuevo correo y tu contraseña.")).toBeDefined();
  });

  it("forgets the pending change once it has been offered", () => {
    sessionStorage.setItem("oqupa_email_change_v1", JSON.stringify({ email: "bien@x.com", at: Date.now() }));
    renderPage("/app/login?correo=1&cambio=1&email=bien%40x.com");
    expect(sessionStorage.getItem("oqupa_email_change_v1")).toBeNull();
  });

  it("a plain ?email= prefills without the message", () => {
    renderPage("/app/login?correo=1&email=a%40b.co");
    expect((screen.getByRole("textbox", { name: /correo/i }) as HTMLInputElement).value).toBe("a@b.co");
    expect(screen.queryByText(/tu correo cambió/i)).toBeNull();
  });
});

describe("PasswordLoginPage — feature audit 2026-11-02", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
    mockAuthService.registerWithEmailAndPassword.mockResolvedValue({ uid: "new" });
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined);
  });

  async function mismatch(email: string, password: string) {
    renderPage();
    openEmail();
    fillForm(email, password);
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    await waitFor(() => expect(screen.getByText(/no coinciden/i)).toBeDefined());
  }

  // ADR-046 #8: the line stays on this door for existing accounts; a new
  // account gets the terms sheet (clickwrap). "privacidad" in lower case,
  // as on every page now (Jerson, 2026-12-12).
  it("says what continuing accepts, with both links, under the buttons", () => {
    renderPage();
    expect(screen.getByTestId("terms-line").textContent).toBe(
      "Al continuar aceptas los Términos y la Política de privacidad de Oqupa.",
    );
    expect(screen.getByRole("link", { name: "Términos" }).getAttribute("href")).toBe("/terms");
    expect(screen.getByRole("link", { name: "Política de privacidad" }).getAttribute("href")).toBe("/privacy");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("speaks to everyone: ¿Primera vez en Oqupa?", () => {
    renderPage();
    expect(screen.getByRole("link", { name: /primera vez en oqupa\? crea tu cuenta/i })).toBeDefined();
    expect(screen.queryByText(/nueva en oqupa/i)).toBeNull();
  });

  it("creates the account in place with what was typed, then asks for the email link", async () => {
    await mismatch("nueva@example.com", "Contraseña 1!");
    fireEvent.click(screen.getByRole("button", { name: /crea tu cuenta con este correo/i }));
    // Clickwrap: nothing is created until the terms sheet is accepted.
    expect(mockAuthService.registerWithEmailAndPassword).not.toHaveBeenCalled();
    acceptTerms();
    await waitFor(() =>
      expect(mockAuthService.registerWithEmailAndPassword).toHaveBeenCalledWith(
        "nueva@example.com", "Contraseña 1!", { termsAccepted: true },
      ),
    );
    await waitFor(() => expect(mockAuthService.sendEmailVerificationToCurrentUser).toHaveBeenCalled());
    expect(mockNavigate).toHaveBeenCalledWith("/app/verify", { replace: true });
  });

  it("a password that does not meet the rule names what it is missing, and creates nothing", async () => {
    await mismatch("nueva@example.com", "abcdefg1");
    fireEvent.click(screen.getByRole("button", { name: /crea tu cuenta con este correo/i }));
    await waitFor(() =>
      expect(screen.getByText("Para crear tu cuenta, tu contraseña necesita una mayúscula y un símbolo.")).toBeDefined(),
    );
    expect(mockAuthService.registerWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it("an address that turns out to exist reads as a mismatch, with recovery offered", async () => {
    mockAuthService.registerWithEmailAndPassword.mockRejectedValue({ code: "auth/email-already-in-use" });
    await mismatch("ana@example.com", "Contraseña 1!");
    fireEvent.click(screen.getByRole("button", { name: /crea tu cuenta con este correo/i }));
    acceptTerms();
    await waitFor(() => expect(mockAuthService.registerWithEmailAndPassword).toHaveBeenCalled());
    // The message renders after the rejection settles — wait for it (raced on the CI runner, 2026-12-17).
    expect(await screen.findByText(/no coinciden/i, {}, { timeout: 5000 })).toBeDefined();
    expect(screen.getAllByRole("link", { name: /olvidaste tu contraseña/i }).length).toBeGreaterThan(0);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe("PasswordLoginPage — offline when 'Crea tu cuenta con este correo' creates it", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
    mockAuthService.registerWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error("offline"), { code: "unavailable", profileSaveFailed: true }),
    );
    mockAuthService.saveNewEmailProfile.mockResolvedValue(undefined);
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined);
  });

  it("stays, says why, and Reintentar finishes it", async () => {
    renderPage();
    openEmail();
    fillForm("nueva@example.com", "Contraseña 1!");
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /crea tu cuenta con este correo/i }));
    acceptTerms();
    fireEvent.click(await screen.findByRole("button", { name: /reintentar/i }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/app/verify", { replace: true }));
    expect(mockAuthService.sendEmailVerificationToCurrentUser).toHaveBeenCalled();
  });
});

// Hostile review 2026-11-02, item 6 — same two lines as the app, on every
// mismatch (reveals nothing, ADR-026).
describe("PasswordLoginPage — how password-less accounts get in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
  });
  it("the mismatch mentions Google and the email link", async () => {
    renderPage();
    openEmail();
    fillForm("ana@example.com", "Algo123!");
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    await waitFor(() => expect(screen.getByText(/no coinciden/i)).toBeDefined());
    // Second review 2026-11-02, item 6: the same words as the app.
    expect(screen.getByText(/¿Entraste antes con Google o Apple\?/)).toBeDefined();
    expect(screen.getByText(/entrabas con enlace por correo/i)).toBeDefined();
  });
});

// Second review 2026-11-02, item 6: a failure after "Crea tu cuenta con este
// correo" that is not about the address or password is said on its own.
describe("PasswordLoginPage — a connection failure after creating in place", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
    mockAuthService.registerWithEmailAndPassword.mockRejectedValue({ code: "auth/network-request-failed" });
  });
  it("is said alone, without the create button and hints", async () => {
    renderPage();
    openEmail();
    fillForm("nueva@example.com", "Contraseña 1!");
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /crea tu cuenta con este correo/i }));
    acceptTerms();
    await waitFor(() => expect(screen.getByText(/conexión a internet/i)).toBeDefined());
    expect(screen.queryByRole("button", { name: /crea tu cuenta con este correo/i })).toBeNull();
    expect(screen.queryByText(/Google o Apple/)).toBeNull();
  });
});

// Clickwrap (Jerson, 2026-12-12): this door has no box, but a sign-in that
// would create a NEW account stops at the same box in a sheet.
describe("PasswordLoginPage — a new account asks for the terms first", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService.finishNewSocialAccount.mockResolvedValue({ uid: "g" });
    mockAuthService.abandonNewSocialAccount.mockResolvedValue(undefined);
  });

  async function newGoogleAccount() {
    const { TermsRequiredError: Real } = await import("@/lib/termsAcceptance");
    mockAuthService.signInWithGoogle.mockRejectedValue(new Real("google", "nueva@gmail.com"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /continuar con google/i }));
    return screen.findByTestId("sheet", {}, { timeout: 5000 });
  }

  it("an existing Google account signs in with no sheet", async () => {
    mockAuthService.signInWithGoogle.mockResolvedValue({ uid: "old" });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /continuar con google/i }));
    await waitFor(() => expect(mockFunnel.logContactMilestone).toHaveBeenCalled());
    expect(screen.queryByTestId("sheet")).toBeNull();
    expect(mockAuthService.signInWithGoogle).toHaveBeenCalledWith();
  });

  it("a new Google account shows the box, unticked, with the address; CONTINUAR waits for it", async () => {
    const sheet = await newGoogleAccount();
    expect(within(sheet).getByText("Crea tu cuenta")).toBeDefined();
    expect(within(sheet).getByText(/nueva@gmail\.com/)).toBeDefined();
    const box = within(sheet).getByRole("checkbox");
    expect(box.getAttribute("aria-checked")).toBe("false");
    const cont = within(sheet).getByRole("button", { name: /^continuar$/i }) as HTMLButtonElement;
    expect(cont.disabled).toBe(true);
    fireEvent.click(cont);
    expect(mockAuthService.finishNewSocialAccount).not.toHaveBeenCalled();
    fireEvent.click(box);
    expect(cont.disabled).toBe(false);
  });

  it("accepted: the held account is created, and the sign-in counted", async () => {
    await newGoogleAccount();
    acceptTerms();
    // CI runners are slow here (failed at the 1 s default on 2026-12-13); same expectation, longer wait.
    await waitFor(() => expect(mockAuthService.finishNewSocialAccount).toHaveBeenCalledOnce(), { timeout: 5000 });
    expect(mockFunnel.logContactMilestone).toHaveBeenCalledWith("signed_in", mockFunnel.errand);
    expect(mockAuthService.abandonNewSocialAccount).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("sheet")).toBeNull(), { timeout: 5000 });
  });

  it("Cancelar creates nothing and undoes the sign-in", async () => {
    const sheet = await newGoogleAccount();
    fireEvent.click(within(sheet).getByRole("button", { name: /cancelar/i }));
    await waitFor(() => expect(mockAuthService.abandonNewSocialAccount).toHaveBeenCalledOnce());
    expect(mockAuthService.finishNewSocialAccount).not.toHaveBeenCalled();
    expect(screen.queryByTestId("sheet")).toBeNull();
  });

  async function newGoogleAccountPage() {
    const { TermsRequiredError: Real } = await import("@/lib/termsAcceptance");
    mockAuthService.signInWithGoogle.mockRejectedValue(new Real("google", "nueva@gmail.com"));
    const page = renderPage();
    fireEvent.click(screen.getByRole("button", { name: /continuar con google/i }));
    await screen.findByTestId("sheet");
    return page;
  }

  it("leaving the page with the sheet open undoes the sign-in", async () => {
    const page = await newGoogleAccountPage();
    page.unmount();
    await waitFor(() => expect(mockAuthService.abandonNewSocialAccount).toHaveBeenCalledOnce());
  });

  // Hostile review round 3: Back during the create must not delete the
  // sign-in under the profile being saved.
  it("leaving the page while CONTINUAR is creating the account undoes nothing", async () => {
    mockAuthService.finishNewSocialAccount.mockReturnValue(new Promise(() => {}));
    const page = await newGoogleAccountPage();
    acceptTerms();
    // Up to 5 s: under full-suite load the call lands after waitFor's default 1 s (same as the test above it).
    await waitFor(() => expect(mockAuthService.finishNewSocialAccount).toHaveBeenCalledOnce(), { timeout: 5000 });
    page.unmount();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockAuthService.abandonNewSocialAccount).not.toHaveBeenCalled();
  });

  it("closing the sheet any other way is a no too", async () => {
    const sheet = await newGoogleAccount();
    fireEvent.click(within(sheet).getByRole("button", { name: /cerrar/i }));
    await waitFor(() => expect(mockAuthService.abandonNewSocialAccount).toHaveBeenCalledOnce());
    expect(mockAuthService.finishNewSocialAccount).not.toHaveBeenCalled();
  });

  it("a failed creation undoes the held sign-in and says so", async () => {
    mockAuthService.finishNewSocialAccount.mockRejectedValue(new Error("denied"));
    await newGoogleAccount();
    acceptTerms();
    await waitFor(() => expect(mockAuthService.abandonNewSocialAccount).toHaveBeenCalledOnce());
  });

  it("\"Crea tu cuenta con este correo\" declined creates nothing", async () => {
    mockAuthService.loginWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
    renderPage();
    openEmail();
    fillForm("nueva@example.com", "Contraseña 1!");
    fireEvent.click(screen.getByRole("button", { name: /^continuar$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /crea tu cuenta con este correo/i }));
    const sheet = screen.getByTestId("sheet");
    // The sign-in only failed (maybe a wrong password on a real account):
    // the sheet never claims there is no account.
    expect(within(sheet).queryByText(/Aún no hay una cuenta/)).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: /cancelar/i }));
    expect(screen.queryByTestId("sheet")).toBeNull();
    expect(mockAuthService.registerWithEmailAndPassword).not.toHaveBeenCalled();
    expect(mockAuthService.abandonNewSocialAccount).not.toHaveBeenCalled();
  });
});
