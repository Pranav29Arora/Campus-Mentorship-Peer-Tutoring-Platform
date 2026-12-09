import React from 'react';
import { Search, Filter, RefreshCw } from 'lucide-react';

const DEPARTMENTS = [
  'Computer Science',
  'Information Technology',
  'Electronics',
  'Mechanical Engineering',
  'Electrical Engineering',
  'Civil Engineering',
  'Bio-Technology'
];

const SUBJECTS = [
  'JavaScript',
  'React',
  'Python',
  'Machine Learning',
  'Data Structures',
  'Java',
  'C++',
  'Mathematics',
  'Computer Networks',
  'Database Management',
  'Career Guidance',
  'Interview Preparation',
  'Resume Building'
];

const MentorFilters = ({ filters, onChange, onClear }) => {
  const handleTextChange = (e) => {
    onChange('search', e.target.value);
  };

  const handleSelectChange = (field, e) => {
    onChange(field, e.target.value);
  };

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border-2 border-slate-300 dark:border-slate-800 shadow-sm space-y-6 transition-colors duration-300">
      
      {/* Header */}
      <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-slate-800">
        <h3 className="font-serif font-bold text-[#0c1e42] dark:text-white text-lg flex items-center gap-2">
          <Filter className="w-4 h-4 text-amber-700 dark:text-brand-400" />
          Filter Mentors
        </h3>
        <button
          onClick={onClear}
          className="text-xs font-extrabold text-slate-700 dark:text-slate-400 hover:text-[#0c1e42] dark:hover:text-brand-400 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reset Filters
        </button>
      </div>

      {/* Search Input */}
      <div>
        <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-300 uppercase tracking-wider mb-2">Search</label>
        <div className="relative">
          <input
            type="text"
            value={filters.search || ''}
            onChange={handleTextChange}
            placeholder="Search by name, skills, bio..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:border-[#0c1e42] dark:focus:border-brand-500 focus:ring-2 focus:ring-[#0c1e42]/20 dark:focus:ring-brand-500/20 text-sm text-slate-900 dark:text-slate-100 font-medium placeholder-slate-500 dark:placeholder-slate-500 transition-all"
          />
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-600 dark:text-slate-500" />
        </div>
      </div>

      {/* Department Dropdown */}
      <div>
        <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-300 uppercase tracking-wider mb-2">Department</label>
        <select
          value={filters.department || ''}
          onChange={(e) => handleSelectChange('department', e)}
          className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:border-[#0c1e42] dark:focus:border-brand-500 text-sm text-slate-900 dark:text-slate-100 font-medium transition-all cursor-pointer"
        >
          <option value="" className="dark:bg-slate-900">All Departments</option>
          {DEPARTMENTS.map(dept => (
            <option key={dept} value={dept} className="dark:bg-slate-900">{dept}</option>
          ))}
        </select>
      </div>

      {/* Subject Filter */}
      <div>
        <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-300 uppercase tracking-wider mb-2">Subject / Topic</label>
        <select
          value={filters.subject || ''}
          onChange={(e) => handleSelectChange('subject', e)}
          className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:border-[#0c1e42] dark:focus:border-brand-500 text-sm text-slate-900 dark:text-slate-100 font-medium transition-all cursor-pointer"
        >
          <option value="" className="dark:bg-slate-900">All Subjects</option>
          {SUBJECTS.map(sub => (
            <option key={sub} value={sub} className="dark:bg-slate-900">{sub}</option>
          ))}
        </select>
      </div>

      {/* Min Rating Dropdown */}
      <div>
        <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-300 uppercase tracking-wider mb-2">Minimum Rating</label>
        <select
          value={filters.minRating || ''}
          onChange={(e) => handleSelectChange('minRating', e)}
          className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:border-[#0c1e42] dark:focus:border-brand-500 text-sm text-slate-900 dark:text-slate-100 font-medium transition-all cursor-pointer"
        >
          <option value="" className="dark:bg-slate-900">Any Rating</option>
          <option value="4.0" className="dark:bg-slate-900">★ 4.0 & above</option>
          <option value="4.5" className="dark:bg-slate-900">★ 4.5 & above</option>
          <option value="4.8" className="dark:bg-slate-900">★ 4.8 & above</option>
        </select>
      </div>

      {/* Sort Settings */}
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">Sort By</label>
        <select
          value={filters.sortBy || ''}
          onChange={(e) => handleSelectChange('sortBy', e)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800/90 focus:outline-none focus:border-brand-500 text-sm text-slate-800 dark:text-slate-100 transition-all cursor-pointer"
        >
          <option value="" className="dark:bg-slate-900">Default Relevance</option>
          <option value="rating" className="dark:bg-slate-900">Highest Rating</option>
          <option value="sessions" className="dark:bg-slate-900">Most Experience (Sessions)</option>
        </select>
      </div>

    </div>
  );
};

export default MentorFilters;
export { SUBJECTS, DEPARTMENTS };
