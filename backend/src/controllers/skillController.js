import Skill from '../models/Skill.js';
import Service from '../models/Service.js';
import { getCatalogueDefinition } from '../scripts/sync-services.js';
import { AppError } from '../utils/AppError.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinaryUpload.js';
import { hasAllowedImageSignature } from '../utils/imageSignature.js';

const masterServiceSlugs = getCatalogueDefinition().services.map((service) => service.slug);
import { catchAsync } from '../utils/catchAsync.js';




export const createSkill = catchAsync(async (req, res) => {
  const skill = await Skill.create(req.body);
  res.status(201).json({ success: true, skill });
});

export const listSkills = catchAsync(async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const requestedKind = ['service', 'worker'].includes(String(req.query.kind || '')) ? String(req.query.kind) : '';
  const activeServices = await Service.find({ isActive: true, slug: { $in: masterServiceSlugs } }).select('_id slug').lean();
  const activeServiceIds = activeServices.map((service) => service._id);
  const activeServiceSlugs = activeServices.map((service) => service.slug);
  const allSkills = await Skill.find({
    isActive: true,
    $or: [
      { service: { $in: activeServiceIds } },
      { slug: { $in: activeServiceSlugs } },
    ],
  }).sort({ name: 1 }).limit(100).lean();
  const workerSkills = await Skill.find({ kind: 'worker', isActive: true }).sort({ category: 1, name: 1 }).lean();
  const combined = requestedKind === 'worker' ? workerSkills : requestedKind === 'service' ? allSkills : [...allSkills, ...workerSkills];
  const skills = query ? combined.filter((skill) => skill.name.toLowerCase().includes(query) || skill.category.toLowerCase().includes(query)) : combined;
  res.json({ success: true, count: skills.length, skills, workerCategories: [...new Set(workerSkills.map((skill) => skill.category))] });
});


export const getAdminWorkerSkills = catchAsync(async (_req, res) => {
  const skills = await Skill.find({ kind: 'worker' }).sort({ category: 1, name: 1 }).lean();
  res.json({ success: true, count: skills.length, skills });
});

export const uploadWorkerSkillImage = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('Choose a JPG, PNG or WEBP image first.', 400);
  if (req.file.size > 5 * 1024 * 1024) throw new AppError('Image must be 5 MB or smaller.', 400);
  if (!hasAllowedImageSignature(req.file.buffer, req.file.mimetype)) throw new AppError('The uploaded file is not a valid image.', 400);
  const skill = await Skill.findOne({ _id: req.params.id, kind: 'worker' }).select('imagePublicId');
  if (!skill) throw new AppError('Worker skill not found.', 404);
  const uploaded = await uploadToCloudinary(req.file.buffer, 'servdeal/catalogue/worker-skills', {
    resource_type: 'image',
    transformation: [{ width: 1200, height: 800, crop: 'fill', gravity: 'auto', quality: 'auto', fetch_format: 'auto' }],
  });
  const updated = await Skill.findByIdAndUpdate(skill._id, {
    $set: { image: uploaded.secure_url, imagePublicId: uploaded.public_id },
  }, { new: true });
  if (skill.imagePublicId && skill.imagePublicId !== uploaded.public_id) {
    await deleteFromCloudinary(skill.imagePublicId).catch(() => null);
  }
  res.json({ success: true, skill: updated });
});
