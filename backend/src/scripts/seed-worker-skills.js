import 'dotenv/config';
import { connectDB } from '../config/db.js';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import Skill from '../models/Skill.js';
import { workerSkillCatalogue } from './worker-skill-catalogue.js';

export const syncWorkerSkills = async () => {
  const operations = [];
  for (const [categoryIndex, entry] of workerSkillCatalogue.entries()) {
    const [category, ...names] = entry;
    for (const [nameIndex, name] of names.entries()) {
      const slug = `worker-${categoryIndex + 1}-${nameIndex + 1}`;
      operations.push({ updateOne: { filter: { slug }, update: { $set: { name, slug, category, kind: 'worker', isActive: true } }, upsert: true } });
    }
  }
  if (operations.length) await Skill.bulkWrite(operations, { ordered: false });
  const count = await Skill.countDocuments({ kind: 'worker', slug: { $in: operations.map((op) => op.updateOne.filter.slug) }, isActive: true });
  if (count !== operations.length) throw new Error(`Worker catalogue sync failed: expected ${operations.length}, found ${count}.`);
  return { workerSkillCount: count, workerCategoryCount: workerSkillCatalogue.length };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await connectDB();
    const result = await syncWorkerSkills();
    console.log(`Verified ${result.workerSkillCount} worker skills across ${result.workerCategoryCount} categories.`);
  } catch (error) {
    console.error('Worker skill catalogue seed failed:', error);
    process.exitCode = 1;
  } finally { await mongoose.disconnect(); }
}
