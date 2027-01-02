import Worker from '../models/Worker.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

export const getPendingWorkers = catchAsync(async (req, res) => {
  const status = String(req.query.status || 'pending');
  if (!['pending', 'verified', 'rejected', 'all'].includes(status)) throw new AppError('Invalid worker verification status.', 400);
  const filter = status === 'all' ? {} : { verificationStatus: status };
  const workers = await Worker.find(filter).populate('user', 'name email phone avatar city state').populate('skills', 'name category').sort('-updatedAt').limit(200).lean();
  res.json({ success: true, data: workers });
});

export const reviewWorker = catchAsync(async (req, res) => {
  const status = String(req.body.status || '');
  if (!['verified', 'rejected'].includes(status)) throw new AppError('Choose verified or rejected status.', 400);
  const reason = String(req.body.reason || '').trim();
  if (status === 'rejected' && reason.length < 5) throw new AppError('A rejection reason is required.', 400);
  const worker = await Worker.findById(req.params.id);
  if (!worker) throw new AppError('Worker profile not found.', 404);
  if (status === 'verified' && !(worker.kycDocuments || []).some((doc) => ['aadhaar', 'pan', 'address-proof'].includes(doc.type))) throw new AppError('Upload at least one identity or address document before verifying this worker.', 400);
  worker.verificationStatus = status;
  if (Array.isArray(worker.kycDocuments)) {
    worker.kycDocuments.forEach((doc) => {
      doc.status = status === 'verified' ? 'approved' : 'rejected';
      doc.rejectionReason = status === 'rejected' ? reason : '';
    });
  }
  if (req.body.bankStatus !== undefined) {
    if (!['pending', 'verified', 'rejected', 'not-submitted'].includes(req.body.bankStatus)) throw new AppError('Invalid bank verification status.', 400);
    worker.bankDetails.verificationStatus = req.body.bankStatus;
  } else if (status === 'rejected') {
    worker.bankDetails.verificationStatus = 'rejected';
  }
  if (status === 'rejected') worker.availableForWork = false;
  await worker.save();
  res.json({ success: true, data: { workerId: worker._id, verificationStatus: worker.verificationStatus, bankVerificationStatus: worker.bankDetails?.verificationStatus }, message: 'Worker verification updated.' });
});


export const reviewWorkerLocation = catchAsync(async (req, res) => {
  const status = String(req.body.status || '');
  if (!['verified', 'rejected'].includes(status)) throw new AppError('Choose verified or rejected location status.', 400);
  const worker = await Worker.findById(req.params.id);
  if (!worker) throw new AppError('Worker profile not found.', 404);
  const submitted = worker.pendingLocation?.coordinates?.length ? worker.pendingLocation : worker.location;
  if (status === 'verified') {
    if (!Array.isArray(submitted?.coordinates) || submitted.coordinates.length !== 2) {
      throw new AppError('Worker has not submitted valid GPS coordinates.', 400);
    }
    worker.location = submitted;
    worker.locationVerificationStatus = 'verified';
    worker.locationVerifiedAt = new Date();
    worker.locationVerifiedBy = req.user._id;
    worker.pendingLocation = undefined;
  } else {
    worker.locationVerificationStatus = 'rejected';
    worker.locationVerifiedAt = null;
    worker.locationVerifiedBy = req.user._id;
    worker.pendingLocation = undefined;
    worker.availableForWork = false;
    worker.liveLocation = undefined;
    worker.lastOnlineAt = null;
  }
  await worker.save();
  res.json({
    success: true,
    data: {
      workerId: worker._id,
      locationVerificationStatus: worker.locationVerificationStatus,
      locationVerifiedAt: worker.locationVerifiedAt,
    },
    message: status === 'verified' ? 'Worker GPS location approved.' : 'Worker GPS location rejected.',
  });
});
