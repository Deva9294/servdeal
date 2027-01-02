import Service from '../models/Service.js';
import Category from '../models/Category.js';
import Review from '../models/Review.js';
import Skill from '../models/Skill.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import { smartSearch } from '../services/aiService.js';
import { getCatalogueDefinition } from '../scripts/sync-services.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinaryUpload.js';
import { hasAllowedImageSignature } from '../utils/imageSignature.js';

const masterCatalogue = getCatalogueDefinition();
const masterCategorySlugs = masterCatalogue.categories.map((category) => category.slug);
const masterServiceSlugs = masterCatalogue.services.map((service) => service.slug);

export const getCategories = catchAsync(async (req, res) => {
  const categories = await Category.find({ isActive: true, slug: { $in: masterCategorySlugs } }).sort('sortOrder');
  res.json({ success: true, data: categories });
});

export const getAdminServices = catchAsync(async (req, res) => {
  const services = await Service.find({ slug: { $in: masterServiceSlugs } }).populate('category').sort('name').lean();
  res.json({ success: true, count: services.length, data: services });
});

export const getServices = catchAsync(async (req, res) => {
  const filter = { isActive: true, slug: { $in: masterServiceSlugs } };
  if (req.query.category) filter.category = req.query.category;
  let services = await Service.find(filter).populate('category').sort('name');
  if (req.query.q) services = smartSearch(req.query.q, services);
  res.json({ success: true, data: services });
});

export const getServicesByCategory = catchAsync(async (req, res) => {
  const categories = await Category.find({ isActive: true, slug: { $in: masterCategorySlugs } }).sort('sortOrder').lean();
  const services = await Service.find({ isActive: true, slug: { $in: masterServiceSlugs } }).populate('category').lean();

  const grouped = categories.map((cat) => ({
    ...cat,
    services: services.filter((s) => s.category?._id?.toString() === cat._id.toString()).map((s) => ({
      _id: s._id,
      name: s.name,
      slug: s.slug,
      icon: s.icon,
      image: s.image,
      color: s.color || 'bg-orange-100 text-brand-orange',
      basePrice: s.basePrice,
      description: s.shortDescription || s.description || '',
    })),
  })).filter((cat) => cat.services.length > 0);

  res.json({ success: true, data: grouped });
});

export const getServiceBySlug = catchAsync(async (req, res) => {
  if (!masterServiceSlugs.includes(req.params.slug)) throw new AppError('Service not found', 404);
  const service = await Service.findOne({ slug: req.params.slug, isActive: true })
    .populate('category')
    .populate('relatedServices');
  if (!service) throw new AppError('Service not found', 404);
  const reviews = await Review.find({ service: service._id, isVisible: true })
    .populate('customer', 'name avatar')
    .limit(10)
    .sort('-createdAt');
  res.json({ success: true, data: service, reviews });
});

export const createService = catchAsync(async (req, res) => {
  const service = await Service.create(req.body);
  res.status(201).json({ success: true, data: service });
});

export const updateService = catchAsync(async (req, res) => {
  const allowedFields = ['name', 'shortDescription', 'description', 'icon', 'basePrice', 'isActive', 'isEmergency', 'metaTitle', 'metaDescription'];
  const update = {};
  for (const field of allowedFields) if (req.body[field] !== undefined) update[field] = req.body[field];
  if (update.basePrice !== undefined && (!Number.isFinite(Number(update.basePrice)) || Number(update.basePrice) < 0 || Number(update.basePrice) > 10000000)) {
    throw new AppError('Base price must be between ₹0 and ₹1,00,00,000.', 400);
  }
  if (Object.keys(update).length === 0) throw new AppError('No valid service fields were provided.', 400);
  const existing = await Service.findById(req.params.id).select('slug');
  if (!existing || !masterServiceSlugs.includes(existing.slug)) throw new AppError('Service not found.', 404);
  const service = await Service.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: 'after', runValidators: true });
  if (!service) throw new AppError('Service not found.', 404);
  if (update.isActive !== undefined) {
    await Skill.updateMany({ service: service._id }, { $set: { isActive: Boolean(service.isActive) } });
  }
  res.json({ success: true, data: service });
});


export const uploadServiceImage = catchAsync(async (req, res) => {
  if (!req.file) throw new AppError('Choose a JPG, PNG or WEBP image first.', 400);
  if (req.file.size > 5 * 1024 * 1024) throw new AppError('Image must be 5 MB or smaller.', 400);
  if (!hasAllowedImageSignature(req.file.buffer, req.file.mimetype)) throw new AppError('The uploaded file is not a valid image.', 400);
  const service = await Service.findById(req.params.id).select('slug image imagePublicId');
  if (!service || !masterServiceSlugs.includes(service.slug)) throw new AppError('Service not found.', 404);
  const uploaded = await uploadToCloudinary(req.file.buffer, 'servdeal/catalogue/services', {
    resource_type: 'image',
    transformation: [{ width: 1200, height: 800, crop: 'fill', gravity: 'auto', quality: 'auto', fetch_format: 'auto' }],
  });
  const updated = await Service.findByIdAndUpdate(service._id, {
    $set: { image: uploaded.secure_url, imagePublicId: uploaded.public_id },
  }, { new: true, runValidators: true }).populate('category');
  await Skill.updateMany({ service: service._id }, { $set: { image: uploaded.secure_url, imagePublicId: uploaded.public_id } });
  if (service.imagePublicId && service.imagePublicId !== uploaded.public_id) {
    await deleteFromCloudinary(service.imagePublicId).catch(() => null);
  }
  res.json({ success: true, data: updated });
});
