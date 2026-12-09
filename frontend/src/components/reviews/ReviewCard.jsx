import React from 'react';
import RatingStars from '../mentors/RatingStars';
import { Calendar } from 'lucide-react';

const ReviewCard = ({ review }) => {
  return (
    <div className="bg-white p-5 rounded-2xl border-2 border-slate-300 shadow-xs text-left">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h5 className="text-sm font-extrabold text-[#0c1e42]">{review.studentName}</h5>
          <div className="flex items-center gap-1.5 mt-1">
            <RatingStars rating={review.rating} size={12} />
            <span className="text-xs text-amber-700 font-extrabold">{review.rating}.0</span>
          </div>
        </div>
        {review.createdAt && (
          <span className="text-xs text-slate-700 font-semibold flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-700" />
            {new Date(review.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
      {review.comment && (
        <p className="text-xs text-slate-800 font-medium italic mt-3 leading-relaxed border-l-4 border-[#0c1e42] pl-3 bg-slate-100 py-2 rounded-r-lg">
          "{review.comment}"
        </p>
      )}
    </div>
  );
};

export default ReviewCard;
