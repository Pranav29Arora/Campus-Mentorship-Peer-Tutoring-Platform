import React, { useState } from 'react';
import { UserX, UserCheck, Search, Pencil, Trash2, Star, Award } from 'lucide-react';
import Button from '../common/Button';
import Modal from '../common/Modal';
import { DEPARTMENTS, SUBJECTS } from '../mentors/MentorFilters';

const UserTable = ({ users, onToggleStatus, onUpdateUser, onDeleteUser }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'student' | 'mentor' | 'disabled'
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const openEditModal = (u) => {
    setEditingUser(u);
    setEditForm({
      name: u.name || '',
      rollNumber: u.rollNumber || '',
      department: u.department || 'Computer Science',
      year: String(u.year || 1),
      role: u.role || 'student',
      bio: u.bio || '',
      subjects: Array.isArray(u.subjects) ? u.subjects : []
    });
  };

  const handleToggleSubject = (sub) => {
    setEditForm(prev => ({
      ...prev,
      subjects: prev.subjects.includes(sub)
        ? prev.subjects.filter(s => s !== sub)
        : [...prev.subjects, sub]
    }));
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser || !onUpdateUser) return;
    setSaving(true);
    try {
      await onUpdateUser(editingUser.id, {
        ...editForm,
        year: parseInt(editForm.year, 10) || 1
      });
      setEditingUser(null);
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = users.filter(u => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.rollNumber && u.rollNumber.toLowerCase().includes(q)) ||
      (u.department && u.department.toLowerCase().includes(q)) ||
      (u.role || '').toLowerCase().includes(q);

    if (!matchesSearch) return false;
    if (roleFilter === 'student') return u.role === 'student';
    if (roleFilter === 'mentor') return u.role === 'mentor';
    if (roleFilter === 'disabled') return u.status === 'disabled';
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Table search & role filters */}
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div className="relative w-72">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, roll no, dept..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white focus:outline-none focus:border-[#0c1e42] focus:ring-2 focus:ring-[#0c1e42]/20 text-xs text-slate-900 font-semibold placeholder-slate-500 shadow-xs"
          />
          <Search className="absolute left-3.5 top-3 w-3.5 h-3.5 text-slate-600" />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all', label: `All (${users.length})` },
            { id: 'student', label: `Students (${users.filter(u => u.role === 'student').length})` },
            { id: 'mentor', label: `Mentors (${users.filter(u => u.role === 'mentor').length})` },
            { id: 'disabled', label: `Disabled (${users.filter(u => u.status === 'disabled').length})` }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition-all cursor-pointer ${
                roleFilter === tab.id
                  ? 'bg-[#0c1e42] text-white border-[#0c1e42] shadow-xs'
                  : 'bg-white text-slate-800 border-slate-300 hover:border-[#0c1e42]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Users table */}
      <div className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300 text-slate-800 text-xs font-extrabold uppercase tracking-wider">
                <th className="px-5 py-4">User</th>
                <th className="px-4 py-4">Roll No</th>
                <th className="px-4 py-4">Dept / Year</th>
                <th className="px-4 py-4">Role & Metrics</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-5 py-4 text-right">Operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 text-sm">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-700 font-semibold italic">
                    No matching students or mentors found.
                  </td>
                </tr>
              ) : filteredUsers.map((item) => {
                const isActive = item.status === 'active';
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.avatar}
                          alt={item.name}
                          className="w-9 h-9 rounded-full border border-brand-200 object-cover flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{item.name}</p>
                          <p className="text-xs text-slate-700 font-medium truncate">{item.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-xs font-mono font-extrabold text-[#0c1e42]">
                      {item.rollNumber || 'N/A'}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-800">
                      <p className="font-bold text-slate-900">{item.department || 'General'}</p>
                      <p className="text-xs text-slate-700 font-semibold">Year {item.year || 1}</p>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-md font-bold uppercase tracking-wider ${
                          item.role === 'admin' 
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : item.role === 'mentor'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-brand-50 text-brand-700 border border-brand-200'
                        }`}>
                          {item.role}
                        </span>
                        {item.role === 'mentor' && (
                          <span className="text-[11px] text-slate-500 flex items-center gap-1 font-semibold">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {item.rating ?? 5.0} • {item.totalSessions || 0} sessions
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase ${
                        isActive 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {item.role === 'admin' ? (
                        <span className="text-xs text-slate-700 italic font-bold">Protected</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-brand-600 hover:border-brand-300 hover:bg-brand-50 transition-all cursor-pointer"
                            title="Edit student / mentor details or role"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <Button
                            variant={isActive ? 'outline' : 'primary'}
                            size="sm"
                            onClick={() => onToggleStatus(item.id, isActive ? 'disabled' : 'active')}
                            className="text-xs font-bold"
                            icon={isActive ? UserX : UserCheck}
                          >
                            {isActive ? 'Disable' : 'Enable'}
                          </Button>

                          {onDeleteUser && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Remove ${item.name} (${item.role}) from the platform?`)) {
                                  onDeleteUser(item.id);
                                }
                              }}
                              className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                              title="Delete account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Student / Mentor Modal */}
      {editingUser && (
        <Modal
          isOpen={!!editingUser}
          onClose={() => setEditingUser(null)}
          title={`Manage ${editingUser.name}`}
          size="lg"
        >
          <form onSubmit={handleSaveEdit} className="space-y-4 text-left">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Roll Number</label>
                <input
                  type="text"
                  required
                  value={editForm.rollNumber}
                  onChange={(e) => setEditForm(p => ({ ...p, rollNumber: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase text-slate-800 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Department</label>
                <select
                  value={editForm.department}
                  onChange={(e) => setEditForm(p => ({ ...p, department: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
                >
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Academic Year</label>
                <select
                  value={editForm.year}
                  onChange={(e) => setEditForm(p => ({ ...p, year: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800"
                >
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Platform Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm(p => ({ ...p, role: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-800"
                >
                  <option value="student">Student</option>
                  <option value="mentor">Mentor</option>
                </select>
              </div>
            </div>

            {editForm.role === 'mentor' && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <p className="text-xs font-bold text-brand-700 flex items-center gap-1.5 uppercase tracking-wider">
                  <Award className="w-4 h-4" /> Mentor Profile Details
                </p>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Bio</label>
                  <textarea
                    rows={2}
                    value={editForm.bio}
                    onChange={(e) => setEditForm(p => ({ ...p, bio: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Subjects</label>
                  <div className="flex flex-wrap gap-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 max-h-32 overflow-y-auto">
                    {SUBJECTS.map(sub => {
                      const active = editForm.subjects?.includes(sub);
                      return (
                        <button
                          type="button"
                          key={sub}
                          onClick={() => handleToggleSubject(sub)}
                          className={`text-xs px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                            active
                              ? 'bg-brand-600 text-white border-brand-600'
                              : 'bg-white text-slate-600 border-slate-200'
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

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving} className="font-bold">
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default UserTable;
