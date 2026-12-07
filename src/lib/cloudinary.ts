import { v2 as cloudinary } from "cloudinary";

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

function getConfiguredCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary credentials are not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
  return { cloudinary, cloudName, apiKey, apiSecret };
}

export function createSignedCloudinaryUpload(folder = "utilitysense/attachments") {
  const { cloudinary: sdk, cloudName, apiKey, apiSecret } = getConfiguredCloudinary();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = sdk.utils.api_sign_request({ folder, timestamp }, apiSecret);
  return {
    cloudName,
    apiKey,
    folder,
    timestamp,
    signature
  };
}

export async function deleteCloudinaryAsset(publicId: string): Promise<boolean> {
  const { cloudinary: sdk } = getConfiguredCloudinary();
  const result = await sdk.uploader.destroy(publicId, { invalidate: true });
  return result?.result === "ok" || result?.result === "not found";
}
