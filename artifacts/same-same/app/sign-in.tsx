import { useSSO } from "@clerk/expo";
/**
 * Email code must use the *legacy* SignIn / SignUp resources.
 * `@clerk/expo`'s default `useSignIn` returns SignInFuture, which has
 * `emailCode.sendCode()` — not `prepareFirstFactor` / `supportedFirstFactors`.
 * Calling the legacy methods on Future threw, and the empty catch made Send
 * look like a silent failure in Expo Go.
 */
import { useSignIn, useSignUp } from "@clerk/expo/legacy";
import * as AuthSession from "expo-auth-session";
import Constants from "expo-constants";
import * as ExpoLinking from "expo-linking";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Screen, type ScreenScroll } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { isExpoGo } from "@/config/env";
import {
  AGE_CONFIRM_LABEL,
  AGE_CONFIRM_MARKER,
  AGE_CONFIRM_REQUIRED,
  PRIVACY_POLICY_URL,
  canCreateAccount,
} from "@/core/ageConfirm";
import {
  completeOAuthSession,
  markOAuthFlowFinished,
  markOAuthFlowStarted,
} from "@/core/oauthSignIn";
import { navigateToSignedInGate } from "@/core/postSignIn";
import { sceneFor } from "@/data/scenes";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { clerkErrorCode, clerkErrorMessage } from "@/lib/clerkError";
import { colors, radius, space, type } from "@/theme";

WebBrowser.maybeCompleteAuthSession();

/**
 * Where Google sends the person back after OAuth.
 *
 * In Expo Go we must NOT use the Play package scheme
 * (`echo.samewaveripple.app://…`) — Android hands that to the installed
 * SameWave app. Expo Go gets an `exp://` / `exps://` redirect instead.
 * That URL must also be allowlisted in the Clerk Dashboard (Native
 * applications → Redirect URLs). Production / dev builds keep the package scheme.
 */
function redirectUrl(): string {
  const forced = (process.env.EXPO_PUBLIC_CLERK_SSO_REDIRECT ?? "").trim();
  if (forced) return forced;
  if (Platform.OS === "web") return AuthSession.makeRedirectUri({ path: "callback" });
  if (isExpoGo()) {
    return AuthSession.makeRedirectUri({ path: "callback" });
  }
  const scheme =
    (Platform.OS === "ios"
      ? Constants.expoConfig?.ios?.bundleIdentifier
      : Constants.expoConfig?.android?.package) ?? "echo.samewaveripple.app";
  return AuthSession.makeRedirectUri({ scheme, path: "callback", preferLocalhost: false });
}

/** Satisfy Clerk's required-password rule without asking the person for one. */
function ephemeralPassword(): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  let out = "Sw1!";
  for (let i = 0; i < 24; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]!;
  }
  return out;
}

type EmailStep = "email" | "code";
type EmailFlow = "signIn" | "signUp";

export default function SignInScreen() {
  const router = useRouter();
  const app = useAppState();
  const session = useSession();
  const sessionStatusRef = useRef(session.status);
  sessionStatusRef.current = session.status;
  const { startSSOFlow } = useSSO();
  const { isLoaded: signInLoaded, signIn, setActive: setActiveFromSignIn } = useSignIn();
  const { isLoaded: signUpLoaded, signUp, setActive: setActiveFromSignUp } = useSignUp();
  const setActive = setActiveFromSignIn ?? setActiveFromSignUp;
  const isLoaded = signInLoaded && signUpLoaded;

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [emailStep, setEmailStep] = useState<EmailStep>("email");
  const [emailFlow, setEmailFlow] = useState<EmailFlow>("signIn");
  const [showEmail, setShowEmail] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  /** Android Expo Go ignores app.json adjustResize — pad the bottom-pinned card up. */
  const [androidKeyboardPad, setAndroidKeyboardPad] = useState(0);
  const scrollRef = useRef<ScreenScroll | null>(null);
  const inExpoGo = isExpoGo();

  const enterSignedInGate = useCallback(async () => {
    return navigateToSignedInGate({
      router,
      readStatus: () => sessionStatusRef.current,
      ready: app.ready,
      country: app.country,
    });
  }, [app.country, app.ready, router]);

  // Android opens the sign-in page faster if the browser is already awake.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync().catch(() => undefined);
    return () => {
      void WebBrowser.coolDownAsync().catch(() => undefined);
    };
  }, []);

  // Expo Go Android: lift the flex-end card by the keyboard height and scroll it into view.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      setAndroidKeyboardPad(event.endCoordinates.height);
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: 99999, animated: true });
      });
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setAndroidKeyboardPad(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (__DEV__) {
      console.log(
        "[sign-in] OAuth redirectUrl =",
        redirectUrl(),
        "isExpoGo =",
        inExpoGo,
        "expoVersion =",
        Constants.expoVersion,
        "executionEnvironment =",
        Constants.executionEnvironment,
        "appOwnership =",
        Constants.appOwnership,
      );
    }
  }, [inExpoGo]);

  const signInWithGoogle = async () => {
    if (busy) return;
    if (!canCreateAccount(ageConfirmed)) {
      setProblem(AGE_CONFIRM_REQUIRED);
      return;
    }
    setBusy(true);
    setProblem(null);
    const oauthRedirect = redirectUrl();
    markOAuthFlowStarted();
    try {
      const flow = await startSSOFlow({
        strategy: "oauth_google",
        redirectUrl: oauthRedirect,
      });
      const activate = flow.setActive ?? setActive;
      const finished = await completeOAuthSession(
        {
          createdSessionId: flow.createdSessionId,
          setActive: flow.setActive,
          signIn: flow.signIn,
          signUp: flow.signUp,
          authSessionResult: flow.authSessionResult,
        },
        oauthRedirect,
        activate,
      );
      if (finished) {
        const navigated = await enterSignedInGate();
        if (!navigated) {
          setProblem("Sign-in didn't finish. Please try again.");
        }
      } else {
        setProblem("Sign-in didn't finish. Please try again.");
      }
    } catch (err) {
      console.warn("[sign-in] Google SSO failed", err);
      setProblem(clerkErrorMessage(err, "We couldn't sign in just now. Please try again."));
    } finally {
      markOAuthFlowFinished();
      setBusy(false);
    }
  };

  const beginSignUpWithEmailCode = async (identifier: string) => {
    if (!canCreateAccount(ageConfirmed)) {
      throw new Error(AGE_CONFIRM_REQUIRED);
    }
    if (!signUp) throw new Error("Sign-up is not ready yet.");
    // This Clerk instance requires a password at sign-up. Email code is still
    // the first factor for sign-in; we mint a one-time password the person
    // never sees so create() succeeds without a dashboard change.
    await signUp.create({
      emailAddress: identifier,
      password: ephemeralPassword(),
    });
    await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
    setEmailFlow("signUp");
    setEmailStep("code");
    setCode("");
  };

  const sendEmailCode = async () => {
    if (busy || !isLoaded || !signIn) return;
    const identifier = email.trim().toLowerCase();
    if (!identifier.includes("@")) {
      setProblem("Enter your email address.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      console.log("[sign-in] email code: create sign-in for", identifier);
      const created = await signIn.create({ identifier });
      const factor = created.supportedFirstFactors?.find(
        (item) => item.strategy === "email_code" && "emailAddressId" in item,
      ) as { strategy: "email_code"; emailAddressId: string } | undefined;
      if (!factor?.emailAddressId) {
        console.warn("[sign-in] email_code factor missing");
        setProblem("Email sign-in isn't available for this account. Try Google instead.");
        return;
      }
      console.log("[sign-in] email code: prepareFirstFactor", factor.emailAddressId);
      await signIn.prepareFirstFactor({
        strategy: "email_code",
        emailAddressId: factor.emailAddressId,
      });
      setEmailFlow("signIn");
      setEmailStep("code");
      setCode("");
    } catch (err) {
      const codeName = clerkErrorCode(err);
      console.warn("[sign-in] email code send failed", codeName, err);
      // Brand-new email → fall through to sign-up + email verification.
      if (
        codeName === "form_identifier_not_found" ||
        codeName === "form_param_nil" ||
        /Couldn't find your account/i.test(clerkErrorMessage(err, ""))
      ) {
        try {
          if (!canCreateAccount(ageConfirmed)) {
            setProblem(AGE_CONFIRM_REQUIRED);
            return;
          }
          console.log("[sign-in] falling back to sign-up email_code for", identifier);
          await beginSignUpWithEmailCode(identifier);
          return;
        } catch (signUpErr) {
          console.warn("[sign-in] sign-up email code failed", signUpErr);
          setProblem(
            clerkErrorMessage(
              signUpErr,
              "Couldn't start with that email. Check it and try again.",
            ),
          );
          return;
        }
      }
      setProblem(clerkErrorMessage(err, "Couldn't send a code to that email. Check it and try again."));
    } finally {
      setBusy(false);
    }
  };

  const verifyEmailCode = async () => {
    if (busy || !isLoaded || !setActive) return;
    const value = code.trim();
    if (value.length < 4) {
      setProblem("Enter the code from your email.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (emailFlow === "signUp") {
        if (!signUp) throw new Error("Sign-up is not ready yet.");
        console.log("[sign-in] verifying sign-up email code");
        const result = await signUp.attemptEmailAddressVerification({ code: value });
        if (result.status === "complete" && result.createdSessionId) {
          await setActive({ session: result.createdSessionId });
          if (await enterSignedInGate()) return;
          setProblem("Sign-in didn't finish. Please try again.");
          return;
        }
        setProblem("That code didn't work. Request a new one and try again.");
        return;
      }
      if (!signIn) throw new Error("Sign-in is not ready yet.");
      console.log("[sign-in] verifying sign-in email code");
      const result = await signIn.attemptFirstFactor({ strategy: "email_code", code: value });
      if (result.status === "complete" && result.createdSessionId) {
        await setActive({ session: result.createdSessionId });
        if (await enterSignedInGate()) return;
        setProblem("Sign-in didn't finish. Please try again.");
        return;
      }
      setProblem("That code didn't work. Request a new one and try again.");
    } catch (err) {
      console.warn("[sign-in] email code verify failed", err);
      setProblem(clerkErrorMessage(err, "That code didn't work. Request a new one and try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scene={sceneFor.signIn}
      style={styles.screen}
      scroll
      scrollRef={scrollRef}
      // Expo Go Android ignores adjustResize; keyboardDidShow pad lifts the
      // flex-end card. keyboardAvoid (KAV padding) left off here to avoid a
      // double-offset with that pad — Screen still gets iOS KAV by default.
      contentBottomPad={androidKeyboardPad > 0 ? androidKeyboardPad : 24}
    >
      <Frost kind="card" style={styles.formCard} contentStyle={styles.formPad}>
        <Txt variant="heading" center style={styles.heading}>
          Sign in to continue
        </Txt>

        {problem ? (
          <Txt variant="quiet" tone="ember" center style={styles.problem}>
            {problem}
          </Txt>
        ) : null}

        <Pressable
          onPress={() => {
            setAgeConfirmed((current) => !current);
            setProblem(null);
          }}
          style={styles.ageRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: ageConfirmed }}
          aria-checked={ageConfirmed}
          accessibilityLabel={AGE_CONFIRM_LABEL}
          testID={AGE_CONFIRM_MARKER}
        >
          <View style={[styles.ageBox, ageConfirmed ? styles.ageBoxOn : null]}>
            {ageConfirmed ? (
              <Txt variant="quiet" tone="white" center style={styles.ageCheck}>
                ✓
              </Txt>
            ) : null}
          </View>
          <Txt variant="quiet" tone="secondary" style={styles.ageLabel}>
            {AGE_CONFIRM_LABEL}
          </Txt>
        </Pressable>
        <Pressable
          onPress={() => void ExpoLinking.openURL(PRIVACY_POLICY_URL)}
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
          style={styles.privacyLink}
        >
          <Txt variant="quiet" tone="secondary" center style={styles.privacyLinkText}>
            Privacy Policy
          </Txt>
        </Pressable>

        <Button label="Continue with Google" onPress={() => void signInWithGoogle()} busy={busy} />

        {!showEmail && emailStep === "email" ? (
          <Button
            kind="soft"
            label="Use email instead"
            onPress={() => {
              setShowEmail(true);
              setProblem(null);
            }}
            style={styles.emailInstead}
          />
        ) : null}

        {showEmail || emailStep === "code" ? (
          <View style={styles.emailBlock}>
            {emailStep === "email" ? (
              <>
                <Txt variant="quiet" tone="quiet" center style={styles.or}>
                  We&apos;ll email you a one-time code
                </Txt>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  placeholder="Email address"
                  placeholderTextColor={colors.textQuiet}
                  style={styles.input}
                  editable={!busy}
                  accessibilityLabel="Email address"
                  onFocus={() => {
                    requestAnimationFrame(() => {
                      scrollRef.current?.scrollTo({ y: 99999, animated: true });
                    });
                  }}
                />
                <Button
                  kind="soft"
                  label="Send code"
                  onPress={() => void sendEmailCode()}
                  busy={busy}
                  disabled={!isLoaded}
                  style={styles.emailBtn}
                />
              </>
            ) : (
              <>
                <Txt tone="secondary" center style={styles.codeHint}>
                  Enter the code we sent to {email.trim().toLowerCase()}
                </Txt>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  placeholder="6-digit code"
                  placeholderTextColor={colors.textQuiet}
                  style={styles.input}
                  editable={!busy}
                  accessibilityLabel="Email code"
                  onFocus={() => {
                    requestAnimationFrame(() => {
                      scrollRef.current?.scrollTo({ y: 99999, animated: true });
                    });
                  }}
                />
                <Button
                  kind="soft"
                  label="Continue"
                  onPress={() => void verifyEmailCode()}
                  busy={busy}
                  style={styles.emailBtn}
                />
                <Button
                  kind="quiet"
                  label="Use a different email"
                  onPress={() => {
                    setEmailStep("email");
                    setEmailFlow("signIn");
                    setCode("");
                    setProblem(null);
                  }}
                  style={styles.quiet}
                />
              </>
            )}
          </View>
        ) : null}
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  /** Pin the card to the bottom; Screen already pads safe-area + keyboard. */
  screen: { flexGrow: 1, justifyContent: "flex-end" },
  formCard: { marginBottom: 0 },
  formPad: { paddingHorizontal: space.lg, paddingVertical: space.lg },
  heading: { marginBottom: space.lg },
  problem: { marginBottom: space.md },
  ageRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginBottom: space.sm,
  },
  ageBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#1F2937",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  ageBoxOn: {
    backgroundColor: "#28A0F8",
    borderColor: "#28A0F8",
  },
  ageCheck: { color: "#FFFFFF" },
  ageLabel: { flex: 1 },
  privacyLink: { marginBottom: space.md },
  privacyLinkText: { textDecorationLine: "underline" },
  /** Same pill chrome as Google (soft base = main height/radius); white fill. */
  emailInstead: {
    marginTop: space.md,
    backgroundColor: colors.white,
    borderColor: colors.line,
  },
  emailBlock: { marginTop: space.md },
  or: { marginBottom: space.sm },
  input: {
    ...type.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  emailBtn: { marginTop: space.md },
  codeHint: { marginBottom: space.sm },
  quiet: { marginTop: space.md },
});
