import { v2 as cloudinary } from 'cloudinary';

function ensureConfigured() {
  const config = cloudinary.config();
  const missing = [
    ['CLOUDINARY_CLOUD_NAME', config.cloud_name],
    ['CLOUDINARY_API_KEY', config.api_key],
    ['CLOUDINARY_API_SECRET', config.api_secret],
  ].filter(([, value]) => !value).map(([name]) => name);

  if (missing.length) {
    throw new Error(`File storage is not configured on the server. Add these Render environment variables: ${missing.join(', ')}.`);
  }
}

export const uploadToCloudinary = (buffer, folder, options = {}) => {
  ensureConfigured();
  return new Promise((resolve, reject) => {
    cloudinary.uploader
       .upload_stream({ folder, resource_type: 'auto', ...options }, (err, result) => {
        if (err) return reject(err);
        resolve(result);
      })
      .end(buffer);
  });
};

export const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  ensureConfigured();
  await cloudinary.uploader.destroy(publicId);
};
