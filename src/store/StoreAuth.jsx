
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';
import './store-account.css';

export default function StoreAuth() {
  const location = useLocation();
  const navigate = useNavigate();

  const isRegister = location.pathname === '/store/register';

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    password: '',
    confirm_password: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function checkSession() {
      if (!supabase) return;

      const { data } = await supabase.auth.getSession();

      if (active && data?.session) {
        navigate('/store/account', { replace: true });
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [navigate]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  async function ensureCustomerProfile(user) {
    if (!user?.id || !supabase) return;

    const fullName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      '';

    const phone = user.user_metadata?.phone || '';

    const { error: profileError } = await supabase
      .from('store_customer_profiles')
      .insert({
        user_id: user.id,
        full_name: fullName,
        phone,
      });

    // A duplicate means the customer's profile already exists.
    if (profileError && profileError.code !== '23505') {
      throw profileError;
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!supabase) {
      setError(
        'The store authentication service is unavailable. Please try again later.'
      );
      return;
    }

    const email = form.email.trim().toLowerCase();

    if (!email || !form.password) {
      setError('Please enter your email address and password.');
      return;
    }

    if (isRegister) {
      if (!form.full_name.trim()) {
        setError('Please enter your full name.');
        return;
      }

      if (form.password.length < 8) {
        setError('Your password must contain at least 8 characters.');
        return;
      }

      if (form.password !== form.confirm_password) {
        setError('Your passwords do not match.');
        return;
      }
    }

    setLoading(true);

    try {
      if (isRegister) {
        const { data, error: authError } =
          await supabase.auth.signUp({
            email,
            password: form.password,
            options: {
              data: {
                full_name: form.full_name.trim(),
                phone: form.phone.trim(),
              },
              emailRedirectTo: `${window.location.origin}/store/login`,
            },
          });

        if (authError) throw authError;

        if (data?.session && data?.user) {
          await ensureCustomerProfile(data.user);

          navigate('/store/account', {
            replace: true,
          });

          return;
        }

        setMessage(
          'Your account has been created. Please check your email and confirm your address before signing in.'
        );
      } else {
        const { data, error: authError } =
          await supabase.auth.signInWithPassword({
            email,
            password: form.password,
          });

        if (authError) throw authError;

        if (data?.user) {
          await ensureCustomerProfile(data.user);

          navigate('/store/account', {
            replace: true,
          });

          return;
        }

        setError('Unable to complete sign in. Please try again.');
      }
    } catch (err) {
      setError(
        err?.message ||
        'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* VALUEDAM STORE SHARED HEADER */}
      <StoreHeader />

      {/* CUSTOMER AUTHENTICATION PAGE */}
      <main className="vsa-page">
        <div className="vsa-container">
          <section className="vsa-card">
            <div className="vsa-heading">
              <div className="vsa-heading-icon">
                {isRegister ? (
                  <User size={25} />
                ) : (
                  <Lock size={25} />
                )}
              </div>

              <h1>
                {isRegister ? 'Create your account' : 'Welcome back'}
              </h1>

              <p>
                {isRegister
                  ? 'Join Valuedam Online Store and manage your purchases in one place.'
                  : 'Sign in to manage your account and view your orders.'}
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

            <form onSubmit={handleSubmit} className="vsa-form">
              {isRegister && (
                <>
                  <label htmlFor="vsa-name">Full name</label>

                  <div className="vsa-input-wrap">
                    <User size={18} />
                    <input
                      id="vsa-name"
                      name="full_name"
                      type="text"
                      placeholder="Enter your full name"
                      value={form.full_name}
                      onChange={updateField}
                      autoComplete="name"
                      required
                    />
                  </div>

                  <label htmlFor="vsa-phone">Phone number</label>

                  <div className="vsa-input-wrap">
                    <Phone size={18} />
                    <input
                      id="vsa-phone"
                      name="phone"
                      type="tel"
                      placeholder="Enter your phone number"
                      value={form.phone}
                      onChange={updateField}
                      autoComplete="tel"
                    />
                  </div>
                </>
              )}

              <label htmlFor="vsa-email">Email address</label>

              <div className="vsa-input-wrap">
                <Mail size={18} />
                <input
                  id="vsa-email"
                  name="email"
                  type="email"
                  placeholder="Enter your email address"
                  value={form.email}
                  onChange={updateField}
                  autoComplete="email"
                  required
                />
              </div>

              <label htmlFor="vsa-password">Password</label>

              <div className="vsa-input-wrap">
                <Lock size={18} />

                <input
                  id="vsa-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={updateField}
                  autoComplete={
                    isRegister ? 'new-password' : 'current-password'
                  }
                  minLength={8}
                  required
                />

                <button
                  type="button"
                  className="vsa-password-toggle"
                  onClick={() => setShowPassword(value => !value)}
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              {isRegister && (
                <>
                  <label htmlFor="vsa-confirm-password">
                    Confirm password
                  </label>

                  <div className="vsa-input-wrap">
                    <Lock size={18} />
                    <input
                      id="vsa-confirm-password"
                      name="confirm_password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Confirm your password"
                      value={form.confirm_password}
                      onChange={updateField}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>
                </>
              )}

              {!isRegister && (
                <div className="vsa-forgot">
                  <Link to="/store/forgot-password">
                    Forgot password?
                  </Link>
                </div>
              )}

              <button
                type="submit"
                className="vsa-submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle className="vsa-spinner" size={19} />
                    Please wait...
                  </>
                ) : (
                  <>
                    {isRegister ? 'Create account' : 'Sign in'}
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>

            <div className="vsa-switch">
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link to="/store/login">Sign in</Link>
                </>
              ) : (
                <>
                  New to Valuedam?{' '}
                  <Link to="/store/register">
                    Create an account
                  </Link>
                </>
              )}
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

      {/* VALUEDAM STORE SHARED FOOTER */}
      <StoreFooter />
    </>
  );
}
