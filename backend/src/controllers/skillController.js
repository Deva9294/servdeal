import Skill from '../models/Skill.js';
import { catchAsync } from '../utils/catchAsync.js';

export const createSkill = catchAsync(async (req, res) => {
  const skill = await Skill.create(req.body);
  res.status(201).json({ success: true, skill });
});

export const listSkills = catchAsync(async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const allSkills = await Skill.find({ isActive: true }).sort({ name: 1 }).limit(100).lean();
  const skills = query
    ? allSkills.filter((skill) => skill.name.toLowerCase().includes(query))
    : allSkills;
  res.json({ success: true, count: skills.length, skills });
});
