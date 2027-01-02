import mongoose from 'mongoose';
import Worker from '../models/Worker.js';
import JobPost from '../models/JobPost.js';
import { AppError } from '../utils/AppError.js';
import { catchAsync } from '../utils/catchAsync.js';

// Public worker profile is available only while the worker is admin-verified and online.
// Deliberately omit contact details, KYC/bank data and precise GPS coordinates.
export const getPublicWorkerProfile = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Worker profile not found.', 404);
  const worker = await Worker.findOne({
    _id: req.params.id,
    verificationStatus: 'verified',
    locationVerificationStatus: 'verified',
    availableForWork: true,
    lastOnlineAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
  })
    .select('user skills experienceYears experienceSummary completedWorkCount bio profilePicture expectedDailyWage expectedMonthlySalary availabilityType workingRadiusKm ratingAvg ratingCount trustScore verificationStatus location address.city address.state createdAt')
    .populate('user', 'name avatar city state')
    .populate('skills', 'name category kind image')
    .lean();
  if (!worker) throw new AppError('This worker is not currently available.', 404);
  const completedWorkCount = Number(worker.completedWorkCount || await JobPost.countDocuments({ acceptedApplicants: worker._id, status: 'completed' }));
  res.json({
    success: true,
    worker: {
      _id: String(worker._id),
      name: worker.user?.name || 'ServDeal Worker',
      avatar: worker.profilePicture || worker.user?.avatar || '',
      city: worker.user?.city || worker.address?.city || '',
      state: worker.user?.state || worker.address?.state || '',
      skills: (worker.skills || []).map((skill) => ({ _id: String(skill._id), name: skill.name, category: skill.category, image: skill.image || '' })),
      experienceYears: Number(worker.experienceYears || 0),
      experienceSummary: worker.experienceSummary || '',
      bio: worker.bio || '',
      expectedDailyWage: Number(worker.expectedDailyWage || 0),
      expectedMonthlySalary: Number(worker.expectedMonthlySalary || 0),
      availabilityType: worker.availabilityType || 'daily',
      workingRadiusKm: Number(worker.workingRadiusKm || 10),
      ratingAvg: Number(worker.ratingAvg || 0),
      ratingCount: Number(worker.ratingCount || 0),
      completedWorkCount,
      trustScore: Number(worker.trustScore || 0),
      verified: true,
      available: true,
      locationApproximate: worker.location?.coordinates?.length === 2 ? { lat: Number(Number(worker.location.coordinates[1]).toFixed(2)), lng: Number(Number(worker.location.coordinates[0]).toFixed(2)), precision: 'approximate' } : null,
      memberSince: worker.createdAt,
    },
  });
});
