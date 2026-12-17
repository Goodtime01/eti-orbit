import { createClient } from "@supabase/supabase-js";

const BUCKET = "briefcraft-audio";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function createSignedUpload(key: string) {
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUploadUrl(key);
  if (error || !data) throw new Error(error?.message || "Upload URL error");
  return { token: data.token, path: data.path };
}

export async function createReadUrl(key: string) {
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(key, 3600);
  if (error || !data) throw new Error(error?.message || "Read URL error");
  return data.signedUrl;
}