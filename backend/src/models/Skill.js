import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', sparse: true, unique: true },
    category: { type: String, default: 'general', trim: true },
    kind: { type: String, enum: ['service', 'worker'], default: 'service', index: true },
    icon: String,
    image: String,
    imagePublicId: { type: String, select: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Skill', skillSchema);


