// src/app/pages/auth/VerifyOtp.tsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { useApp } from '../../context/AppContext';

const C = { primary: '#C4623F', dark: '#1A2B3C', bg: '#F5F0E8' };
const RESEND_SECONDS = 60;

interface Account {
  uid: string;
  email: string;
  name: string;
  role: string;
  status: string;
}

const maskEmail = (email: string) => {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
};

export default function VerifyOtp() {
  const navigate = useNavigate();
  const { setIsAuthenticated, setUserRole } = useApp();
  const [account, setAccount] = useState<Account | null>(null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const finish = async (acc: Account) => {
    if (acc.role === 'customer' || acc.status === 'approved') {
      setIsAuthenticated(true);
      setUserRole(acc.role as any);
      navigate(`/${acc.role}`, { replace: true });
    } else {
      await signOut(auth);
      navigate('/auth/login', { replace: true });
    }
  };

  useEffect(() => {
    const current = auth.currentUser;
    if (!current) {
      navigate('/auth/login', { replace: true });
      return;
    }
    let cancelled = false;
    getDoc(doc(db, 'users', current.uid))
      .then(snap => {
        if (cancelled) return;
        const data = snap.data() || {};
        const acc: Account = {
          uid: current.uid,
          email: current.email || '',
          name: data.name || '',
          role: data.role || 'customer',
          status: data.status || 'approved',
        };
        // The Auth user's flag is set by Google's backend, not by the client.
        if (current.emailVerified) {
          finish(acc);
          return;
        }
        setAccount(acc);
      })
      .catch(err => {
        console.error('Error loading account:', err);
        if (!cancelled) setError('Could not load your account. Please sign in again.');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const sendEmail = async (resend: boolean) => {
    const current = auth.currentUser;
    if (!account || !current || sending) return;
    setError('');
    setNotice('');
    setSending(true);
    try {
      await sendEmailVerification(current);
      setNotice(resend ? 'A new verification link was sent to your email.' : 'We sent a verification link to your email.');
      setCooldown(RESEND_SECONDS);
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        setNotice('Please wait a bit before requesting another email.');
        setCooldown(RESEND_SECONDS);
      } else {
        console.error('Could not send verification email:', err);
        setError('Could not send the verification email. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (account) sendEmail(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  const checkVerified = async () => {
    const current = auth.currentUser;
    if (!account || !current) return;
    setError('');
    setNotice('');
    setChecking(true);
    try {
      await current.reload();
      if (current.emailVerified) {
        await finish(account);
        return;
      }
      setError("We haven't seen the verification yet. Open the link in your inbox, then try again.");
    } catch (err) {
      console.error('Error checking verification:', err);
      setError('Could not check your verification. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: C.bg, fontFamily: "'Inter', sans-serif" }}>
      <div className="w-full max-w-sm">
        <button onClick={async () => { await signOut(auth); navigate('/auth/login', { replace: true }); }} className="flex items-center gap-1.5 text-sm text-gray-500 mb-8 hover:text-gray-700 transition-colors">
          <ArrowLeft size={15} /> Back to sign in
        </button>

        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5" style={{ background: C.primary + '15' }}>
          <MailCheck size={26} style={{ color: C.primary }} />
        </div>

        <h2 className="text-2xl mb-1" style={{ color: C.dark, fontFamily: "'Playfair Display', serif" }}>Verify Your Email</h2>
        <p className="text-sm text-gray-500 mb-7">
          {account ? (
            <>Check your inbox. We sent a verification link to <span className="text-gray-700">{maskEmail(account.email)}</span>. Open it, then continue below.</>
          ) : (
            'Loading your account…'
          )}
        </p>

        <div className="space-y-5">
          {notice && <p className="text-xs text-green-600 text-center">{notice}</p>}
          {error && <p className="text-xs text-red-500 text-center">{error}</p>}

          <button
            type="button"
            onClick={checkVerified}
            disabled={!account || checking || sending}
            className="w-full py-3.5 rounded-xl text-white text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60"
            style={{ background: C.primary }}
          >
            {checking ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : "I've verified my email"}
          </button>

          <button
            type="button"
            onClick={() => sendEmail(true)}
            disabled={!account || sending || cooldown > 0}
            className="w-full text-sm text-center disabled:text-gray-300 hover:underline"
            style={{ color: cooldown > 0 ? undefined : C.primary }}
          >
            {sending ? 'Sending…' : cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend email'}
          </button>
        </div>
      </div>
    </div>
  );
}
