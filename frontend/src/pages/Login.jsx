import React, { useContext, useEffect, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Button from '../components/common/Button';
import ErrorMessage from '../components/common/ErrorMessage';
import { BookOpen, User, Award, Shield, Sparkles, Lock, Mail } from 'lucide-react';

const Login = () => {
  const { login, error, clearError } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const redirectPath = location.state?.from?.pathname;

  useEffect(() => {
    clearError();
  }, []);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    clearError();

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setLocalError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const loggedUser = await login(cleanEmail, password);
      if (redirectPath) {
        navigate(redirectPath, { replace: true });
      } else {
        navigate(`/${loggedUser.role}/dashboard`);
      }
    } catch (err) {
      console.error('Login failed', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (roleType) => {
    setLocalError('');
    clearError();
    if (roleType === 'student') {
      setEmail('student@campusconnect.com');
      setPassword('student123');
    } else if (roleType === 'mentor') {
      setEmail('mentor@campusconnect.com');
      setPassword('mentor123');
    } else if (roleType === 'admin') {
      setEmail('admin@campusconnect.com');
      setPassword('admin123');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-4xl w-full bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-300 dark:border-slate-800 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 relative z-10">
          
          {/* Left Institutional Oxford Navy Column */}
          <div className="hidden md:flex md:col-span-5 bg-gradient-to-br from-[#091533] via-[#132a63] to-[#1e3a8a] border-r-4 border-amber-500 p-8 text-white flex-col justify-between relative overflow-hidden">
            <div className="space-y-4 relative z-10">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold uppercase tracking-wider shadow-xs">
                <Sparkles className="w-3.5 h-3.5" />
                Viva & Academic Tutoring
              </span>
              <h3 className="text-3xl font-bold font-serif leading-tight text-white">
                Unlock 1-on-1 Senior Guidance
              </h3>
              <p className="text-slate-100 text-sm leading-relaxed font-medium">
                Connect directly with senior mentors who mastered your curriculum and aced campus placements.
              </p>
            </div>

            {/* Testimonial preview badge */}
            <div className="bg-white/15 backdrop-blur-md p-4 rounded-2xl border border-white/30 relative z-10 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-extrabold">
                <span>★★★★★</span>
                <span className="text-white text-xs">4.9 Rated Platform</span>
              </div>
              <p className="text-xs text-white italic leading-relaxed">
                "Instant slot booking and interactive video classrooms made viva prep effortless!"
              </p>
            </div>

            <p className="text-xs text-slate-200 font-semibold relative z-10">
              © CampusConnect • Academic Mentorship
            </p>
          </div>

          {/* Right Form Column */}
          <div className="p-8 sm:p-10 md:col-span-7 flex flex-col justify-center space-y-6">
            
            {/* Header */}
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <span className="w-9 h-9 bg-[#0c1e42] rounded-xl flex items-center justify-center text-amber-300 shadow-xs">
                  <BookOpen className="w-4 h-4" />
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0c1e42] font-serif">Welcome Back</h2>
              </div>
              <p className="text-sm text-slate-700 font-medium">Sign in to your CampusConnect account to continue</p>
            </div>

            {(localError || error) && (
              <ErrorMessage
                message={localError || error}
                onRetry={() => {
                  setLocalError('');
                  clearError();
                }}
              />
            )}

            {/* Form */}
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@campusconnect.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
                  />
                  <Mail className="w-4 h-4 text-slate-600 absolute left-3.5 top-3" />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
                  />
                  <Lock className="w-4 h-4 text-slate-600 absolute left-3.5 top-3" />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                loading={loading}
                className="w-full py-3 font-bold mt-2"
              >
                Sign In
              </Button>
            </form>

            {/* Register redirect */}
            <p className="text-xs text-slate-700 text-center font-semibold">
              Don't have an account?{' '}
              <Link to="/register" className="text-[#0c1e42] underline hover:text-amber-700 font-extrabold transition-colors">
                Register free
              </Link>
            </p>

            <hr className="border-slate-200 my-1" />

            {/* Demo Accounts Panel */}
            <div className="space-y-2.5">
              <p className="text-xs text-slate-700 uppercase tracking-wider font-extrabold text-center">
                One-Click Quick Fill Demo Profiles
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleQuickFill('student')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-100 dark:bg-indigo-950/80 hover:bg-indigo-200 dark:hover:bg-indigo-900 text-xs font-extrabold text-[#0c1e42] dark:text-indigo-200 transition-all cursor-pointer shadow-xs hover:-translate-y-0.5"
                >
                  <User className="w-4 h-4 mb-1 text-[#0c1e42] dark:text-indigo-300" />
                  Student
                </button>
                
                <button
                  type="button"
                  onClick={() => handleQuickFill('mentor')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 dark:hover:bg-amber-900/80 text-xs font-extrabold text-amber-950 dark:text-amber-200 transition-all cursor-pointer shadow-xs hover:-translate-y-0.5"
                >
                  <Award className="w-4 h-4 mb-1 text-amber-800 dark:text-amber-300" />
                  Mentor
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickFill('admin')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl border-2 border-purple-300 dark:border-purple-700 bg-purple-100 dark:bg-purple-950/70 hover:bg-purple-200 dark:hover:bg-purple-900/80 text-xs font-extrabold text-purple-950 dark:text-purple-200 transition-all cursor-pointer shadow-xs hover:-translate-y-0.5"
                >
                  <Shield className="w-4 h-4 mb-1 text-purple-800 dark:text-purple-300" />
                  Admin
                </button>
              </div>
            </div>

          </div>

        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Login;
