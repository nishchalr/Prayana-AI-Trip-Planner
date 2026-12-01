import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePrayana } from '../../context/PrayanaContext';
import { MechanicalGrid } from './MechanicalGrid';
import { PrayanaLogo } from '../common/PrayanaLogo';
import {
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Check,
  MailCheck,
  RefreshCw,
} from 'lucide-react';

const POP_SPRING = { type: 'spring', stiffness: 450, damping: 26 };

export const AuthScreen: React.FC = () => {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    demoBypass,
    pendingVerificationEmail,
    resendSignupVerification,
    completeSignupVerification,
    logoutUser,
  } = usePrayana();

  const [mode, setMode] = useState<'SIGN_IN' | 'SIGN_UP'>('SIGN_IN');

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status & Feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emailExistsConflict, setEmailExistsConflict] = useState(false);
  const [verificationFeedback, setVerificationFeedback] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Strong password rules (strict enforcement on Create Account)
  const passwordRules = useMemo(
    () => [
      { id: 'len', label: 'At least 8 characters', ok: password.length >= 8 },
      { id: 'upper', label: 'One uppercase letter (A-Z)', ok: /[A-Z]/.test(password) },
      { id: 'lower', label: 'One lowercase letter (a-z)', ok: /[a-z]/.test(password) },
      { id: 'num', label: 'One number (0-9)', ok: /\d/.test(password) },
      { id: 'spec', label: 'One special character (!@#$...)', ok: /[^A-Za-z0-9]/.test(password) },
    ],
    [password]
  );

  const isPasswordStrong = passwordRules.every(r => r.ok);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const formatError = (err: any): { message: string; isExistingEmail: boolean } => {
    const raw = String(err?.code || err?.message || err);
    if (
      raw.includes('invalid-credential') ||
      raw.includes('user-not-found') ||
      raw.includes('wrong-password') ||
      raw.includes('invalid-login-credentials')
    ) {
      return { message: 'Incorrect email or password. Please try again.', isExistingEmail: false };
    }
    if (raw.includes('email-already-in-use')) {
      return {
        message: 'An account with this email already exists. Please sign in instead.',
        isExistingEmail: true,
      };
    }
    if (raw.includes('weak-password')) {
      return { message: 'Please choose a stronger password matching all rules below.', isExistingEmail: false };
    }
    if (raw.includes('invalid-email')) {
      return { message: 'Please enter a valid email address.', isExistingEmail: false };
    }
    if (raw.includes('popup-closed-by-user')) {
      return { message: 'Google sign-in window was closed before completing.', isExistingEmail: false };
    }
    return { message: 'Unable to complete sign-in. Please check your details and try again.', isExistingEmail: false };
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setEmailExistsConflict(false);

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email and password.');
      return;
    }

    setIsLoading(true);
    try {
      await loginWithEmail(email.trim(), password);
    } catch (err: any) {
      const parsed = formatError(err);
      setErrorMsg(parsed.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setEmailExistsConflict(false);

    if (!name.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!isPasswordStrong) {
      setErrorMsg('Please satisfy all 5 password strength requirements below.');
      return;
    }
    if (!passwordsMatch) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await registerWithEmail(name.trim(), email.trim(), password);
    } catch (err: any) {
      const parsed = formatError(err);
      setErrorMsg(parsed.message);
      setEmailExistsConflict(parsed.isExistingEmail);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setEmailExistsConflict(false);
    setIsLoading(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setErrorMsg(formatError(err).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setVerificationFeedback(null);
    setIsLoading(true);
    try {
      await resendSignupVerification();
      setVerificationFeedback('Verification link sent again! Check your inbox and spam folder.');
    } catch {
      setVerificationFeedback('Please wait a moment before requesting another verification email.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinueAfterVerify = async () => {
    setIsLoading(true);
    try {
      await completeSignupVerification();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-screen bg-[#0E0E0E] flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain select-none">
      {/* Cursor-Driven Coordinate Background Grid */}
      <MechanicalGrid />

      {/* Main Travel Auth Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[440px] bg-[#121212]/90 backdrop-blur-xl border border-[rgba(242,240,235,0.18)] p-6 sm:p-7 shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
      >
        {/* Top Edge Accent Line */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#F2F0EB]" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[rgba(242,240,235,0.1)]">
          <div className="flex items-center space-x-3">
            <PrayanaLogo className="w-9 h-9" showRing />
            <div>
              <div className="font-serif text-xl tracking-tight text-[#F2F0EB] leading-none">
                Prayana
              </div>
              <div className="font-sans text-xs text-ink-secondary mt-1">
                Smart travel planning, synced everywhere
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 text-[11px] text-semantic-nominal bg-[#181818] border border-[rgba(242,240,235,0.12)] px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-semantic-nominal animate-pulse" />
            <span>Ready</span>
          </div>
        </div>

        {/* Email Verification Prompt after Account Creation */}
        {pendingVerificationEmail ? (
          <div className="pt-5 space-y-4">
            <div className="p-4 border border-semantic-nominal/45 bg-semantic-nominal/10 space-y-2">
              <div className="flex items-center gap-2 text-semantic-nominal font-semibold text-sm">
                <MailCheck className="w-4 h-4 shrink-0" />
                <span>Verify your email address</span>
              </div>
              <p className="font-sans text-xs text-[#F2F0EB]/85 leading-relaxed">
                We sent a confirmation link to{' '}
                <strong className="text-[#F2F0EB]">{pendingVerificationEmail}</strong>. Open your
                inbox and click the link to verify your account.
              </p>
            </div>

            {verificationFeedback && (
              <div className="p-2.5 border border-[rgba(242,240,235,0.2)] bg-[#181818] font-sans text-xs text-[#F2F0EB]">
                {verificationFeedback}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isLoading}
                onClick={handleContinueAfterVerify}
                className="w-full bg-[#F2F0EB] hover:bg-white text-[#0E0E0E] font-mono text-xs font-bold tracking-wider uppercase py-2.5 px-4 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>I&apos;ve Verified — Continue to App</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleResendVerification}
                className="w-full py-2.5 px-4 bg-[#181818] hover:bg-[#202020] text-[#F2F0EB] border border-[rgba(242,240,235,0.18)] flex items-center justify-center gap-2 font-mono text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Resend Verification Email</span>
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={async () => {
                  await logoutUser();
                  setMode('SIGN_IN');
                }}
                className="w-full py-2 text-xs font-sans text-ink-secondary hover:text-[#F2F0EB] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode Switcher Tabs */}
            <div className="relative flex border-b border-[rgba(242,240,235,0.12)] mt-5 mb-5 font-mono text-[12px] tracking-widest uppercase">
              <button
                type="button"
                onClick={() => {
                  setMode('SIGN_IN');
                  setErrorMsg(null);
                  setEmailExistsConflict(false);
                }}
                className={`relative flex-1 pb-2.5 text-center transition-colors cursor-pointer ${
                  mode === 'SIGN_IN' ? 'text-[#F2F0EB] font-bold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                SIGN IN
                {mode === 'SIGN_IN' && (
                  <motion.div
                    layoutId="authTabIndicator"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F2F0EB]"
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('SIGN_UP');
                  setErrorMsg(null);
                  setEmailExistsConflict(false);
                }}
                className={`relative flex-1 pb-2.5 text-center transition-colors cursor-pointer ${
                  mode === 'SIGN_UP' ? 'text-[#F2F0EB] font-bold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                CREATE ACCOUNT
                {mode === 'SIGN_UP' && (
                  <motion.div
                    layoutId="authTabIndicator"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F2F0EB]"
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
              </button>
            </div>

            {/* Inline Error Notice + Quick Sign-In Offer on Existing Account */}
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-2.5 bg-[#261515] border border-semantic-hazard/50 text-semantic-hazard font-sans text-xs space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {emailExistsConflict && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('SIGN_IN');
                      setErrorMsg(null);
                      setEmailExistsConflict(false);
                    }}
                    className="px-3 py-1 bg-[#F2F0EB] text-[#0E0E0E] font-mono text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Switch to Sign In →
                  </button>
                )}
              </motion.div>
            )}

            <AnimatePresence initial={false}>
              {mode === 'SIGN_IN' ? (
                <motion.form
                  key="signin-form"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleSignIn}
                  className="space-y-4"
                >
                  {/* Email Input */}
                  <div className="space-y-1.5">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm px-3 py-2.5 border border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB] focus:outline-none transition-colors placeholder:text-ink-muted/60"
                    />
                  </div>

                  {/* Password Input with Eye Button Inside */}
                  <div className="space-y-1.5">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        className="w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm pl-3 pr-10 py-2.5 border border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB] focus:outline-none transition-colors placeholder:text-ink-muted/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(p => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-secondary hover:text-[#F2F0EB] transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Primary Submit CTA */}
                  <motion.button
                    type="submit"
                    disabled={isLoading}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    transition={POP_SPRING}
                    className="w-full mt-2 bg-[#F2F0EB] hover:bg-white text-[#0E0E0E] font-mono text-[12px] font-bold tracking-widest uppercase py-2.5 px-4 flex items-center justify-center space-x-2 border border-[#F2F0EB] transition-colors duration-150 cursor-pointer shadow-md disabled:opacity-50"
                  >
                    <span>{isLoading ? 'Signing in...' : 'Sign In'}</span>
                    {!isLoading && <ArrowRight className="w-3.5 h-3.5" />}
                  </motion.button>
                </motion.form>
              ) : (
                <motion.form
                  key="signup-form"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleSignUp}
                  className="space-y-3.5"
                >
                  {/* Full Name */}
                  <div className="space-y-1">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Full name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="Maya Rao"
                      required
                      className="w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm px-3 py-2 border border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB] focus:outline-none transition-colors placeholder:text-ink-muted/60"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      className="w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm px-3 py-2 border border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB] focus:outline-none transition-colors placeholder:text-ink-muted/60"
                    />
                  </div>

                  {/* Password with Eye Button Inside */}
                  <div className="space-y-1">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Create password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        required
                        className="w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm pl-3 pr-10 py-2 border border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB] focus:outline-none transition-colors placeholder:text-ink-muted/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(p => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-secondary hover:text-[#F2F0EB] transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Live Strong Password Checklist */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-2.5 bg-[#0E0E0E]/80 border border-[rgba(242,240,235,0.1)] text-[11px] font-sans">
                    {passwordRules.map(rule => (
                      <div
                        key={rule.id}
                        className={`flex items-center gap-1.5 ${
                          rule.ok ? 'text-semantic-nominal' : 'text-ink-muted'
                        }`}
                      >
                        <Check className={`w-3 h-3 shrink-0 ${rule.ok ? 'opacity-100' : 'opacity-30'}`} />
                        <span>{rule.label}</span>
                      </div>
                    ))}
                  </div>

                  {/* Confirm Password with Eye Button Inside */}
                  <div className="space-y-1">
                    <label className="block font-sans text-xs font-medium text-ink-secondary">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        required
                        className={`w-full bg-[#0E0E0E] text-[#F2F0EB] font-sans text-sm pl-3 pr-10 py-2 border focus:outline-none transition-colors placeholder:text-ink-muted/60 ${
                          confirmPassword.length > 0 && !passwordsMatch
                            ? 'border-semantic-hazard'
                            : 'border-[rgba(242,240,235,0.16)] focus:border-[#F2F0EB]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(p => !p)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-secondary hover:text-[#F2F0EB] transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit Sign-Up CTA */}
                  <motion.button
                    type="submit"
                    disabled={isLoading || !isPasswordStrong || !passwordsMatch}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    transition={POP_SPRING}
                    className="w-full mt-2 bg-[#F2F0EB] hover:bg-white text-[#0E0E0E] font-mono text-[12px] font-bold tracking-widest uppercase py-2.5 px-4 flex items-center justify-center space-x-2 border border-[#F2F0EB] transition-colors duration-150 cursor-pointer shadow-md disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>{isLoading ? 'Creating Account...' : 'Create Account'}</span>
                    {!isLoading && <ArrowRight className="w-3.5 h-3.5" />}
                  </motion.button>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Divider */}
            <div className="relative flex items-center justify-center my-4 font-sans text-xs text-ink-muted">
              <div className="flex-1 border-t border-[rgba(242,240,235,0.1)]" />
              <span className="px-3 bg-[#121212]">or</span>
              <div className="flex-1 border-t border-[rgba(242,240,235,0.1)]" />
            </div>

            {/* Google Sign-In Button */}
            <motion.button
              type="button"
              onClick={handleGoogle}
              disabled={isLoading}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              transition={POP_SPRING}
              className="w-full py-2.5 px-4 bg-[#181818] hover:bg-[#202020] text-[#F2F0EB] border border-[rgba(242,240,235,0.18)] hover:border-[#F2F0EB] flex items-center justify-center space-x-2 font-sans text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
            >
              <span className="font-mono font-bold text-sm">G</span>
              <span>Continue with Google</span>
            </motion.button>

            {/* Guest / Demo Preview */}
            <div className="mt-5 pt-3 border-t border-[rgba(242,240,235,0.08)] text-center">
              <button
                type="button"
                onClick={demoBypass}
                className="text-ink-muted hover:text-[#F2F0EB] hover:underline font-sans text-xs transition-colors cursor-pointer"
              >
                Explore Demo Trip without signing in →
              </button>
            </div>
          </>
        )}
      </motion.div>

      {/* Clean Travel Footer */}
      <div className="relative z-10 w-full max-w-[440px] flex items-center justify-between font-sans text-xs text-ink-muted mt-3 px-1">
        <span>Your trips stay private &amp; synced</span>
        <span>Prayana Travel Companion</span>
      </div>
    </div>
  );
};
