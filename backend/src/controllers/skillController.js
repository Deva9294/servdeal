import Skill from '../models/Skill.js';
import Service from '../models/Service.js';
import { getCatalogueDefinition } from '../scripts/sync-services.js';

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
  res.json({ success: true, count: skills.length, providerServiceCount: allSkills.length, workerSkillCount: workerSkills.length, combinedCatalogueCount: allSkills.length + workerSkills.length, skills, workerCategories: [...new Set(workerSkills.map((skill) => skill.category))] });
});
