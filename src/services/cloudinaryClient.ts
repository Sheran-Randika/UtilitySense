import { useAppStore } from "@/store/useAppStore";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read attachment file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadAttachmentFile(file: File): Promise<{
  url: string;
  publicId?: string;
  storage: "cloudinary" | "local_data_url";
}> {
  const token = useAppStore.getState().authSession?.token;
  if (token && typeof navigator !== "undefined" && navigator.onLine) {
    try {
      const signRes = await fetch("/api/cloudinary/sign", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({})
      });
      if (signRes.ok) {
        const signJson = (await signRes.json()) as {
          ok: boolean;
          cloudName: string;
          apiKey: string;
          folder: string;
          timestamp: number;
          signature: string;
        };
        if (signJson.ok && signJson.signature) {
          const form = new FormData();
          form.append("file", file);
          form.append("api_key", signJson.apiKey);
          form.append("timestamp", String(signJson.timestamp));
          form.append("signature", signJson.signature);
          form.append("folder", signJson.folder);

          const uploadRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(signJson.cloudName)}/auto/upload`,
            { method: "POST", body: form }
          );
          if (uploadRes.ok) {
            const uploaded = (await uploadRes.json()) as {
              secure_url?: string;
              public_id?: string;
            };
            if (uploaded.secure_url) {
              return {
                url: uploaded.secure_url,
                publicId: uploaded.public_id,
                storage: "cloudinary"
              };
            }
          }
        }
      }
    } catch {
      // Fallback gracefully when Cloudinary is unconfigured or offline
    }
  }

  const dataUrl = await readFileAsDataUrl(file);
  return { url: dataUrl, storage: "local_data_url" };
}

export async function deleteCloudinaryAttachment(publicId?: string): Promise<void> {
  if (!publicId) return;
  const token = useAppStore.getState().authSession?.token;
  if (!token || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  try {
    await fetch("/api/cloudinary/delete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ publicId })
    });
  } catch {
    // Non-blocking asset cleanup
  }
}
