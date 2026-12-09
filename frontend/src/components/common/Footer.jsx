import React from 'react';
import { BookOpen, Github, Globe, Heart, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

const Footer = () => {
  return (
    <footer className="border-t-4 border-amber-500 bg-[#091533] dark:bg-slate-950 text-slate-100 pt-12 pb-6 mt-auto transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          
          {/* Brand */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center shadow-sm border border-amber-400/50">
                <BookOpen className="w-4 h-4 text-amber-300" />
              </span>
              <div>
                <span className="font-serif font-bold text-lg text-white block leading-none">CampusConnect</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">Academic Mentorship</span>
              </div>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              An institutional peer-to-peer academic mentorship platform connecting students, senior mentors, and faculty oversight.
            </p>
          </div>

          {/* Links: Platform */}
          <div>
            <h4 className="text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-4">Platform</h4>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li>
                <Link to="/mentors" className="hover:text-amber-300 transition-colors font-semibold">Find a Mentor</Link>
              </li>
              <li>
                <Link to="/register?role=mentor" className="hover:text-amber-300 transition-colors font-semibold">Become a Mentor</Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-amber-300 transition-colors font-semibold">Demo Portals</Link>
              </li>
            </ul>
          </div>

          {/* Links: Academic */}
          <div>
            <h4 className="text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-4">Subjects</h4>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li>
                <Link to="/mentors?subject=React" className="hover:text-amber-300 transition-colors font-semibold">Web Development</Link>
              </li>
              <li>
                <Link to="/mentors?subject=Python" className="hover:text-amber-300 transition-colors font-semibold">Data Science & ML</Link>
              </li>
              <li>
                <Link to="/mentors?subject=Data Structures" className="hover:text-amber-300 transition-colors font-semibold">Data Structures</Link>
              </li>
            </ul>
          </div>

          {/* Links: Support */}
          <div>
            <h4 className="text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-4">Resources</h4>
            <ul className="space-y-2.5 text-sm text-slate-200">
              <li>
                <a href="/#how-it-works" className="hover:text-amber-300 transition-colors font-semibold">How It Works</a>
              </li>
              <li>
                <a href="/#benefits" className="hover:text-amber-300 transition-colors font-semibold">Why Learn From Seniors</a>
              </li>
              <li>
                <a href="https://github.com/Pranav29Arora/Campus-Mentorship-Peer-Tutoring-Platform" target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-amber-300 transition-colors font-semibold">
                  <Github className="w-4 h-4" />
                  GitHub Repository
                </a>
              </li>
            </ul>
          </div>

        </div>

        <hr className="border-slate-700 my-6" />

        <div className="flex flex-col sm:flex-row justify-between items-center text-xs text-slate-200 gap-4">
          <p>© {new Date().getFullYear()} CampusConnect. Institutional Academic Mentorship & Peer Tutoring.</p>
          <p className="flex items-center gap-1 font-semibold">
            Built with <Heart className="w-3.5 h-3.5 text-rose-400 fill-current" /> for interactive peer learning.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
