import React, { useContext, useEffect, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Button from '../components/common/Button';
import ErrorMessage from '../components/common/ErrorMessage';
import { User, Award, UserPlus } from 'lucide-react';
import { DEPARTMENTS, SUBJECTS } from '../components/mentors/MentorFilters';

const Register = () => {
  const { register, clearError } = useContext(AuthContext);
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'mentor' ? 'mentor' : 'student';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState(initialRole);
  const [department, setDepartment] = useState('Computer Science');
  const [year, setYear] = useState('1');
  const [bio, setBio] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  
  const navigate = useNavigate();

  useEffect(() => {
    clearError();
    const queryRole = searchParams.get('role');
    if (queryRole === 'mentor' || queryRole === 'student') {
      setRole(queryRole);
    }
  }, [searchParams]);

  const handleSubjectToggle = (sub) => {
    setSelectedSubjects(prev => 
      prev.includes(sub) ? prev.filter(s => s !== sub) : [...prev, sub]
    );
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');

    // Input Validation
    if (!name.trim() || !email.trim() || !password || !confirmPassword || !role) {
      setValidationError('Please fill in all required fields.');
      return;
    }

    if (!rollNumber.trim()) {
      setValidationError('University Roll Number is mandatory to register.');
      return;
    }

    if (password !== confirmPassword) {
      setValidationError('Passwords do not match.');
      return;
    }

    if (password.length < 6) {
      setValidationError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try { 
      const payload = {
        name: name.trim(),
        email: email.trim(),
        rollNumber: rollNumber.trim().toUpperCase(),
        password,
        role,
        department,
        year: parseInt(year),
        bio: role === 'mentor' ? bio : undefined,
        subjects: role === 'mentor' ? selectedSubjects : undefined,
        expertise: role === 'mentor' ? ['Tutoring', 'Academic Mentoring'] : undefined
      };

      const user = await register(payload);
      navigate(`/${user.role}/dashboard`);
    } catch (err) {
      setValidationError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#edf1f7] dark:bg-[#0b0f19] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-xl w-full bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-10 border-2 border-slate-300 dark:border-slate-800 shadow-2xl relative z-10 space-y-6">
          
          <div className="text-center">
            <span className="inline-flex items-center justify-center w-12 h-12 bg-[#0c1e42] rounded-2xl shadow-md mb-4 text-amber-300 border border-amber-400/40">
              <UserPlus className="w-6 h-6" />
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0c1e42] font-serif">Create Your Account</h2>
            <p className="text-sm text-slate-700 font-medium mt-1">Join the CampusConnect academic mentorship network</p>
          </div>

          {validationError && <ErrorMessage message={validationError} />}

          <form onSubmit={handleRegisterSubmit} className="space-y-4 text-left">
            
            {/* Name & Roll Number Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="register-name" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rahul Sharma"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
                />
              </div>
              <div>
                <label htmlFor="register-rollNumber" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">
                  University Roll Number <span className="text-rose-600">*</span>
                </label>
                <input
                  id="register-rollNumber"
                  name="rollNumber"
                  type="text"
                  required
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g. 21BCSE101"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 uppercase tracking-wider transition-all"
                />
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label htmlFor="register-email" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">
                Email Address <span className="text-rose-600">*</span>
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rahul@example.com"
                className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
              />
            </div>

            {/* Passwords Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="register-password" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">Password</label>
                <input
                  id="register-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
                />
              </div>
              <div>
                <label htmlFor="register-confirmPassword" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">Confirm Password</label>
                <input
                  id="register-confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-sm text-slate-900 font-medium placeholder-slate-500 transition-all"
                />
              </div>
            </div>

            {/* Role Select Buttons */}
            <div>
              <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-2">Choose Your Role</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 font-bold transition-all text-sm cursor-pointer ${
                    role === 'student'
                      ? 'bg-[#0c1e42] border-[#0c1e42] text-white shadow-sm'
                      : 'bg-slate-100 border-slate-300 text-slate-800 hover:border-[#0c1e42]'
                  }`}
                >
                  <User className="w-4 h-4" />
                  Student (Mentee)
                </button>
                
                <button
                  type="button"
                  onClick={() => setRole('mentor')}
                  className={`flex items-center justify-center gap-2 p-3 rounded-xl border-2 font-bold transition-all text-sm cursor-pointer ${
                    role === 'mentor'
                      ? 'bg-amber-700 border-amber-700 text-white shadow-sm'
                      : 'bg-slate-100 border-slate-300 text-slate-800 hover:border-amber-700'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  Senior Mentor
                </button>
              </div>
            </div>

            {/* Department & Year Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="register-department" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">Department</label>
                <select
                  id="register-department"
                  name="department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] text-sm text-slate-900 font-medium cursor-pointer transition-all"
                >
                  {DEPARTMENTS.map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="register-year" className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1.5">Academic Year</label>
                <select
                  id="register-year"
                  name="year"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] text-sm text-slate-900 font-medium cursor-pointer transition-all"
                >
                  <option value="1">1st Year (Freshman)</option>
                  <option value="2">2nd Year (Sophomore)</option>
                  <option value="3">3rd Year (Junior)</option>
                  <option value="4">4th Year (Senior)</option>
                </select>
              </div>
            </div>

            {/* Mentor Additional Info fields */}
            {role === 'mentor' && (
              <div className="space-y-4 pt-3 border-t border-slate-100 animate-in fade-in slide-in-from-top-4 duration-300">
                <div>
                  <label htmlFor="register-bio" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Short Bio</label>
                  <textarea
                    id="register-bio"
                    name="bio"
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="E.g. Computer networks geek who loves teaching Java classes and viva prep..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-brand-500 text-sm text-slate-800 transition-all"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Select Tutoring Subjects</label>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-3 bg-slate-50 rounded-xl border border-slate-200">
                    {SUBJECTS.map((sub) => {
                      const isSelected = selectedSubjects.includes(sub);
                      return (
                        <button
                          type="button"
                          key={sub}
                          onClick={() => handleSubjectToggle(sub)}
                          className={`text-[11px] px-2.5 py-1 rounded-lg border font-semibold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-brand-600 border-brand-600 text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={loading}
              className="w-full py-3 font-bold mt-4 shadow-md shadow-brand-500/25"
            >
              Create Account
            </Button>

          </form>

          <p className="text-xs text-slate-700 text-center font-semibold">
            Already have an account?{' '}
            <Link to="/login" className="text-[#0c1e42] underline hover:text-amber-700 font-extrabold transition-colors">
              Log in here
            </Link>
          </p>

        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Register;
