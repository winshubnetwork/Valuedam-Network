
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  ArrowRight,
  LoaderCircle,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';
import './store-account.css';

export default function StorePasswordReset() {
  const location = useLocation();
  const navigate = useNavigate();

  const isReset = location.pathname === '/store/reset-password';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // VALUEDAM PASSWORD RECOVERY SESSION START
  useEffect(() => {
    if (!supabase || !isReset) return;

    let active = true;

    const hash = window.location.hash || '';
    const isRecoveryLink =
      hash.includes('type=recovery') ||
      hash.includes('type%3Drecovery');

    if (isRecoveryLink) {
      setRecoveryReady(true);
    }

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;

      if (sessionError) {
        setError(sessionError.message);
        return;
      }

      if (data?.session && isRecoveryLink) {
        setRecoveryReady(true);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY' && session) {
        setRecoveryReady(true);
        setError('');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [isReset]);
  // VALUEDAM PASSWORD RECOVERY SESSION END

  // VALUEDAM SEND PASSWORD RESET EMAIL START
  async function handleRequestReset(event) {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!supabase) {
      setError('Authentication service is unavailable. Please try again later.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/store/reset-password`
        });

      if (resetError) throw resetError;

      setMessage(
        'If an account exists with that email address, a password reset link will be sent. Please check your inbox and spam folder.'
      );
    } catch (err) {
      setError(err?.message || 'Unable to send the reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  }
  // VALUEDAM SEND PASSWORD RESET EMAIL END

  // VALUEDAM UPDATE CUSTOMER PASSWORD START
  async function handleUpdatePassword(event) {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!supabase) {
      setError('Authentication service is unavailable.');
      return;
    }

    if (!recoveryReady) {
      setError('Your password reset link is invalid or has expired. Request a new link.');
      return;
    }

    if (password.length < 8) {
      setError('Your new password must contain at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password
      });

      if (updateError) throw updateError;

      setMessage('Your password has been changed successfully. Redirecting to login...');

      await supabase.auth.signOut();

      navigate('/store/login', { replace: true });
    } catch (err) {
      setError(err?.message || 'Unable to update your password. Please try again.');
    } finally {
      setLoading(false);
    }
  }
  // VALUEDAM UPDATE CUSTOMER PASSWORD END

  return (
    <>
      <StoreHeader />

      <main className="vsa-page">
        <div className="vsa-container">
          <section className="vsa-card">

            <div className="vsa-heading">
              <div className="vsa-heading-icon">
                {isReset ? (
                  <ShieldCheck size={25} />
                ) : (
                  <Lock size={25} />
                )}
              </div>

              <h1>
                {isReset ? 'Create a new password' : 'Forgot your password?'}
              </h1>

              <p>
                {isReset
                  ? 'Choose a new secure password for your Valuedam Online Store account.'
                  : 'Enter your registered email address and we will send you instructions to reset your password.'}
              </p>
            </div>

            {error && (
              <div className="vsa-alert vsa-alert-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {message && (
              <div className="vsa-alert vsa-alert-success" role="status">
                <CheckCircle size={18} />
                <span>{message}</span>
              </div>
            )}

            {!isReset ? (
              <form
                onSubmit={handleRequestReset}
                className="vsa-form"
              >
                <label htmlFor="vpr-email">Email address</label>

                <div className="vsa-input-wrap">
                  <Mail size={18} />

                  <input
                    id="vpr-email"
                    type="email"
                    placeholder="Enter your registered email"
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="vsa-submit"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <LoaderCircle className="vsa-spinner" size={19} />
                      Sending...
                    </>
                  ) : (
                    <>
                      Send reset link
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            ) : (
              recoveryReady ? (
                <form
                  onSubmit={handleUpdatePassword}
                  className="vsa-form"
                >
                  <label htmlFor="vpr-password">New password</label>

                  <div className="vsa-input-wrap">
                    <Lock size={18} />

                    <input
                      id="vpr-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter your new password"
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />

                    <button
                      type="button"
                      className="vsa-password-toggle"
                      onClick={() => setShowPassword(value => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>

                  <label htmlFor="vpr-confirm-password">
                    Confirm new password
                  </label>

                  <div className="vsa-input-wrap">
                    <Lock size={18} />

                    <input
                      id="vpr-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Confirm your new password"
                      value={confirmPassword}
                      onChange={event => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    className="vsa-submit"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <LoaderCircle className="vsa-spinner" size={19} />
                        Updating password...
                      </>
                    ) : (
                      <>
                        Update password
                        <ArrowRight size={18} />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <div className="vsa-alert vsa-alert-error" role="alert">
                  <AlertCircle size={18} />
                  <span>
                    Waiting for a valid password recovery link. If your link has expired,
                    request a new one below.
                  </span>
                </div>
              )
            )}

            <div className="vsa-switch">
              Remembered your password?{' '}
              <Link to="/store/login">Sign in</Link>
            </div>

            <div className="vsa-divider">
              <span>OR</span>
            </div>

            <Link to="/store" className="vsa-back">
              Continue shopping
            </Link>

          </section>

          <p className="vsa-footer">
            Valuedam Online Store: Your One-Stop Shop for Physical and Digital Products
          </p>
        </div>
      </main>

      <StoreFooter />
    </>
  );
}
