import Skill from '../models/Skill.js';
import Service from '../models/Service.js';
import { getCatalogueDefinition } from '../scripts/sync-services.js';

const masterServiceSlugs = getCatalogueDefinition().services.map((service) => service.slug);
import { catchAsync } from '../utils/catchAsync.js';


const workerSkillCatalogue = [
  ['कृषि एवं खेती','खेत की जुताई','बीज बुवाई','धान/गेहूं की रोपाई','फसल कटाई','निराई-गुड़ाई','सिंचाई','ट्रैक्टर चालक','कृषि मशीन ऑपरेटर','पशुपालन','डेयरी कार्य','पोल्ट्री फार्म','बागवानी','स्प्रे/कीटनाशक छिड़काव'],
  ['निर्माण एवं भवन','राजमिस्त्री','हेल्पर/बेलदार','सेंटरिंग/शटरिंग','बार बाइंडिंग','प्लास्टर','ईंट जोड़ाई','टाइल/मार्बल फिटिंग','पेंटिंग','वेल्डिंग','बढ़ई/कारपेंटर','प्लंबर','इलेक्ट्रीशियन','छत/वॉटरप्रूफिंग','JCB/क्रेन ऑपरेटर'],
  ['सफाई एवं हाउसकीपिंग','घर की सफाई','ऑफिस सफाई','बिल्डिंग सफाई','डीप क्लीनिंग','टॉयलेट सफाई','कचरा प्रबंधन','सोसायटी/कैंपस सफाई','फर्श पॉलिशिंग','कांच/फसाड सफाई','गार्डन सफाई'],
  ['मंदिर एवं धार्मिक स्थल','मंदिर परिसर सफाई','पूजा सामग्री व्यवस्था','फूल माला सजावट','भंडारा/प्रसाद वितरण','जूता-चप्पल व्यवस्था','कार्यक्रम/भीड़ प्रबंधन','मंदिर बागवानी','धार्मिक आयोजन सहायक'],
  ['लोडिंग एवं परिवहन','लोडिंग-अनलोडिंग','पैकिंग','गोदाम हेल्पर','माल छंटाई','डिलीवरी सहायक','ड्राइवर','मूविंग/शिफ्टिंग हेल्पर'],
  ['घर एवं व्यक्तिगत सेवाएं','कुक/रसोइया','बर्तन सफाई','कपड़े धोना/इस्त्री','घरेलू सहायक','बच्चों की देखभाल','बुजुर्ग सहायक','माली','गार्ड/चौकीदार'],
  ['कार्यक्रम एवं अन्य','टेंट हाउस हेल्पर','कैटरिंग हेल्पर','वेटर','इवेंट सेटअप','साउंड/लाइट हेल्पर','पार्किंग सहायक','सामान्य मजदूर','अन्य कुशल/अकुशल कार्य']
];

export const createSkill = catchAsync(async (req, res) => {
  const skill = await Skill.create(req.body);
  res.status(201).json({ success: true, skill });
});

export const listSkills = catchAsync(async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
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
  const existingWorkerSkills = await Skill.find({ kind: 'worker', isActive: true }).lean();
  const existingKeys = new Set(existingWorkerSkills.map((skill) => skill.slug));
  const additions = [];
  for (const [category, names] of workerSkillCatalogue) {
    for (const name of names) {
      const slug = 'worker-' + name.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!existingKeys.has(slug)) additions.push({ name, slug, category, kind: 'worker', isActive: true });
    }
  }
  if (additions.length) await Skill.insertMany(additions, { ordered: false }).catch((error) => { if (error.code !== 11000) throw error; });
  const workerSkills = await Skill.find({ kind: 'worker', isActive: true }).sort({ category: 1, name: 1 }).lean();
  const combined = [...allSkills, ...workerSkills];
  const skills = query ? combined.filter((skill) => skill.name.toLowerCase().includes(query) || skill.category.toLowerCase().includes(query)) : combined;
  res.json({ success: true, count: skills.length, skills, workerCategories: [...new Set(workerSkills.map((skill) => skill.category))] });
});
