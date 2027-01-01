import 'dotenv/config';
import { connectDB } from '../config/db.js';
import mongoose from 'mongoose';
import Skill from '../models/Skill.js';

const workerSkillCatalogue = [
  ['कृषि एवं खेती','खेत की जुताई','बीज बुवाई','धान/गेहूं की रोपाई','फसल कटाई','निराई-गुड़ाई','सिंचाई','ट्रैक्टर चालक','कृषि मशीन ऑपरेटर','पशुपालन','डेयरी कार्य','पोल्ट्री फार्म','बागवानी','स्प्रे/कीटनाशक छिड़काव'],
  ['निर्माण एवं भवन','राजमिस्त्री','हेल्पर/बेलदार','सेंटरिंग/शटरिंग','बार बाइंडिंग','प्लास्टर','ईंट जोड़ाई','टाइल/मार्बल फिटिंग','पेंटिंग','वेल्डिंग','बढ़ई/कारपेंटर','प्लंबर','इलेक्ट्रीशियन','छत/वॉटरप्रूफिंग','JCB/क्रेन ऑपरेटर'],
  ['सफाई एवं हाउसकीपिंग','घर की सफाई','ऑफिस सफाई','बिल्डिंग सफाई','डीप क्लीनिंग','टॉयलेट सफाई','कचरा प्रबंधन','सोसायटी/कैंपस सफाई','फर्श पॉलिशिंग','कांच/फसाड सफाई','गार्डन सफाई'],
  ['मंदिर एवं धार्मिक स्थल','मंदिर परिसर सफाई','पूजा सामग्री व्यवस्था','फूल माला सजावट','भंडारा/प्रसाद वितरण','जूता-चप्पल व्यवस्था','कार्यक्रम/भीड़ प्रबंधन','मंदिर बागवानी','धार्मिक आयोजन सहायक'],
  ['लोडिंग एवं परिवहन','लोडिंग-अनलोडिंग','पैकिंग','गोदाम हेल्पर','माल छंटाई','डिलीवरी सहायक','ड्राइवर','मूविंग/शिफ्टिंग हेल्पर'],
  ['घर एवं व्यक्तिगत सेवाएं','कुक/रसोइया','बर्तन सफाई','कपड़े धोना/इस्त्री','घरेलू सहायक','बच्चों की देखभाल','बुजुर्ग सहायक','माली','गार्ड/चौकीदार'],
  ['कार्यक्रम एवं अन्य','टेंट हाउस हेल्पर','कैटरिंग हेल्पर','वेटर','इवेंट सेटअप','साउंड/लाइट हेल्पर','पार्किंग सहायक','सामान्य मजदूर','अन्य कुशल/अकुशल कार्य']
];

const seedWorkerSkills = async () => {
  await connectDB();
  const operations = [];
  for (const [categoryIndex, entry] of workerSkillCatalogue.entries()) {
    const [category, ...names] = entry;
    for (const [nameIndex, name] of names.entries()) {
      const slug = `worker-${categoryIndex + 1}-${nameIndex + 1}`;
      operations.push({
        updateOne: {
          filter: { slug },
          update: { $setOnInsert: { name, slug, category, kind: 'worker', isActive: true } },
          upsert: true,
        },
      });
    }
  }

  const result = operations.length ? await Skill.bulkWrite(operations, { ordered: false }) : null;
  console.log(`Worker skill catalogue ready. Inserted: ${result?.upsertedCount || 0}; already present: ${operations.length - (result?.upsertedCount || 0)}.`);
};

try {
  await seedWorkerSkills();
} catch (error) {
  console.error('Worker skill catalogue seed failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
